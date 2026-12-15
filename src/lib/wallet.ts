export interface ConnectedWallet {
  address: string;
  provider: string;
  chainLabel: string;
}

const TOKEN_KEY = 'etra_bearer_session_v1';

interface Eip1193Provider {
  isMetaMask?: boolean;
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
  }
}

export function getSessionToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setSessionToken(token: string | null) {
  try {
    if (!token) {
      localStorage.removeItem(TOKEN_KEY);
    } else {
      localStorage.setItem(TOKEN_KEY, token);
    }
  } catch {
    // ignore storage errors
  }
}

export function hasInjectedEvmWallet(): boolean {
  return typeof window !== 'undefined' && Boolean(window.ethereum);
}

export function hasWebAuthnPasskey(): boolean {
  return typeof window !== 'undefined' && Boolean(window.PublicKeyCredential && navigator.credentials);
}

function bytesToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Translates raw browser WebAuthn / MetaMask errors into calm, human-readable messages.
 */
export function formatWalletError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const code = (err as { code?: number | string })?.code;
  const name = err instanceof Error ? err.name : '';

  if (code === 4001 || /user rejected|user denied|rejected the request/i.test(raw)) {
    return 'Signature request was declined in your wallet.';
  }
  if (
    name === 'NotAllowedError' ||
    name === 'AbortError' ||
    /webauthn|timed out or was not allowed/i.test(raw)
  ) {
    return 'Passkey verification was cancelled or timed out. Try again or sign in with MetaMask.';
  }
  if (name === 'SecurityError' || /relying party/i.test(raw)) {
    return 'Passkey is unavailable on this domain. Please sign in with MetaMask.';
  }
  return raw || 'Could not complete wallet verification. Please try again.';
}

/**
 * Real MetaMask / EIP-1193 cryptographic signature.
 * NEVER skips personal_sign — rejecting signature immediately aborts login.
 */
export async function signEvmChallenge(message: string): Promise<{
  address: string;
  signature: string;
}> {
  if (!window.ethereum) {
    throw new Error('No browser wallet detected. Install MetaMask or sign in with a Passkey.');
  }

  try {
    const accounts = (await window.ethereum.request({
      method: 'eth_requestAccounts',
    })) as string[];

    const address = accounts?.[0];
    if (!address) {
      throw new Error('Wallet account access was declined.');
    }

    const hexMsg =
      '0x' +
      Array.from(new TextEncoder().encode(message))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');

    const signature = (await window.ethereum.request({
      method: 'personal_sign',
      params: [hexMsg, address],
    })) as string;

    if (!signature || !signature.startsWith('0x')) {
      throw new Error('Signature is required to verify wallet ownership.');
    }

    return { address, signature };
  } catch (err) {
    throw new Error(formatWalletError(err));
  }
}

/**
 * Real JoyID-style WebAuthn Hardware Passkey attestation bound to the server's exact nonce.
 */
export async function attestPasskeyChallenge(serverNonce: string): Promise<{
  credentialIdB64: string;
  clientDataJsonB64: string;
  authenticatorDataB64: string;
}> {
  if (!hasWebAuthnPasskey()) {
    throw new Error('Passkeys are not supported in this browser. Please use MetaMask.');
  }

  try {
    const challengeBytes = new TextEncoder().encode(serverNonce);
    const userId = new Uint8Array(16);
    crypto.getRandomValues(userId);

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: challengeBytes,
        rp: {
          name: 'etra',
          id: window.location.hostname,
        },
        user: {
          id: userId,
          name: 'etra-fiber-wallet',
          displayName: 'etra Fiber Wallet',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          userVerification: 'preferred',
        },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!credential) {
      throw new Error('Passkey verification was cancelled.');
    }

    const response = credential.response as AuthenticatorAttestationResponse;
    const authData =
      typeof response.getAuthenticatorData === 'function'
        ? response.getAuthenticatorData()
        : response.attestationObject;

    return {
      credentialIdB64: bytesToBase64Url(credential.rawId),
      clientDataJsonB64: bytesToBase64Url(response.clientDataJSON),
      authenticatorDataB64: bytesToBase64Url(authData),
    };
  } catch (err) {
    throw new Error(formatWalletError(err));
  }
}

export function subscribeWalletAccountChange(onChanged: () => void): () => void {
  if (typeof window === 'undefined' || !window.ethereum?.on) return () => {};
  const handler = () => onChanged();
  window.ethereum.on('accountsChanged', handler);
  return () => {
    window.ethereum?.removeListener?.('accountsChanged', handler);
  };
}
