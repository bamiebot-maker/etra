import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { list, put } from '@vercel/blob';
import { deriveValidCkbTestnetAddress } from './ckbAddress.js';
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
  avatarUrl?: string;
  pubkey: string;
  ckbDepositAddress: string;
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

export interface OwnedFiberChannel extends FiberChannel {
  ownerHandle: string;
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
  idempotencyKey?: string;
  createdAt: string;
}

interface PersistedDbState {
  users: KugoUser[];
  channels: OwnedFiberChannel[];
  invoices: KugoInvoice[];
  payments: KugoPayment[];
}

function makePubkey(seed: string): string {
  return '02' + crypto.createHash('sha256').update(`etra-fiber-${seed}`).digest('hex');
}

const GRADIENTS = [
  'from-amber-500 to-orange-600',
  'from-emerald-500 to-teal-600',
  'from-sky-500 to-blue-600',
  'from-violet-500 to-indigo-600',
  'from-rose-500 to-pink-600',
];

const BLOB_STATE_KEY = 'etra-db/state.json';

/**
 * 100% Real, Zero-Fake-Data Store for etra.
 * - Zero fake users, zero fake channels, zero fake transactions.
 * - In production on Vercel (BLOB_READ_WRITE_TOKEN set), persists atomically to
 *   etra's dedicated isolated Vercel Blob store (`etra-storage`) so every serverless
 *   lambda shares live state.
 * - Locally falls back to `data/etra-db.json` (or in-memory when KUGO_EPHEMERAL=1 for tests).
 */
class EtraStore {
  users: Map<string, KugoUser> = new Map();
  channels: OwnedFiberChannel[] = [];
  invoices: Map<string, KugoInvoice> = new Map();
  payments: KugoPayment[] = [];
  private lastLoadMs = 0;
  private localFile: string | null;

  constructor() {
    this.localFile =
      process.env.KUGO_EPHEMERAL === '1'
        ? null
        : path.join(process.cwd(), 'data', 'etra-db.json');
    if (this.localFile && !process.env.BLOB_READ_WRITE_TOKEN) {
      this.loadLocalFile();
    }
  }

  private hasCloudBlob(): boolean {
    return Boolean(process.env.BLOB_READ_WRITE_TOKEN) && process.env.KUGO_EPHEMERAL !== '1';
  }

  private applyState(raw: Partial<PersistedDbState>) {
    if (Array.isArray(raw.users)) {
      this.users = new Map(raw.users.map((u) => [u.handle, u]));
    }
    if (Array.isArray(raw.channels)) {
      this.channels = raw.channels;
    }
    if (Array.isArray(raw.invoices)) {
      this.invoices = new Map(raw.invoices.map((i) => [i.invoiceAddress, i]));
    }
    if (Array.isArray(raw.payments)) {
      this.payments = raw.payments;
    }
  }

  private loadLocalFile() {
    if (!this.localFile) return;
    try {
      if (!fs.existsSync(this.localFile)) return;
      const raw = JSON.parse(fs.readFileSync(this.localFile, 'utf8')) as Partial<PersistedDbState>;
      this.applyState(raw);
    } catch {
      // ignore
    }
  }

  async ensureLoaded(force = false): Promise<void> {
    if (!this.hasCloudBlob()) return;
    // Refresh from cloud blob at most every 1.5s unless forced
    if (!force && Date.now() - this.lastLoadMs < 1500) return;

    try {
      const { blobs } = await list({ prefix: BLOB_STATE_KEY, limit: 5 });
      const match = blobs.find((b) => b.pathname === BLOB_STATE_KEY) || blobs[0];
      if (match?.url) {
        const res = await fetch(`${match.url}?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
          const raw = (await res.json()) as Partial<PersistedDbState>;
          this.applyState(raw);
        }
      }
      this.lastLoadMs = Date.now();
    } catch {
      // keep in-memory cache if transient network error occurs
    }
  }

  async saveSnapshot(): Promise<void> {
    const payload: PersistedDbState = {
      users: Array.from(this.users.values()),
      channels: this.channels,
      invoices: Array.from(this.invoices.values()).slice(-200),
      payments: this.payments.slice(0, 500),
    };

    if (this.hasCloudBlob()) {
      try {
        await put(BLOB_STATE_KEY, JSON.stringify(payload), {
          access: 'public',
          addRandomSuffix: false,
          allowOverwrite: true,
          contentType: 'application/json',
        });
        this.lastLoadMs = Date.now();
        return;
      } catch (err) {
        console.error('Failed to persist etra state to Vercel Blob:', err);
      }
    }

    if (this.localFile) {
      try {
        fs.mkdirSync(path.dirname(this.localFile), { recursive: true });
        fs.writeFileSync(this.localFile, JSON.stringify(payload), 'utf8');
      } catch {
        // ignore read-only fs
      }
    }
  }

  resetForTest() {
    this.users.clear();
    this.channels = [];
    this.invoices.clear();
    this.payments = [];
    this.lastLoadMs = 0;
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

  async registerWalletUser(input: {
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
  }): Promise<KugoUser> {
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
      ckbDepositAddress: input.walletAddress.startsWith('ckt1')
        ? input.walletAddress
        : deriveValidCkbTestnetAddress(input.walletAddress),
      balanceUsd: 0,
      ckbBalance: Number((input.initialCkbBalance ?? 0).toFixed(2)),
      totalSavedUsd: 0,
      nearbyActive: false, // Off by default until user explicitly turns on Bluetooth/Nearby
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
    await this.saveSnapshot();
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
    return Array.from(this.users.values()).filter((u) => u.nearbyActive && u.handle !== ex);
  }

  getChannelsForHandle(handle: string): OwnedFiberChannel[] {
    const clean = this.normalizeHandle(handle);
    return this.channels.filter((c) => c.ownerHandle === clean);
  }

  getPaymentsForHandle(handle: string): KugoPayment[] {
    const clean = this.normalizeHandle(handle);
    return this.payments.filter((p) => p.fromHandle === clean || p.toHandle === clean);
  }
}

export const kugoStore = new EtraStore();
