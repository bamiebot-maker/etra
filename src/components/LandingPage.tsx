import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Globe,
  Layers,
  Lock,
  QrCode,
  Radio,
  ShieldCheck,
  Store,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import { kugoApi } from '../lib/api';
import { formatMoney, shortHash } from '../lib/format';
import type { CorridorQuote, CurrencyCode, CurrencyMeta } from '../lib/types';
import type { ConnectedWallet } from '../lib/wallet';

interface LandingPageProps {
  currencies: CurrencyMeta[];
  currenciesMap: Record<string, CurrencyMeta>;
  wallet: ConnectedWallet | null;
  onOpenWalletModal: () => void;
  onEnterApp: (prefill?: { amount?: string; fromCurrency?: CurrencyCode; toCurrency?: CurrencyCode; asset?: 'RUSD' | 'CKB' }) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  currencies,
  currenciesMap,
  wallet,
  onOpenWalletModal,
  onEnterApp,
}) => {
  const [amount, setAmount] = useState('79000');
  const [fromCurrency, setFromCurrency] = useState<CurrencyCode>('NGN');
  const [toCurrency, setToCurrency] = useState<CurrencyCode>('IDR');
  const [asset, setAsset] = useState<'RUSD' | 'CKB'>('RUSD');
  const [quote, setQuote] = useState<CorridorQuote | null>(null);

  useEffect(() => {
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) return;
    let active = true;
    kugoApi
      .getQuote(num, fromCurrency, toCurrency, asset)
      .then((res) => {
        if (active) setQuote(res.quote);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [amount, fromCurrency, toCurrency, asset]);

  const swapCurrencies = () => {
    setFromCurrency(toCurrency);
    setToCurrency(fromCurrency);
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* ==================== HERO (Modeled on Images 1 & 2) ==================== */}
      <section className="bg-hero-hex text-white relative overflow-hidden">
        {/* Top Nav */}
        <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-8">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl amber-pill-gradient text-slate-950 font-black text-lg shadow-lg shadow-amber-500/20">
                K
              </div>
              <span className="text-lg font-extrabold tracking-tight text-white">kugo</span>
            </div>
            <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-zinc-300">
              <a href="#calculator" className="hover:text-amber-400 transition">Rates</a>
              <a href="#how-it-works" className="hover:text-amber-400 transition">How it works</a>
              <a href="#who-its-for" className="hover:text-amber-400 transition">Who it&apos;s for</a>
              <a href="#safety" className="hover:text-amber-400 transition">Safety</a>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenWalletModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10 transition"
            >
              <Wallet className="h-3.5 w-3.5 text-amber-400" />
              <span>{wallet ? shortHash(wallet.address, 6, 4) : 'Connect Wallet'}</span>
            </button>
            <button
              type="button"
              onClick={() => onEnterApp()}
              className="rounded-xl amber-pill-gradient px-4 py-2 text-xs font-bold text-slate-950 hover:opacity-95 transition shadow-lg shadow-amber-500/25"
            >
              Open App
            </button>
          </div>
        </header>

        {/* Hero Split */}
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-10 sm:px-6 lg:grid-cols-12 lg:px-8 lg:pb-24 lg:pt-14">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold text-amber-300">
              <Zap className="h-3.5 w-3.5" />
              Powered by Nervos CKB Fiber Network · &lt;60ms Finality
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black uppercase tracking-tight leading-[1.02] text-white">
              GET PAID,
              <br />
              YOUR WAY.
            </h1>

            <p className="max-w-md text-sm sm:text-base text-zinc-300 leading-relaxed">
              Kugo gives freelancers, everyday people, and merchants a faster way to send and get paid across borders — by <strong className="text-white">@handle</strong>, <strong className="text-white">QR code</strong>, or <strong className="text-white">Nearby Tap</strong>.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onEnterApp()}
                className="inline-flex items-center gap-2 rounded-xl amber-pill-gradient px-6 py-3.5 text-sm font-extrabold text-slate-950 hover:opacity-95 transition shadow-xl shadow-amber-500/25"
              >
                Launch Kugo App
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onOpenWalletModal}
                className="inline-flex items-center gap-2 rounded-xl bg-[#fff8ec] px-6 py-3.5 text-sm font-bold text-slate-950 hover:bg-white transition"
              >
                <Wallet className="h-4 w-4 text-amber-600" />
                {wallet ? 'Wallet Connected' : 'Connect Wallet'}
              </button>
            </div>
          </div>

          {/* Tilted Dark-Glass Phone Showcase (Just like Image 2!) */}
          <div className="lg:col-span-6 flex justify-center lg:justify-end">
            <div className="relative w-full max-w-[310px] sm:max-w-[330px] -rotate-6 hover:rotate-0 transition-transform duration-500">
              <div className="rounded-[38px] border border-white/15 bg-gradient-to-b from-zinc-800/90 via-zinc-900/95 to-black p-4 shadow-[0_32px_80px_-20px_rgba(245,158,11,0.35)] backdrop-blur-xl">
                {/* Phone Top Bar */}
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-500 text-[11px] font-black text-slate-950">
                      IB
                    </div>
                    <span className="text-xs font-bold text-white">Hello, Ibrahim 👋</span>
                  </div>
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                    44ms
                  </span>
                </div>

                {/* Phone Balance Card */}
                <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.06] p-4">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                    Spendable Fiber Balance
                  </div>
                  <div className="mt-1 text-2xl font-black text-white tabular-nums">
                    ₦1,331,150
                  </div>
                  <div className="mt-1 text-[11px] text-amber-300 font-semibold">
                    $842.50 RUSD · Saved $68.40 in FX
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-white/10 py-2 text-[10px] font-semibold text-white">
                      @Handle
                    </div>
                    <div className="rounded-xl bg-white/10 py-2 text-[10px] font-semibold text-white">
                      Scan QR
                    </div>
                    <div className="rounded-xl amber-pill-gradient py-2 text-[10px] font-extrabold text-slate-950">
                      Send
                    </div>
                  </div>
                </div>

                {/* Live Exchange Pills */}
                <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3 space-y-2">
                  <div className="text-[10px] font-semibold text-zinc-400">Live Kugo Rates</div>
                  <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-slate-900">
                    <span className="text-[11px] font-bold">🇺🇸 1 USD</span>
                    <ArrowLeftRight className="h-3 w-3 text-amber-500" />
                    <span className="text-[11px] font-extrabold tabular-nums">
                      🇳🇬 ₦{(currenciesMap.NGN?.ratePerUsd ?? 1580).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-slate-900">
                    <span className="text-[11px] font-bold">🇺🇸 1 USD</span>
                    <ArrowLeftRight className="h-3 w-3 text-amber-500" />
                    <span className="text-[11px] font-extrabold tabular-nums">
                      🇮🇩 Rp {(currenciesMap.IDR?.ratePerUsd ?? 15950).toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Bottom Phone CTA */}
                <div className="mt-3 flex items-center justify-between rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5">
                  <div>
                    <div className="text-[11px] font-bold text-white">Pay @budi in Jakarta</div>
                    <div className="text-[10px] text-amber-300">Fee: $0.015 · Arrives in &lt;60ms</div>
                  </div>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl amber-pill-gradient text-slate-950">
                    <ArrowRight className="h-4 w-4" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== SECTION 2: LIVE CALCULATOR (Image 1 & 2) ==================== */}
      <section id="calculator" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-4">
            <h2 className="text-3xl sm:text-4xl font-black uppercase tracking-tight text-slate-900 leading-tight">
              CLEAR RATES,
              <br />
              ZERO SURPRISES.
            </h2>
            <p className="max-w-md text-sm sm:text-base text-slate-600 leading-relaxed">
              Check the exact rate before you send. No hidden 7% bank markups, no 3-day wire delays — your money settles over Nervos Fiber in under a second.
            </p>
            <div className="flex flex-wrap gap-3 pt-2 text-xs font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 border border-amber-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-amber-600" /> Live Market FX Rates
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 border border-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Save up to 98% vs. Western Union
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 space-y-4">
              {/* Rail Selector */}
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                <div>
                  <div className="text-xs font-bold text-slate-900">Nervos Fiber Rail</div>
                  <div className="text-[11px] text-slate-500">Instant off-chain settlement · &lt;60ms</div>
                </div>
                <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200 text-xs">
                  {(['RUSD', 'CKB'] as const).map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setAsset(a)}
                      className={`rounded-lg px-3 py-1 font-bold transition ${
                        asset === a ? 'amber-pill-gradient text-slate-950' : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {a}
                    </button>
                  ))}
                </div>
              </div>

              {/* You Send */}
              <div className="rounded-2xl border border-slate-200 p-4">
                <div className="text-[11px] font-semibold text-slate-400">You Send</div>
                <div className="mt-1.5 flex items-center justify-between gap-3">
                  <select
                    value={fromCurrency}
                    onChange={(e) => setFromCurrency(e.target.value as CurrencyCode)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none"
                  >
                    {currencies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.code}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full text-right text-2xl font-black text-slate-900 focus:outline-none tabular-nums"
                  />
                </div>
              </div>

              {/* Swap Button */}
              <div className="flex justify-center -my-2 relative z-10">
                <button
                  type="button"
                  onClick={swapCurrencies}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-white shadow-md hover:bg-amber-500 hover:text-slate-950 transition"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                </button>
              </div>

              {/* Recipient Gets */}
              <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
                <div className="text-[11px] font-semibold text-amber-700">Recipient Gets Instantly</div>
                <div className="mt-1.5 flex items-center justify-between gap-3">
                  <select
                    value={toCurrency}
                    onChange={(e) => setToCurrency(e.target.value as CurrencyCode)}
                    className="rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none"
                  >
                    {currencies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.code}
                      </option>
                    ))}
                  </select>
                  <div className="text-right text-2xl font-black text-slate-900 tabular-nums">
                    {quote ? formatMoney(quote.receiveAmount, toCurrency, currenciesMap) : '—'}
                  </div>
                </div>
              </div>

              {quote && (
                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-500">
                    Kugo Fee: <strong className="text-slate-900">${quote.kugoFeeUsd.toFixed(4)}</strong> (vs ${quote.legacyFeeUsd.toFixed(2)} wire)
                  </span>
                  <span className="font-extrabold text-emerald-600">
                    Save ${quote.savingsVsLegacyUsd.toFixed(2)}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => onEnterApp({ amount, fromCurrency, toCurrency, asset })}
                className="w-full rounded-xl amber-pill-gradient py-3.5 text-sm font-extrabold text-slate-950 hover:opacity-95 transition shadow-lg shadow-amber-500/25"
              >
                Send Now via Fiber
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== SECTION 3: HOW IT WORKS (4 Visual Cards) ==================== */}
      <section id="how-it-works" className="bg-slate-50 py-16 lg:py-20 border-y border-slate-100">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-slate-900">
              HOW KUGO WORKS
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Four simple ways to move money globally without touching a complicated wallet address.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                tag: 'Step 1 · @Handle',
                amount: '₦79,000 → Rp 797k',
                desc: 'Pay anyone by their universal @handle across 8 currency rails.',
                bg: 'from-slate-900 to-slate-800',
              },
              {
                tag: 'Step 2 · Scan QR',
                amount: 'Rp 120,000 POS',
                desc: 'Scan a friend or café QR code and settle in under 60ms.',
                bg: 'from-amber-600 to-orange-700',
              },
              {
                tag: 'Step 3 · Nearby Tap',
                amount: '12m · Bluetooth',
                desc: 'Spot nearby Kugo users and merchants on the live radar.',
                bg: 'from-emerald-700 to-teal-900',
              },
              {
                tag: 'Step 4 · Fiber Proof',
                amount: '44ms · Verified',
                desc: 'Every transfer includes a verifiable Fiber HTLC math receipt.',
                bg: 'from-indigo-800 to-slate-900',
              },
            ].map((card) => (
              <div
                key={card.tag}
                className={`rounded-3xl bg-gradient-to-br ${card.bg} p-6 text-white flex flex-col justify-between min-h-[210px] shadow-lg`}
              >
                <span className="inline-flex w-fit rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold backdrop-blur-sm">
                  {card.tag}
                </span>
                <div>
                  <div className="text-xl font-black tracking-tight tabular-nums">{card.amount}</div>
                  <p className="mt-1.5 text-xs text-white/80 leading-relaxed">{card.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== SECTION 4: USE KUGO YOUR WAY ==================== */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20 space-y-12">
        <div className="text-center">
          <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-slate-900">
            USE KUGO YOUR WAY
          </h2>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {[
            {
              icon: Globe,
              title: 'Send Across Borders Without 7% Fees',
              desc: 'Pay teammates in Jakarta, family in Lagos, or clients in London using RUSD & CKB channels — keep the money banks used to take.',
              badge: '🇳🇬 NGN ↔ 🇮🇩 IDR ↔ 🇬🇧 GBP',
            },
            {
              icon: QrCode,
              title: 'Instant Merchant POS & Shareable Links',
              desc: 'Generate a live payment QR or share a 1-tap Kugo link on WhatsApp. Buyers pay in their currency, you receive in yours.',
              badge: 'kugo-fiber.vercel.app/?pay=@you',
            },
            {
              icon: Radio,
              title: 'Pay People Standing Right Next to You',
              desc: 'Turn on Nearby Radar to discover friends and coffee shops around you over Bluetooth — no typing, no mistakes.',
              badge: 'Web Bluetooth + Proximity Radar',
            },
            {
              icon: Layers,
              title: 'Real Nervos Fiber Payment Channels',
              desc: 'Open a channel once and send unlimited sub-second payments off-chain, backed by Nervos CKB Layer-1 security.',
              badge: 'fnn JSON-RPC 2.0 Ready',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm flex gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600">
                  <Icon className="h-6 w-6" />
                </div>
                <div>
                  <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                    {item.badge}
                  </span>
                  <h3 className="mt-2 text-base font-extrabold text-slate-900">{item.title}</h3>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ==================== SECTION 5: WHO IS KUGO FOR? (Dark Band) ==================== */}
      <section id="who-its-for" className="bg-hero-hex py-16 lg:py-20 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight">
              WHO IS KUGO FOR?
            </h2>
            <p className="mt-2 text-sm text-zinc-400">
              Built for real people moving money between emerging markets and the world.
            </p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Users, title: 'Freelancers', desc: 'Get paid by global clients in seconds with zero bank delays.' },
              { icon: Store, title: 'Local Merchants', desc: 'Accept instant QR & Nearby payments with near-zero fees.' },
              { icon: Globe, title: 'Diaspora & Family', desc: 'Send money home across Africa & Southeast Asia without 7% markups.' },
              { icon: Zap, title: 'Remote Teams', desc: 'Settle international sprints and micro-payouts in <60ms.' },
            ].map((p) => {
              const Icon = p.icon;
              return (
                <div key={p.title} className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur-sm">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-extrabold text-white">{p.title}</h3>
                  <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">{p.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ==================== SECTION 6: SAFETY FIRST ==================== */}
      <section id="safety" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center max-w-xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-slate-900">
            SAFETY FIRST
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Every Kugo payment is protected by Nervos CKB Layer-1 settlement and verifiable cryptography.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6 flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Backed by Nervos CKB Layer-1</h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
                Payment channels lock funds on Nervos Proof-of-Work Layer 1. You stay in control of your wallet — Kugo never holds your private keys.
              </p>
            </div>
          </div>
          <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6 flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <Lock className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Verified Math Proof on Every Transfer</h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
                Every payment uses a SHA-256 HTLC preimage secret so money only leaves your balance when the recipient cryptographically confirms delivery.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== FOOTER CTA ==================== */}
      <footer className="bg-hero-hex text-white py-14">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-4 sm:flex-row sm:px-6 lg:px-8">
          <div>
            <h2 className="text-2xl font-black uppercase tracking-tight">
              SEND &amp; RECEIVE MONEY GLOBALLY NOW
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Built on Nervos Fiber Network · Open source for Show Me the Use Case Hackathon
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onEnterApp()}
              className="rounded-xl amber-pill-gradient px-6 py-3 text-xs font-extrabold text-slate-950 hover:opacity-95 transition"
            >
              Open Kugo App
            </button>
            <button
              type="button"
              onClick={onOpenWalletModal}
              className="rounded-xl bg-[#fff8ec] px-6 py-3 text-xs font-bold text-slate-950 hover:bg-white transition"
            >
              Connect Wallet
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
