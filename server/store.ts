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
  'from-emerald-400 to-teal-600',
  'from-cyan-400 to-blue-600',
  'from-violet-400 to-indigo-600',
  'from-amber-400 to-orange-600',
  'from-rose-400 to-pink-600',
  'from-lime-400 to-emerald-600',
];

const INITIAL_USERS: KugoUser[] = [
  {
    handle: 'ibrahim',
    displayName: 'Ibrahim Bamidele',
    homeCurrency: 'NGN',
    country: 'Nigeria',
    city: 'Lagos',
    flag: '🇳🇬',
    role: 'personal',
    avatarGradient: 'from-emerald-400 to-teal-600',
    pubkey: makePubkey('ibrahim'),
    balanceUsd: 842.5,
    ckbBalance: 14250,
    totalSavedUsd: 68.4,
    nearbyActive: true,
    distanceMeters: 0,
    verified: true,
  },
  {
    handle: 'budi',
    displayName: 'Budi Santoso',
    homeCurrency: 'IDR',
    country: 'Indonesia',
    city: 'Jakarta',
    flag: '🇮🇩',
    role: 'personal',
    avatarGradient: 'from-cyan-400 to-blue-600',
    pubkey: makePubkey('budi'),
    balanceUsd: 520.0,
    ckbBalance: 8900,
    totalSavedUsd: 41.2,
    nearbyActive: true,
    distanceMeters: 6,
    verified: true,
  },
  {
    handle: 'amara',
    displayName: 'Amara Okafor',
    homeCurrency: 'NGN',
    country: 'Nigeria',
    city: 'Abuja',
    flag: '🇳🇬',
    role: 'personal',
    avatarGradient: 'from-rose-400 to-pink-600',
    pubkey: makePubkey('amara'),
    balanceUsd: 390.25,
    ckbBalance: 4500,
    totalSavedUsd: 29.8,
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
    avatarGradient: 'from-amber-400 to-orange-600',
    pubkey: makePubkey('kopi_senja'),
    balanceUsd: 1640.0,
    ckbBalance: 22100,
    totalSavedUsd: 192.5,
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
    avatarGradient: 'from-violet-400 to-indigo-600',
    pubkey: makePubkey('zuri_cafe'),
    balanceUsd: 2150.0,
    ckbBalance: 31000,
    totalSavedUsd: 248.0,
    nearbyActive: true,
    distanceMeters: 19,
    verified: true,
  },
  {
    handle: 'siti',
    displayName: 'Siti Rahma',
    homeCurrency: 'IDR',
    country: 'Indonesia',
    city: 'Bandung',
    flag: '🇮🇩',
    role: 'personal',
    avatarGradient: 'from-lime-400 to-emerald-600',
    pubkey: makePubkey('siti'),
    balanceUsd: 615.0,
    ckbBalance: 7400,
    totalSavedUsd: 54.6,
    nearbyActive: false,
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
    avatarGradient: 'from-emerald-400 to-cyan-600',
    pubkey: makePubkey('kwame'),
    balanceUsd: 310.0,
    ckbBalance: 5100,
    totalSavedUsd: 33.4,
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
    avatarGradient: 'from-indigo-400 to-purple-600',
    pubkey: makePubkey('chloe'),
    balanceUsd: 1450.0,
    ckbBalance: 19800,
    totalSavedUsd: 112.0,
    nearbyActive: false,
    verified: true,
  },
  {
    handle: 'mateo',
    displayName: 'Mateo Cruz',
    homeCurrency: 'PHP',
    country: 'Philippines',
    city: 'Manila',
    flag: '🇵🇭',
    role: 'personal',
    avatarGradient: 'from-sky-400 to-blue-600',
    pubkey: makePubkey('mateo'),
    balanceUsd: 275.0,
    ckbBalance: 3200,
    totalSavedUsd: 27.9,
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
    localBalanceUsd: 620.0,
    remoteBalanceUsd: 380.0,
    capacityUsd: 1000.0,
    state: 'CHANNEL_READY',
    createdAt: new Date(Date.now() - 86400_000 * 3).toISOString(),
    mode: 'hosted_fiber_engine',
  },
  {
    channelId: '0x3b91c4e2d8a7f50622d9e1a3b4c5d6e7f8091a2b3c4d5e6f7a8b9c0d1e2f3a4b',
    peerName: 'Kugo Liquidity Hub · Lagos',
    peerPubkey: '02f1c8b9a7d6e5f40312233445566778899aabbccddeeff0011223344556677889',
    corridorRegion: 'West Africa Local',
    asset: 'RUSD',
    localBalanceUsd: 222.5,
    remoteBalanceUsd: 277.5,
    capacityUsd: 500.0,
    state: 'CHANNEL_READY',
    createdAt: new Date(Date.now() - 86400_000 * 2).toISOString(),
    mode: 'hosted_fiber_engine',
  },
  {
    channelId: '0x7c12e9a4b5f8d30199a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2',
    peerName: 'CKB Pudge Settlement Router',
    peerPubkey: '0399887766554433221100ffeeddccbbaa99887766554433221100aabbccddeeff',
    corridorRegion: 'Global CKB Native',
    asset: 'CKB',
    localBalanceUsd: 172.72,
    remoteBalanceUsd: 127.28,
    capacityUsd: 300.0,
    state: 'CHANNEL_READY',
    createdAt: new Date(Date.now() - 86400_000).toISOString(),
    mode: 'hosted_fiber_engine',
  },
];

