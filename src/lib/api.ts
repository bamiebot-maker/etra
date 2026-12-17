import { getSessionToken } from './wallet';
import type {
  CorridorQuote,
  CurrencyCode,
  CurrencyMeta,
  FiberChannel,
  FiberNodeStatus,
  KugoInvoice,
  KugoPayment,
  KugoUser,
} from './types';

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const token = getSessionToken();
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const kugoApi = {
  getCorridors: () =>
    apiJson<{
      currencies: CurrencyMeta[];
      fxSource?: 'live_market_api' | 'cached_fallback';
      fxUpdatedAt?: string;
    }>('/api/corridors'),
  requestNonce: () =>
    apiJson<{
      nonce: string;
      nonceToken: string;
      message: string;
      expiresAt: string;
    }>('/api/auth/nonce', { method: 'POST' }),
  verifyWalletProof: (body: {
    authType: 'evm_signature' | 'webauthn_passkey';
    nonceToken: string;
    address?: string;
    signature?: string;
    credentialIdB64?: string;
    clientDataJsonB64?: string;
    authenticatorDataB64?: string;
  }) =>
    apiJson<{
      needsProfile: boolean;
      token?: string;
      onboardingTicket?: string;
      user?: KugoUser;
      wallet: { address: string; provider: string; chainLabel: string };
    }>('/api/auth/verify', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  completeProfile: (body: {
    onboardingTicket: string;
    handle: string;
    displayName: string;
    homeCurrency: CurrencyCode;
    city?: string;
    role?: 'personal' | 'merchant';
  }) =>
    apiJson<{
      token: string;
      user: KugoUser;
      wallet: { address: string; provider: string; chainLabel: string };
    }>('/api/auth/complete-profile', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  logout: () => apiJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  getMe: () =>
    apiJson<{
      user: KugoUser;
      node: FiberNodeStatus;
      channels: FiberChannel[];
      payments: KugoPayment[];
    }>('/api/me'),
  syncOnChainBalance: () =>
    apiJson<{ user: KugoUser; onChain: { ckbBalance: number; verifiedOnChain: boolean } }>(
      '/api/users/me/sync-chain',
      { method: 'POST' }
    ),
  updateProfile: (body: {
    displayName?: string;
    city?: string;
    homeCurrency?: CurrencyCode;
    nearbyActive?: boolean;
    avatarUrl?: string;
  }) =>
    apiJson<{ user: KugoUser }>('/api/users/me/profile', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  requestTestnetFaucet: (amountUsd = 100) =>
    apiJson<{ user: KugoUser; creditedUsd: number; creditedCkb: number }>('/api/users/me/faucet', {
      method: 'POST',
      body: JSON.stringify({ amountUsd }),
    }),
  getDirectory: (q = '', exclude = '') =>
    apiJson<{ users: KugoUser[] }>(
      `/api/directory?q=${encodeURIComponent(q)}&exclude=${encodeURIComponent(exclude)}`
    ),
  getNearby: (exclude = '') =>
    apiJson<{ peers: KugoUser[]; protocol: string }>(
      `/api/nearby?exclude=${encodeURIComponent(exclude)}`
    ),
  getQuote: (amount: number, from: CurrencyCode, to: CurrencyCode, asset: 'RUSD' | 'CKB' = 'RUSD') =>
    apiJson<{ quote: CorridorQuote }>(
      `/api/quote?amount=${encodeURIComponent(amount)}&from=${from}&to=${to}&asset=${asset}`
    ),
  createInvoice: (body: {
    amountLocal: number;
    currency: CurrencyCode;
    asset: 'RUSD' | 'CKB';
    memo?: string;
  }) =>
    apiJson<{ invoice: KugoInvoice }>('/api/invoices', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getInvoice: (invoiceAddress: string) =>
    apiJson<{ invoice: KugoInvoice }>(`/api/invoices/${encodeURIComponent(invoiceAddress)}`),
  sendPayment: (body: {
    toHandle: string;
    amountLocal: number;
    fromCurrency: CurrencyCode;
    toCurrency?: CurrencyCode;
    asset: 'RUSD' | 'CKB';
    memo?: string;
    method: 'handle' | 'qr' | 'nearby';
    invoiceAddress?: string;
    idempotencyKey?: string;
  }) =>
    apiJson<{ payment: KugoPayment; sender: KugoUser; channel?: FiberChannel }>('/api/payments/send', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  openChannel: (body: {
    peerName: string;
    corridorRegion: string;
    asset: 'RUSD' | 'CKB';
    fundingUsd: number;
  }) =>
    apiJson<{ channel: FiberChannel }>('/api/channels/open', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  closeChannel: (channelId: string) =>
    apiJson<{ channel: FiberChannel }>(`/api/channels/${encodeURIComponent(channelId)}/close`, {
      method: 'POST',
    }),
};
