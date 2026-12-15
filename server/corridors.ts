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
  // Fiber Network off-chain routing fee: 0.05% capped tiny (min $0.0008, max $0.05)
  const kugoFeeUsd = Math.min(0.05, Math.max(0.0008, Number((usdAmount * 0.0005).toFixed(4))));
  const kugoFeeLocal = Number((kugoFeeUsd * from.ratePerUsd).toFixed(from.decimals));

  // Traditional Western Union / Bank Wire average cross-border cost: 6.8% + $1.90 flat
  const isCrossBorder = fromCurrency !== toCurrency;
  const legacyFeeUsd = Number(
    (isCrossBorder ? usdAmount * 0.068 + 1.9 : Math.max(0.35, usdAmount * 0.015)).toFixed(2)
  );
  const legacyFeeLocal = Number((legacyFeeUsd * from.ratePerUsd).toFixed(from.decimals));

  // Wise / fintech app average: 1.9% + $0.75
  const wiseFeeUsd = Number(
    (isCrossBorder ? usdAmount * 0.019 + 0.75 : Math.max(0.15, usdAmount * 0.008)).toFixed(2)
  );

  const netUsd = Math.max(0, usdAmount - kugoFeeUsd);
  const receiveAmount = Number((netUsd * to.ratePerUsd).toFixed(to.decimals));
  const effectiveRate = Number((to.ratePerUsd / from.ratePerUsd).toFixed(6));

  const savingsVsLegacyUsd = Math.max(0, Number((legacyFeeUsd - kugoFeeUsd).toFixed(2)));
  const savingsVsLegacyLocal = Number((savingsVsLegacyUsd * from.ratePerUsd).toFixed(from.decimals));

  // Convert USD to CKB shannons (1 CKB = 10^8 shannons) or RUSD base units (10^6)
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
