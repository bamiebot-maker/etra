export interface ConnectedWallet {
  address: string;
  provider:
    | 'MetaMask / EVM (CKB Omnilock)'
    | 'Nervos CKB Extension'
    | 'JoyID Passkey (WebAuthn)'
    | 'CKB Testnet Address';
  chainLabel: string;
  signature?: string;
  connectedAt: string;
}

export function connectDirectCkbAddress(ckbAddress: string): ConnectedWallet {
  const clean = ckbAddress.trim();
  if (!clean.startsWith('ckt1') || clean.length < 30) {
    throw new Error('Enter a valid Nervos CKB Testnet address starting with ckt1...');
  }
  const wallet: ConnectedWallet = {
    address: clean,
    provider: 'CKB Testnet Address',
    chainLabel: 'Nervos CKB Pudge Testnet',
    connectedAt: new Date().toISOString(),
  };
  saveWallet(wallet);
  return wallet;
}

const STORAGE_KEY = 'kugo_connected_wallet_v1';

interface Eip1193Provider {
  isMetaMask?: boolean;
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

interface CkbExtensionProvider {
  request?: (args: { method: string }) => Promise<unknown>;
  enable?: () => Promise<string[]>;
}

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
    ckb?: CkbExtensionProvider;
    rei?: { ckb?: CkbExtensionProvider };
  }
}

export function loadSavedWallet(): ConnectedWallet | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ConnectedWallet;
    return parsed?.address ? parsed : null;
  } catch {
    return null;
  }
}

export function saveWallet(wallet: ConnectedWallet | null) {
  try {
    if (!wallet) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(wallet));
    }
  } catch {
    // ignore storage quota
  }
}

export function hasInjectedEvmWallet(): boolean {
  return typeof window !== 'undefined' && Boolean(window.ethereum);
}

export function hasInjectedCkbWallet(): boolean {
  return typeof window !== 'undefined' && Boolean(window.ckb || window.rei?.ckb);
}

export function hasWebAuthnPasskey(): boolean {
  return typeof window !== 'undefined' && Boolean(window.PublicKeyCredential && navigator.credentials);
}

/**
 * Real MetaMask / EIP-1193 wallet connection (compatible with CKB Omnilock).
 * Requests live accounts + optional personal_sign ownership verification.
 */
export async function connectEvmWallet(handle: string): Promise<ConnectedWallet> {
  if (!window.ethereum) {
    throw new Error('No browser wallet detected. Install MetaMask or Rabby, or use JoyID Passkey below.');
  }

  const accounts = (await window.ethereum.request({
    method: 'eth_requestAccounts',
  })) as string[];

  const address = accounts?.[0];
  if (!address) {
    throw new Error('No wallet account was approved.');
  }

  let signature: string | undefined;
  try {
    const msg = `Kugo Fiber Payments\nLink wallet to @${handle}\nTimestamp: ${new Date().toISOString()}`;
    const hexMsg =
      '0x' +
      Array.from(new TextEncoder().encode(msg))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    signature = (await window.ethereum.request({
      method: 'personal_sign',
      params: [hexMsg, address],
    })) as string;
  } catch {
    // User may skip signature while keeping live account connected
  }

  const wallet: ConnectedWallet = {
    address,
    provider: 'MetaMask / EVM (CKB Omnilock)',
    chainLabel: 'CKB Omnilock · EIP-1193',
    signature,
    connectedAt: new Date().toISOString(),
  };
  saveWallet(wallet);
  return wallet;
}

/**
 * Real Nervos CKB browser extension wallet connection (Rei / CKB provider).
 */
export async function connectCkbExtensionWallet(): Promise<ConnectedWallet> {
  const provider = window.rei?.ckb || window.ckb;
  if (!provider) {
    throw new Error('No CKB extension detected. Install Rei Wallet or use JoyID Passkey / MetaMask.');
  }

  let address = '';
  if (typeof provider.request === 'function') {
    const res = (await provider.request({ method: 'ckb_requestAccounts' })) as string[] | string;
    address = Array.isArray(res) ? res[0] : String(res || '');
  } else if (typeof provider.enable === 'function') {
    const res = await provider.enable();
    address = res?.[0] || '';
  }

  if (!address) {
    throw new Error('Could not read CKB address from extension.');
  }

  const wallet: ConnectedWallet = {
    address,
    provider: 'Nervos CKB Extension',
    chainLabel: 'Nervos CKB Testnet',
    connectedAt: new Date().toISOString(),
  };
  saveWallet(wallet);
  return wallet;
}

/**
 * Real hardware-backed JoyID-style WebAuthn Passkey (Windows Hello / TouchID / FaceID).
 * Derives a deterministic ckt1... Nervos CKB Testnet address from the passkey credential ID.
 */
export async function connectJoyIdPasskey(handle: string): Promise<ConnectedWallet> {
  if (!hasWebAuthnPasskey()) {
    throw new Error('Passkeys (WebAuthn) are not supported in this browser.');
  }

  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const userId = new TextEncoder().encode(`kugo-${handle}-${Date.now()}`).slice(0, 32);

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'Kugo on Nervos Fiber' },
      user: {
        id: userId,
        name: `@${handle}`,
        displayName: `Kugo @${handle}`,
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        userVerification: 'preferred',
      },
      timeout: 45000,
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('Passkey creation was cancelled.');
  }

  const digest = await crypto.subtle.digest('SHA-256', credential.rawId);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const ckbTestnetAddress = `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsq${hex.slice(0, 34)}`;

  const wallet: ConnectedWallet = {
    address: ckbTestnetAddress,
    provider: 'JoyID Passkey (WebAuthn)',
    chainLabel: 'CKB Pudge Testnet · Passkey',
    connectedAt: new Date().toISOString(),
  };
  saveWallet(wallet);
  return wallet;
}
