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
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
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
  lookupWallet: (address: string) =>
    apiJson<{ exists: boolean; user: KugoUser | null }>(
      `/api/auth/wallet/${encodeURIComponent(address)}`
    ),
  createWalletSession: (body: {
    walletAddress: string;
    walletProvider: string;
    chainLabel?: string;
    handle?: string;
    displayName?: string;
    homeCurrency?: CurrencyCode;
    city?: string;
    role?: 'personal' | 'merchant';
  }) =>
    apiJson<{ user: KugoUser; isNew: boolean }>('/api/auth/wallet-session', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  syncOnChainBalance: (handle: string) =>
    apiJson<{ user: KugoUser; onChain: { ckbBalance: number; verifiedOnChain: boolean } }>(
      `/api/users/${encodeURIComponent(handle)}/sync-chain`,
      { method: 'POST' }
    ),
  requestTestnetFaucet: (handle: string, amountUsd = 100) =>
    apiJson<{ user: KugoUser; creditedUsd: number; creditedCkb: number }>(
      `/api/users/${encodeURIComponent(handle)}/faucet`,
      {
        method: 'POST',
        body: JSON.stringify({ amountUsd }),
      }
    ),
  getMe: (handle: string) =>
    apiJson<{
      user: KugoUser;
      node: FiberNodeStatus;
      channels: FiberChannel[];
      payments: KugoPayment[];
    }>(`/api/me/${encodeURIComponent(handle)}`),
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
    recipientHandle: string;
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
    fromHandle: string;
    toHandle: string;
    amountLocal: number;
    fromCurrency: CurrencyCode;
    toCurrency?: CurrencyCode;
    asset: 'RUSD' | 'CKB';
    memo?: string;
    method: 'handle' | 'qr' | 'nearby';
    invoiceAddress?: string;
  }) =>
    apiJson<{ payment: KugoPayment; sender: KugoUser; channel: FiberChannel }>('/api/payments/send', {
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
