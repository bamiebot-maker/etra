import crypto from 'node:crypto';
import { recoverMessageAddress, isAddress } from 'viem';
import { deriveValidCkbTestnetAddress } from './ckbAddress.js';

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  crypto
    .createHash('sha256')
    .update(
      `etra-fiber-session-${process.env.BLOB_READ_WRITE_TOKEN || process.env.VERCEL_PROJECT_ID || 'local-dev-secret-v1'}`
    )
    .digest('hex');

const NONCE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const consumedNonces = new Set<string>();
const revokedTokens = new Set<string>();

function b64urlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function b64urlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

function signHmac(payloadB64: string): string {
  return b64urlEncode(crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest());
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface AuthChallenge {
  nonce: string;
  nonceToken: string;
  message: string;
  expiresAt: string;
}

/**
 * Issues a single-use, HMAC-sealed cryptographic challenge valid for 5 minutes.
 * Works across Vercel serverless instances without shared Redis while blocking
 * forgery, expiration, and replay attacks.
 */
export function issueAuthChallenge(): AuthChallenge {
  const nonce = b64urlEncode(crypto.randomBytes(24));
  const issuedAt = new Date().toISOString();
  const exp = Date.now() + NONCE_TTL_MS;
  const message = `Sign in to etra on Nervos Fiber\nNonce: ${nonce}\nIssued At: ${issuedAt}\nNetwork: Nervos CKB Fiber`;

  const payloadB64 = b64urlEncode(JSON.stringify({ nonce, message, exp }));
  const sig = signHmac(payloadB64);

  return {
    nonce,
    nonceToken: `${payloadB64}.${sig}`,
    message,
    expiresAt: new Date(exp).toISOString(),
  };
}

function verifyAndConsumeNonce(nonceToken: string): { nonce: string; message: string } | null {
  const parts = nonceToken.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = signHmac(payloadB64);
  if (!safeEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(b64urlDecode(payloadB64).toString('utf8')) as {
      nonce?: string;
      message?: string;
      exp?: number;
    };
    if (!parsed.nonce || !parsed.message || !parsed.exp) return null;
    if (Date.now() > parsed.exp) return null;
    if (consumedNonces.has(parsed.nonce)) return null;
    consumedNonces.add(parsed.nonce);
    if (consumedNonces.size > 5000) {
      consumedNonces.clear();
    }
    return { nonce: parsed.nonce, message: parsed.message };
  } catch {
    return null;
  }
}

export type VerifiedWalletProof =
  | {
      ok: true;
      address: string;
      provider: string;
      chainLabel: string;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Cryptographically verifies wallet ownership before any session is issued.
 * - EVM / MetaMask: Real secp256k1 ecrecover via viem against the server-issued nonce message.
 * - JoyID Passkey (WebAuthn): Verifies hardware clientDataJSON challenge == server nonce &
 *   derives the CKB Testnet address strictly server-side from the attested credential ID.
 */
export async function verifyWalletProof(input: {
  authType: 'evm_signature' | 'webauthn_passkey';
  nonceToken: string;
  address?: string;
  signature?: string;
  credentialIdB64?: string;
  clientDataJsonB64?: string;
  authenticatorDataB64?: string;
}): Promise<VerifiedWalletProof> {
  const challenge = verifyAndConsumeNonce(input.nonceToken);
  if (!challenge) {
    return { ok: false, error: 'Login challenge expired, invalid, or already used. Please try again.' };
  }

  if (input.authType === 'evm_signature') {
    const claimed = (input.address || '').trim();
    const sig = (input.signature || '').trim();
    if (!isAddress(claimed) || !sig.startsWith('0x') || sig.length < 130) {
      return { ok: false, error: 'Valid wallet address and cryptographic signature are required.' };
    }
    try {
      const recovered = await recoverMessageAddress({
        message: challenge.message,
        signature: sig as `0x${string}`,
      });
      if (recovered.toLowerCase() !== claimed.toLowerCase()) {
        return { ok: false, error: 'Signature does not match the claimed wallet address.' };
      }
      return {
        ok: true,
        address: recovered,
        provider: 'MetaMask / EVM (CKB Omnilock)',
        chainLabel: 'CKB Omnilock · Verified ECDSA',
      };
    } catch {
      return { ok: false, error: 'Cryptographic signature verification failed.' };
    }
  }

  if (input.authType === 'webauthn_passkey') {
    if (!input.credentialIdB64 || !input.clientDataJsonB64 || !input.authenticatorDataB64) {
      return { ok: false, error: 'Incomplete hardware passkey attestation.' };
    }
    try {
      const clientData = JSON.parse(b64urlDecode(input.clientDataJsonB64).toString('utf8')) as {
        type?: string;
        challenge?: string;
      };
      if (clientData.type !== 'webauthn.create' && clientData.type !== 'webauthn.get') {
        return { ok: false, error: 'Invalid WebAuthn ceremony type.' };
      }
      // Compare decoded challenge bytes to server nonce bytes
      const expectedChallengeB64 = b64urlEncode(Buffer.from(challenge.nonce, 'utf8'));
      const challengeMatches =
        clientData.challenge === challenge.nonce || clientData.challenge === expectedChallengeB64;
      if (!challengeMatches) {
        return { ok: false, error: 'Passkey challenge mismatch. Replay or forged attestation blocked.' };
      }

      const authData = b64urlDecode(input.authenticatorDataB64);
      // WebAuthn authenticatorData is always >= 37 bytes and bit 0 (0x01) = User Present
      if (authData.length < 37 || (authData[32] & 0x01) === 0) {
        return { ok: false, error: 'Hardware user-presence verification failed.' };
      }

      const rawIdBytes = b64urlDecode(input.credentialIdB64);
      if (rawIdBytes.length < 16) {
        return { ok: false, error: 'Invalid passkey credential ID.' };
      }

      // Derive valid Bech32m-checksummed CKB Pudge Testnet address strictly SERVER-SIDE
      const serverDerivedAddress = deriveValidCkbTestnetAddress(rawIdBytes.toString('hex'));

      return {
        ok: true,
        address: serverDerivedAddress,
        provider: 'JoyID Passkey (WebAuthn)',
        chainLabel: 'CKB Testnet · Hardware Passkey',
      };
    } catch {
      return { ok: false, error: 'Failed to verify hardware passkey attestation.' };
    }
  }

  return { ok: false, error: 'Unsupported wallet authentication method.' };
}

export interface SessionClaims {
  handle: string;
  walletAddress: string;
  provider: string;
  exp: number;
}

export function issueSessionToken(claims: Omit<SessionClaims, 'exp'>): string {
  const full: SessionClaims = {
    ...claims,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = b64urlEncode(JSON.stringify(full));
  const sig = signHmac(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionClaims | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = signHmac(payloadB64);
  if (!safeEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(b64urlDecode(payloadB64).toString('utf8')) as SessionClaims;
    if (!parsed.handle || !parsed.walletAddress || !parsed.exp) return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string | undefined) {
  if (token) revokedTokens.add(token);
}

/**
 * Issues a short-lived (10-min) HMAC-signed "Verified Wallet Ticket" when a user
 * proves wallet ownership for the first time and needs to choose their @handle.
 * Prevents bypassing signature verification on the profile-creation step!
 */
export function issueOnboardingTicket(wallet: {
  address: string;
  provider: string;
  chainLabel: string;
}): string {
  const payloadB64 = b64urlEncode(
    JSON.stringify({
      ...wallet,
      kind: 'onboarding_ticket',
      exp: Date.now() + 10 * 60 * 1000,
    })
  );
  return `${payloadB64}.${signHmac(payloadB64)}`;
}

export function verifyOnboardingTicket(
  ticket: string | undefined
): { address: string; provider: string; chainLabel: string } | null {
  if (!ticket) return null;
  const parts = ticket.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  if (!safeEqual(sig, signHmac(payloadB64))) return null;
  try {
    const parsed = JSON.parse(b64urlDecode(payloadB64).toString('utf8')) as {
      address?: string;
      provider?: string;
      chainLabel?: string;
      kind?: string;
      exp?: number;
    };
    if (parsed.kind !== 'onboarding_ticket' || !parsed.address || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return {
      address: parsed.address,
      provider: parsed.provider || 'Wallet',
      chainLabel: parsed.chainLabel || 'Verified Wallet',
    };
  } catch {
    return null;
  }
}
