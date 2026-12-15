export type CurrencyCode = 'USD' | 'NGN' | 'IDR' | 'KES' | 'GBP' | 'EUR' | 'PHP' | 'CKB';

export interface CurrencyMeta {
  code: CurrencyCode;
  name: string;
  symbol: string;
  flag: string;
  country: string;
  /** Units of this currency per 1.00 RUSD (USD stablecoin on Fiber) */
  ratePerUsd: number;
  decimals: number;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  USD: {
    code: 'USD',
    name: 'US Dollar (RUSD)',
    symbol: '$',
    flag: '🇺🇸',
    country: 'United States',
    ratePerUsd: 1,
    decimals: 2,
  },
  NGN: {
    code: 'NGN',
    name: 'Nigerian Naira',
    symbol: '₦',
    flag: '🇳🇬',
    country: 'Nigeria',
    ratePerUsd: 1580,
    decimals: 0,
  },
  IDR: {
    code: 'IDR',
    name: 'Indonesian Rupiah',
    symbol: 'Rp',
    flag: '🇮🇩',
    country: 'Indonesia',
    ratePerUsd: 15950,
    decimals: 0,
  },
  KES: {
    code: 'KES',
    name: 'Kenyan Shilling',
    symbol: 'KSh',
    flag: '🇰🇪',
    country: 'Kenya',
    ratePerUsd: 129,
    decimals: 0,
  },
  GBP: {
    code: 'GBP',
    name: 'British Pound',
    symbol: '£',
    flag: '🇬🇧',
    country: 'United Kingdom',
    ratePerUsd: 0.78,
    decimals: 2,
  },
  EUR: {
    code: 'EUR',
    name: 'Euro',
    symbol: '€',
    flag: '🇪🇺',
    country: 'European Union',
    ratePerUsd: 0.92,
    decimals: 2,
  },
  PHP: {
    code: 'PHP',
    name: 'Philippine Peso',
    symbol: '₱',
    flag: '🇵🇭',
    country: 'Philippines',
    ratePerUsd: 58.2,
    decimals: 0,
  },
  CKB: {
    code: 'CKB',
    name: 'Nervos CKB',
    symbol: 'CKB ',
    flag: '⚡',
    country: 'Nervos Network',
    ratePerUsd: 82.5,
    decimals: 2,
  },
};

let lastFxFetchMs = 0;
let fxSource: 'live_market_api' | 'cached_fallback' = 'cached_fallback';
let fxUpdatedAt = new Date().toISOString();
const FX_TTL_MS = 15 * 60 * 1000;

/**
 * Refreshes mid-market fiat rates from open.er-api.com (no API key required)
 * with a 15-minute cache and silent fallback so offline/unit tests never break.
 */
export async function refreshLiveFxRates(): Promise<{
  source: 'live_market_api' | 'cached_fallback';
  updatedAt: string;
}> {
  if (process.env.KUGO_EPHEMERAL === '1') {
    return { source: fxSource, updatedAt: fxUpdatedAt };
  }
  if (Date.now() - lastFxFetchMs < FX_TTL_MS && fxSource === 'live_market_api') {
    return { source: fxSource, updatedAt: fxUpdatedAt };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return { source: fxSource, updatedAt: fxUpdatedAt };
    const data = (await res.json()) as { result?: string; rates?: Record<string, number> };
    if (data.result === 'success' && data.rates) {
      const fiatKeys: CurrencyCode[] = ['NGN', 'IDR', 'KES', 'GBP', 'EUR', 'PHP'];
      for (const code of fiatKeys) {
        const rate = data.rates[code];
        if (typeof rate === 'number' && Number.isFinite(rate) && rate > 0) {
          CURRENCIES[code].ratePerUsd = Number(rate.toFixed(CURRENCIES[code].decimals === 0 ? 1 : 4));
        }
      }
      lastFxFetchMs = Date.now();
      fxSource = 'live_market_api';
      fxUpdatedAt = new Date().toISOString();
    }
  } catch {
    // Keep last known / fallback rates cleanly
  }
  return { source: fxSource, updatedAt: fxUpdatedAt };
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

export function calculateCorridorQuote(
  sendAmount: number,
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  fiberAsset: 'RUSD' | 'CKB' = 'RUSD'
): CorridorQuote {
  const from = CURRENCIES[fromCurrency] ?? CURRENCIES.USD;
  const to = CURRENCIES[toCurrency] ?? CURRENCIES.USD;
  const cleanAmount = Math.max(0.01, Number.isFinite(sendAmount) ? sendAmount : 1);

  const usdAmount = cleanAmount / from.ratePerUsd;
  const kugoFeeUsd = Math.min(0.05, Math.max(0.0008, Number((usdAmount * 0.0005).toFixed(4))));
  const kugoFeeLocal = Number((kugoFeeUsd * from.ratePerUsd).toFixed(from.decimals));

  const isCrossBorder = fromCurrency !== toCurrency;
  const legacyFeeUsd = Number(
    (isCrossBorder ? usdAmount * 0.068 + 1.9 : Math.max(0.35, usdAmount * 0.015)).toFixed(2)
  );
  const legacyFeeLocal = Number((legacyFeeUsd * from.ratePerUsd).toFixed(from.decimals));

  const wiseFeeUsd = Number(
    (isCrossBorder ? usdAmount * 0.019 + 0.75 : Math.max(0.15, usdAmount * 0.008)).toFixed(2)
  );

  const netUsd = Math.max(0, usdAmount - kugoFeeUsd);
  const receiveAmount = Number((netUsd * to.ratePerUsd).toFixed(to.decimals));
  const effectiveRate = Number((to.ratePerUsd / from.ratePerUsd).toFixed(6));

  const savingsVsLegacyUsd = Math.max(0, Number((legacyFeeUsd - kugoFeeUsd).toFixed(2)));
  const savingsVsLegacyLocal = Number((savingsVsLegacyUsd * from.ratePerUsd).toFixed(from.decimals));

  const shannonsOrBaseUnits =
    fiberAsset === 'CKB'
      ? BigInt(Math.max(100000, Math.round(usdAmount * CURRENCIES.CKB.ratePerUsd * 1e8))).toString()
      : BigInt(Math.max(1000, Math.round(usdAmount * 1e6))).toString();

  return {
    fromCurrency,
    toCurrency,
    sendAmount: cleanAmount,
    usdAmount: Number(usdAmount.toFixed(4)),
    receiveAmount,
    effectiveRate,
    kugoFeeUsd,
    kugoFeeLocal,
    legacyFeeUsd,
    legacyFeeLocal,
    wiseFeeUsd,
    savingsVsLegacyUsd,
    savingsVsLegacyLocal,
    settlementTimeLabel: '< 60 ms',
    legacyTimeLabel: isCrossBorder ? '1–3 business days' : '15–60 mins',
    fiberAsset,
    shannonsOrBaseUnits,
  };
}