function makeInitialPayments(): KugoPayment[] {
  const pre1 = '0x' + crypto.createHash('sha256').update('kugo-seed-1').digest('hex');
  const hash1 = '0x' + crypto.createHash('sha256').update(Buffer.from(pre1.slice(2), 'hex')).digest('hex');
  const pre2 = '0x' + crypto.createHash('sha256').update('kugo-seed-2').digest('hex');
  const hash2 = '0x' + crypto.createHash('sha256').update(Buffer.from(pre2.slice(2), 'hex')).digest('hex');
  const pre3 = '0x' + crypto.createHash('sha256').update('kugo-seed-3').digest('hex');
  const hash3 = '0x' + crypto.createHash('sha256').update(Buffer.from(pre3.slice(2), 'hex')).digest('hex');

  return [
    {
      id: 'kug_tx_9014',
      fromHandle: 'ibrahim',
      toHandle: 'budi',
      fromCurrency: 'NGN',
      toCurrency: 'IDR',
      sendAmountLocal: 79000,
      receiveAmountLocal: 797100,
      usdAmount: 50.0,
      kugoFeeUsd: 0.025,
      legacyFeeUsd: 5.3,
      savingsUsd: 5.28,
      asset: 'RUSD',
      memo: 'Design sprint milestone · Lagos → Jakarta',
      method: 'handle',
      status: 'Settled',
      latencyMs: 42,
      channelId: INITIAL_CHANNELS[0].channelId,
      invoiceAddress: `fibt1q50mp${hash1.slice(2, 34)}kugo9014`,
      paymentHash: hash1,
      preimage: pre1,
      routeHops: ['Kugo Edge (Nigeria)', 'Nervos Fiber LSP (Singapore)', 'Kugo Edge (Indonesia)'],
      mode: 'hosted_fiber_engine',
      createdAt: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
    },
    {
      id: 'kug_tx_9013',
      fromHandle: 'chloe',
      toHandle: 'ibrahim',
      fromCurrency: 'GBP',
      toCurrency: 'NGN',
      sendAmountLocal: 93.6,
      receiveAmountLocal: 189520,
      usdAmount: 120.0,
      kugoFeeUsd: 0.05,
      legacyFeeUsd: 10.06,
      savingsUsd: 10.01,
      asset: 'RUSD',
      memo: 'Consulting retainer · London → Lagos',
      method: 'handle',
      status: 'Settled',
      latencyMs: 39,
      channelId: INITIAL_CHANNELS[0].channelId,
      invoiceAddress: `fibt1q120mp${hash2.slice(2, 34)}kugo9013`,
      paymentHash: hash2,
      preimage: pre2,
      routeHops: ['Kugo Edge (United Kingdom)', 'Nervos Fiber LSP (Singapore)', 'Kugo Edge (Nigeria)'],
      mode: 'hosted_fiber_engine',
      createdAt: new Date(Date.now() - 1000 * 60 * 95).toISOString(),
    },
    {
      id: 'kug_tx_9012',
      fromHandle: 'ibrahim',
      toHandle: 'zuri_cafe',
      fromCurrency: 'NGN',
      toCurrency: 'NGN',
      sendAmountLocal: 8500,
      receiveAmountLocal: 8496,
      usdAmount: 5.38,
      kugoFeeUsd: 0.0027,
      legacyFeeUsd: 0.35,
      savingsUsd: 0.35,
      asset: 'RUSD',
      memo: 'Iced latte + coworking pass',
      method: 'qr',
      status: 'Settled',
      latencyMs: 31,
      channelId: INITIAL_CHANNELS[1].channelId,
      invoiceAddress: `fibt1q538p${hash3.slice(2, 34)}kugo9012`,
      paymentHash: hash3,
      preimage: pre3,
      routeHops: ['Kugo Edge (Nigeria)', 'Fiber Direct Channel'],
      mode: 'hosted_fiber_engine',
      createdAt: new Date(Date.now() - 1000 * 60 * 240).toISOString(),
    },
  ];
}

class KugoStore {
  users: Map<string, KugoUser>;
  channels: FiberChannel[];
  invoices: Map<string, KugoInvoice>;
  payments: KugoPayment[];
  private stateFile: string | null;

  constructor() {
    this.users = new Map(INITIAL_USERS.map((u) => [u.handle, { ...u }]));
    this.channels = INITIAL_CHANNELS.map((c) => ({ ...c }));
    this.invoices = new Map();
    this.payments = makeInitialPayments();
    this.stateFile =
      process.env.KUGO_EPHEMERAL === '1'
        ? null
        : process.env.VERCEL
          ? path.join(os.tmpdir(), 'kugo-fiber-state.json')
          : path.join(process.cwd(), 'data', 'kugo-fiber-state.json');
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
      // ignore corrupted or unreadable temp state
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
      // ignore write errors in read-only sandboxes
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

  registerUser(input: {
    handle: string;
    displayName: string;
    homeCurrency: CurrencyCode;
    country: string;
    city: string;
    flag: string;
    role?: 'personal' | 'merchant';
  }): KugoUser {
    const clean = this.normalizeHandle(input.handle);
    const existing = this.users.get(clean);
    if (existing) return existing;

    const user: KugoUser = {
      handle: clean,
      displayName: input.displayName.trim() || `@${clean}`,
      homeCurrency: input.homeCurrency,
      country: input.country,
      city: input.city || input.country,
      flag: input.flag,
      role: input.role ?? 'personal',
      avatarGradient: GRADIENTS[this.users.size % GRADIENTS.length],
      pubkey: makePubkey(clean),
      balanceUsd: 250.0,
      ckbBalance: 5000,
      totalSavedUsd: 0,
      nearbyActive: true,
      distanceMeters: 4,
      verified: true,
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
