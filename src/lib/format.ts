import type { CurrencyCode, CurrencyMeta } from './types';

export function formatMoney(
  amount: number,
  currency: CurrencyCode,
  currencies: Record<string, CurrencyMeta>
): string {
  const meta = currencies[currency];
  if (!meta) return `$${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  const formatted = amount.toLocaleString(undefined, {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  });
  return `${meta.symbol}${formatted}`;
}

export function shortHash(hash: string, lead = 10, tail = 6): string {
  if (!hash || hash.length <= lead + tail + 2) return hash;
  return `${hash.slice(0, lead)}…${hash.slice(-tail)}`;
}

export function timeAgo(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export interface ParsedKugoQr {
  handle?: string;
  amount?: number;
  currency?: CurrencyCode;
  memo?: string;
  invoiceAddress?: string;
}

export function encodeKugoQr(params: {
  handle: string;
  amount?: number;
  currency?: CurrencyCode;
  memo?: string;
  invoiceAddress?: string;
}): string {
  const qs = new URLSearchParams();
  if (params.amount && params.amount > 0) qs.set('amount', String(params.amount));
  if (params.currency) qs.set('currency', params.currency);
  if (params.memo) qs.set('memo', params.memo);
  if (params.invoiceAddress) qs.set('invoice', params.invoiceAddress);
  const query = qs.toString();
  return `kugo://pay/@${params.handle}${query ? `?${query}` : ''}`;
}

export function parseKugoQr(raw: string): ParsedKugoQr | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.toLowerCase().startsWith('kugo://pay/')) {
    try {
      const url = new URL(trimmed.replace(/^kugo:\/\//i, 'https://kugo.local/'));
      const handlePart = url.pathname.replace(/^\/pay\/@?/, '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase();
      const amountNum = url.searchParams.get('amount') ? Number(url.searchParams.get('amount')) : undefined;
      const currency = (url.searchParams.get('currency')?.toUpperCase() || undefined) as CurrencyCode | undefined;
      return {
        handle: handlePart || undefined,
        amount: amountNum && Number.isFinite(amountNum) ? amountNum : undefined,
        currency,
        memo: url.searchParams.get('memo') || undefined,
        invoiceAddress: url.searchParams.get('invoice') || undefined,
      };
    } catch {
      return null;
    }
  }

  if (trimmed.startsWith('@')) {
    return { handle: trimmed.slice(1).toLowerCase().replace(/[^a-z0-9_]/g, '') };
  }

  if (/^fib[tb]1/i.test(trimmed)) {
    return { invoiceAddress: trimmed };
  }

  return null;
}
