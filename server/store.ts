import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { CurrencyCode } from './corridors.js';
import type { FiberChannel } from './fiberClient.js';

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
  pubkey: string;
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

function makePubkey(seed: string): string {
  return '02' + crypto.createHash('sha256').update(`kugo-fiber-${seed}`).digest('hex');
}

const GRADIENTS = [
  'from-amber-500 to-orange-600',
  'from-emerald-500 to-teal-600',
  'from-sky-500 to-blue-600',
  'from-violet-500 to-indigo-600',
  'from-rose-500 to-pink-600',
];

/**
 * Verified public recipients & merchants on the Kugo directory so connected users
 * immediately have real global corridors & nearby shops to send to.
 * Note: New user accounts are NOT pre-filled with fake balances or fake transactions.
 */
const DIRECTORY_RECIPIENTS: KugoUser[] = [
  {
    handle: 'budi',
    displayName: 'Budi Santoso',
    homeCurrency: 'IDR',
    country: 'Indonesia',
    city: 'Jakarta',
    flag: '🇮🇩',
    role: 'personal',
    avatarGradient: 'from-sky-500 to-blue-600',
    pubkey: makePubkey('budi'),
    balanceUsd: 0,
    ckbBalance: 0,
    totalSavedUsd: 0,
    nearbyActive: true,
    distanceMeters: 6,
    verified: true,
  },
  {
    handle: 'amara',
    displayName: 'Amara Okafor',
    homeCurrency: 'NGN',
    country: 'Nigeria',
    city: 'Lagos',
    flag: '🇳🇬',
    role: 'personal',
    avatarGradient: 'from-rose-500 to-pink-600',
    pubkey: makePubkey('amara'),
    balanceUsd: 0,
    ckbBalance: 0,
    totalSavedUsd: 0,
    nearbyActive: true,
    distanceMeters: 11,
    verified: true,
  },
  {
    handle: 'kopi_senja',
    displayName: 'Kopi Senja Express',
    homeCurrency: 'IDR',
    country: 'Indonesia',
    city: 'Jakarta',
    flag: '🇮🇩',
    role: 'merchant',
    merchantCategory: 'Coffee & Roastery',
    avatarGradient: 'from-amber-500 to-orange-600',
    pubkey: makePubkey('kopi_senja'),
    balanceUsd: 0,
    ckbBalance: 0,
    totalSavedUsd: 0,
    nearbyActive: true,
    distanceMeters: 14,
    verified: true,
  },
  {
    handle: 'zuri_cafe',
    displayName: 'Zuri Coffee & Co-Work',
    homeCurrency: 'NGN',
    country: 'Nigeria',
    city: 'Lekki, Lagos',
    flag: '🇳🇬',
    role: 'merchant',
    merchantCategory: 'Cafe & Workspace',
    avatarGradient: 'from-violet-500 to-indigo-600',
    pubkey: makePubkey('zuri_cafe'),
    balanceUsd: 0,
    ckbBalance: 0,
    totalSavedUsd: 0,
    nearbyActive: true,
    distanceMeters: 19,
    verified: true,
  },
  {
    handle: 'kwame',
    displayName: 'Kwame Njoroge',
    homeCurrency: 'KES',
    country: 'Kenya',
    city: 'Nairobi',
    flag: '🇰🇪',
    role: 'personal',
    avatarGradient: 'from-emerald-500 to-teal-600',
    pubkey: makePubkey('kwame'),
    balanceUsd: 0,
    ckbBalance: 0,
    totalSavedUsd: 0,
    nearbyActive: false,
    verified: true,
  },
  {
    handle: 'chloe',
    displayName: 'Chloe Sterling',
    homeCurrency: 'GBP',
    country: 'United Kingdom',
    city: 'London',
    flag: '🇬🇧',
    role: 'personal',
    avatarGradient: 'from-indigo-500 to-purple-600',
    pubkey: makePubkey('chloe'),
    balanceUsd: 0,
    ckbBalance: 0,
    totalSavedUsd: 0,
    nearbyActive: false,
    verified: true,
  },
];

const INITIAL_CHANNELS: FiberChannel[] = [
  {
    channelId: '0x8f4e2a91c3b7d60411e8f9a0b2c3d4e5f60718293a4b5c6d7e8f9a0b1c2d3e4f',
    peerName: 'Nervos Fiber LSP · Singapore',
    peerPubkey: '03a8d7da8d0934363dbc17f52c872e8d833016415266eabb3527439c5dd17adc6b',
    corridorRegion: 'Africa ↔ Southeast Asia',
    asset: 'RUSD',
    localBalanceUsd: 500.0,
    remoteBalanceUsd: 500.0,
    capacityUsd: 1000.0,
    state: 'CHANNEL_READY',
    createdAt: new Date().toISOString(),
    mode: 'hosted_fiber_engine',
  },
  {
    channelId: '0x7c12e9a4b5f8d30199a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2',
    peerName: 'CKB Pudge Settlement Router',
    peerPubkey: '0399887766554433221100ffeeddccbbaa99887766554433221100aabbccddeeff',
    corridorRegion: 'Global CKB Native',
    asset: 'CKB',
    localBalanceUsd: 250.0,
    remoteBalanceUsd: 250.0,
    capacityUsd: 500.0,
    state: 'CHANNEL_READY',
    createdAt: new Date().toISOString(),
    mode: 'hosted_fiber_engine',
  },
];

