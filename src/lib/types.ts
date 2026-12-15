export type CurrencyCode = 'USD' | 'NGN' | 'IDR' | 'KES' | 'GBP' | 'EUR' | 'PHP' | 'CKB';

export interface CurrencyMeta {
  code: CurrencyCode;
  name: string;
  symbol: string;
  flag: string;
  country: string;
  ratePerUsd: number;
  decimals: number;
}

export interface CorridorQuote {
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  sendAmount: number;
  usdAmount: number;
  receiveAmount: number;
  effectiveRate: number;
  kugoFeeUsd: number;
  kugoFeeLocal: number;
  legacyFeeUsd: number;
  legacyFeeLocal: number;
  wiseFeeUsd: number;
  savingsVsLegacyUsd: number;
  savingsVsLegacyLocal: number;
  settlementTimeLabel: string;
  legacyTimeLabel: string;
  fiberAsset: 'RUSD' | 'CKB';
  shannonsOrBaseUnits: string;
}

export interface KugoUser {
  handle: string;
  displayName: string;
  homeCurrency: CurrencyCode;
  country: string;
  city: string;
  flag: string;
  role: 'personal' | 'merchant';
  merchantCategory?: string;
  avatarGradient: string;
  avatarUrl?: string;
  pubkey: string;
  ckbDepositAddress?: string;
  balanceUsd: number;
  ckbBalance: number;
  totalSavedUsd: number;
  nearbyActive: boolean;
  distanceMeters?: number;
  verified: boolean;
  connectedWallet?: {
    address: string;
    provider: string;
    chainLabel?: string;
    verifiedOnChain?: boolean;
    connectedAt: string;
  };
}

export interface FiberChannel {
  channelId: string;
  peerName: string;
  peerPubkey: string;
  corridorRegion: string;
  asset: 'RUSD' | 'CKB';
  localBalanceUsd: number;
  remoteBalanceUsd: number;
  capacityUsd: number;
  state: 'CHANNEL_READY' | 'AWAITING_TX_SIGNATURES' | 'CLOSED';
  createdAt: string;
  mode: 'live_fnn_rpc' | 'hosted_fiber_engine';
}

export interface FiberNodeStatus {
  mode: 'live_fnn_rpc' | 'hosted_fiber_engine';
  rpcUrlConfigured: boolean;
  network: 'testnet' | 'mainnet';
  nodePubkey: string;
  version: string;
  activeChannels: number;
  totalLiquidityUsd: number;
  avgLatencyMs: number;
  ckbTipBlock?: number | null;
  ckbRpcConnected?: boolean;
}

export interface KugoInvoice {
  id: string;
  invoiceAddress: string;
  paymentHash: string;
  preimage: string;
  recipientHandle: string;
  amountLocal: number;
  currency: CurrencyCode;
  usdAmount: number;
  asset: 'RUSD' | 'CKB';
  memo: string;
  status: 'PENDING' | 'PAID' | 'EXPIRED';
  createdAt: string;
  expiresAt: string;
  mode: 'live_fnn_rpc' | 'hosted_fiber_engine';
}

export interface KugoPayment {
  id: string;
  fromHandle: string;
  toHandle: string;
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  sendAmountLocal: number;
  receiveAmountLocal: number;
  usdAmount: number;
  kugoFeeUsd: number;
  legacyFeeUsd: number;
  savingsUsd: number;
  asset: 'RUSD' | 'CKB';
  memo: string;
  method: 'handle' | 'qr' | 'nearby';
  status: 'Settled' | 'Failed';
  latencyMs: number;
  channelId: string;
  invoiceAddress: string;
  paymentHash: string;
  preimage: string;
  routeHops: string[];
  mode: 'live_fnn_rpc' | 'hosted_fiber_engine';
  createdAt: string;
}