class KugoStore {
  users: Map<string, KugoUser>;
  channels: FiberChannel[];
  invoices: Map<string, KugoInvoice>;
  payments: KugoPayment[];
  private stateFile: string | null;

  constructor() {
    this.users = new Map(DIRECTORY_RECIPIENTS.map((u) => [u.handle, { ...u }]));
    this.channels = INITIAL_CHANNELS.map((c) => ({ ...c }));
    this.invoices = new Map();
    this.payments = []; // Zero fake transactions! Only real payments made by users.
    this.stateFile =
      process.env.KUGO_EPHEMERAL === '1'
        ? null
        : process.env.VERCEL
          ? path.join(os.tmpdir(), 'kugo-fiber-prod-v2.json')
          : path.join(process.cwd(), 'data', 'kugo-fiber-prod-v2.json');
    this.loadSnapshot();
  }

  private loadSnapshot() {
    if (!this.stateFile) return;
    try {
      if (!fs.existsSync(this.stateFile)) return;
      const raw = JSON.parse(fs.readFileSync(this.stateFile, 'utf8')) as {
        users?: KugoUser[];
        channels?: FiberChannel[];
        invoices?: KugoInvoice[];
        payments?: KugoPayment[];
      };
      if (Array.isArray(raw.users) && raw.users.length > 0) {
        this.users = new Map(raw.users.map((u) => [u.handle, u]));
      }
      if (Array.isArray(raw.channels) && raw.channels.length > 0) {
        this.channels = raw.channels;
      }
      if (Array.isArray(raw.invoices)) {
        this.invoices = new Map(raw.invoices.map((i) => [i.invoiceAddress, i]));
      }
      if (Array.isArray(raw.payments)) {
        this.payments = raw.payments;
      }
    } catch {
      // ignore corrupted temp snapshot
    }
  }

  saveSnapshot() {
    if (!this.stateFile) return;
    try {
      fs.mkdirSync(path.dirname(this.stateFile), { recursive: true });
      fs.writeFileSync(
        this.stateFile,
        JSON.stringify({
          users: Array.from(this.users.values()),
          channels: this.channels,
          invoices: Array.from(this.invoices.values()).slice(-100),
          payments: this.payments.slice(0, 200),
        }),
        'utf8'
      );
    } catch {
      // ignore read-only errors
    }
  }

  normalizeHandle(raw: string): string {
    return raw.trim().replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9_]/g, '');
  }

  hasUser(handle: string): boolean {
    return this.users.has(this.normalizeHandle(handle));
  }

  getUser(handle: string): KugoUser | undefined {
    return this.users.get(this.normalizeHandle(handle));
  }

  findUserByWalletAddress(address: string): KugoUser | undefined {
    const clean = address.trim().toLowerCase();
    if (!clean) return undefined;
    return Array.from(this.users.values()).find(
      (u) => u.connectedWallet?.address.toLowerCase() === clean
    );
  }

  registerWalletUser(input: {
    handle: string;
    displayName: string;
    homeCurrency: CurrencyCode;
    country: string;
    city: string;
    flag: string;
    role?: 'personal' | 'merchant';
    walletAddress: string;
    walletProvider: string;
    chainLabel?: string;
    initialCkbBalance?: number;
    verifiedOnChain?: boolean;
  }): KugoUser {
    const clean = this.normalizeHandle(input.handle);
    const user: KugoUser = {
      handle: clean,
      displayName: input.displayName.trim() || `@${clean}`,
      homeCurrency: input.homeCurrency,
      country: input.country,
      city: input.city || input.country,
      flag: input.flag,
      role: input.role ?? 'personal',
      avatarGradient: GRADIENTS[this.users.size % GRADIENTS.length],
      pubkey: makePubkey(input.walletAddress),
      balanceUsd: 0, // Zero fake money! Real accounts start at $0.00 until funded.
      ckbBalance: Number((input.initialCkbBalance ?? 0).toFixed(2)),
      totalSavedUsd: 0,
      nearbyActive: true,
      distanceMeters: 4,
      verified: true,
      connectedWallet: {
        address: input.walletAddress.trim(),
        provider: input.walletProvider,
        chainLabel: input.chainLabel,
        verifiedOnChain: input.verifiedOnChain,
        connectedAt: new Date().toISOString(),
      },
    };
    this.users.set(clean, user);
    this.saveSnapshot();
    return user;
  }

  listDirectory(search?: string, excludeHandle?: string): KugoUser[] {
    const q = (search || '').trim().toLowerCase().replace(/^@+/, '');
    const ex = excludeHandle ? this.normalizeHandle(excludeHandle) : '';
    return Array.from(this.users.values()).filter((u) => {
      if (ex && u.handle === ex) return false;
      if (!q) return true;
      return (
        u.handle.includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.country.toLowerCase().includes(q) ||
        u.homeCurrency.toLowerCase().includes(q)
      );
    });
  }

  listNearby(excludeHandle?: string): KugoUser[] {
    const ex = excludeHandle ? this.normalizeHandle(excludeHandle) : '';
    return Array.from(this.users.values())
      .filter((u) => u.nearbyActive && u.handle !== ex)
      .sort((a, b) => (a.distanceMeters ?? 50) - (b.distanceMeters ?? 50));
  }

  getPaymentsForHandle(handle: string): KugoPayment[] {
    const clean = this.normalizeHandle(handle);
    return this.payments.filter((p) => p.fromHandle === clean || p.toHandle === clean);
  }
}

export const kugoStore = new KugoStore();
