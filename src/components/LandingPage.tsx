import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Globe,
  Home,
  Layers,
  Lock,
  QrCode,
  Radio,
  Send,
  ShieldCheck,
  Store,
  Users,
  Wallet,
  Wifi,
  Zap,
} from 'lucide-react';
import { kugoApi } from '../lib/api';
import { formatMoney, shortHash } from '../lib/format';
import type { CorridorQuote, CurrencyCode, CurrencyMeta } from '../lib/types';
import type { ConnectedWallet } from '../lib/wallet';
import { EtraLogo } from './EtraLogo';

interface LandingPageProps {
  currencies: CurrencyMeta[];
  currenciesMap: Record<string, CurrencyMeta>;
  wallet: ConnectedWallet | null;
  activeHandle: string | null;
  ckbTipBlock: number | null;
  onOpenWalletModal: () => void;
  onEnterApp: (prefill?: {
    amount?: string;
    fromCurrency?: CurrencyCode;
    toCurrency?: CurrencyCode;
    asset?: 'RUSD' | 'CKB';
  }) => void;
}

/**
 * Smooth IntersectionObserver scroll-reveal wrapper (runs once cleanly, zero layout shift).
 */
const Reveal: React.FC<{
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}> = ({ children, delayMs = 0, className = '' }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -30px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`transition-all duration-700 ease-out will-change-transform ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-7'
      } ${className}`}
    >
      {children}
    </div>
  );
};

export const LandingPage: React.FC<LandingPageProps> = ({
  currencies,
  currenciesMap,
  wallet,
  activeHandle,
  ckbTipBlock,
  onOpenWalletModal,
  onEnterApp,
}) => {
  const [amount, setAmount] = useState('79000');
  const [fromCurrency, setFromCurrency] = useState<CurrencyCode>('NGN');
  const [toCurrency, setToCurrency] = useState<CurrencyCode>('IDR');
  const [asset, setAsset] = useState<'RUSD' | 'CKB'>('RUSD');
  const [quote, setQuote] = useState<CorridorQuote | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 24);
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(docHeight > 0 ? Math.min(100, Math.round((y / docHeight) * 100)) : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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
    <div className="min-h-screen w-full overflow-x-hidden bg-white text-slate-900">
      {/* ==================== FIXED STICKY HEADER (Always Visible While Scrolling!) ==================== */}
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 ${
          scrolled
            ? 'bg-[#141311]/92 backdrop-blur-xl border-b border-white/10 shadow-[0_10px_35px_-15px_rgba(0,0,0,0.65)]'
            : 'bg-[#141311]/60 backdrop-blur-md border-b border-white/[0.06]'
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6 lg:gap-8 min-w-0">
            <a href="#" className="shrink-0">
              <EtraLogo size="md" darkBg />
            </a>
            <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-zinc-300">
              <a href="#calculator" className="hover:text-amber-400 transition">Rates</a>
              <a href="#how-it-works" className="hover:text-amber-400 transition">How it works</a>
              <a href="#who-its-for" className="hover:text-amber-400 transition">Who it&apos;s for</a>
              <a href="#safety" className="hover:text-amber-400 transition">Safety</a>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenWalletModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-[11px] sm:text-xs font-semibold text-white hover:bg-white/10 transition"
            >
              <Wallet className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span className="max-w-[92px] sm:max-w-none truncate">
                {wallet ? shortHash(wallet.address, 6, 4) : 'Connect'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onEnterApp()}
              className="rounded-xl amber-pill-gradient px-3.5 sm:px-4 py-2 text-[11px] sm:text-xs font-extrabold text-slate-950 hover:opacity-95 transition shadow-lg shadow-amber-500/25"
            >
              {activeHandle ? 'Dashboard' : 'Open App'}
            </button>
          </div>
        </div>
        {/* Subtle live scroll progress bar */}
        <div className="h-[2px] w-full bg-transparent">
          <div
            className="h-full amber-pill-gradient transition-[width] duration-150"
            style={{ width: `${scrollProgress}%` }}
          />
        </div>
      </header>

      {/* ==================== HERO ==================== */}
      <section className="bg-hero-hex text-white relative overflow-hidden pt-20 sm:pt-24">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-8 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:pb-24 lg:pt-12">
          <Reveal className="lg:col-span-6 space-y-5 text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold text-amber-300">
              <Zap className="h-3.5 w-3.5 shrink-0" />
              <span>
                Nervos CKB Fiber Network · {ckbTipBlock ? `Block #${ckbTipBlock.toLocaleString()}` : '<60ms Finality'}
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black uppercase tracking-tight leading-[1.03] text-white">
              GET PAID,
              <br />
              YOUR WAY.
            </h1>

            <p className="max-w-md text-sm sm:text-base text-zinc-300 leading-relaxed">
              Send and receive money across borders in under a second by <strong className="text-white">@handle</strong>, <strong className="text-white">QR code</strong>, or <strong className="text-white">Nearby Tap</strong> — backed by your own wallet on Nervos Fiber.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onEnterApp()}
                className="inline-flex items-center justify-center gap-2 rounded-xl amber-pill-gradient px-6 py-3.5 text-sm font-extrabold text-slate-950 hover:opacity-95 transition shadow-xl shadow-amber-500/25"
              >
                {activeHandle ? `Open @${activeHandle}` : 'Launch etra App'}
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onOpenWalletModal}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#fff8ec] px-6 py-3.5 text-sm font-bold text-slate-950 hover:bg-white transition"
              >
                <Wallet className="h-4 w-4 text-amber-600" />
                {wallet ? 'Wallet Connected' : 'Connect Wallet'}
              </button>
            </div>
          </Reveal>

          {/* Realistic Titanium Smartphone Hardware Mockup with Smooth Float */}
          <Reveal delayMs={140} className="lg:col-span-6 flex justify-center lg:justify-end">
            <div className="animate-float-slow relative w-[304px] sm:w-[322px] lg:-rotate-3 lg:hover:rotate-0 transition-transform duration-500">
              <div className="absolute -left-[3px] top-24 h-7 w-[3px] rounded-l-sm bg-zinc-600" />
              <div className="absolute -left-[3px] top-36 h-12 w-[3px] rounded-l-sm bg-zinc-600" />
              <div className="absolute -left-[3px] top-52 h-12 w-[3px] rounded-l-sm bg-zinc-600" />
              <div className="absolute -right-[3px] top-36 h-16 w-[3px] rounded-r-sm bg-zinc-600" />

              <div className="rounded-[50px] bg-gradient-to-b from-zinc-600 via-zinc-800 to-zinc-700 p-[3px] shadow-[0_36px_90px_-18px_rgba(245,158,11,0.38),0_20px_50px_-15px_rgba(0,0,0,0.9)]">
                <div className="rounded-[47px] bg-[#0b0b0d] p-[10px]">
                  <div className="relative overflow-hidden rounded-[38px] bg-gradient-to-b from-[#17161a] via-[#111114] to-[#0a0a0c] px-4 pb-3 pt-2.5">
                    <div className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-white/[0.04] blur-2xl" />

                    <div className="relative flex items-center justify-between px-1.5 pb-3 text-[10px] font-bold text-white">
                      <span className="tabular-nums">9:41</span>
                      <div className="h-[22px] w-[86px] rounded-full bg-black ring-1 ring-white/10 flex items-center justify-end pr-2">
                        <span className="h-2 w-2 rounded-full bg-zinc-800 ring-1 ring-indigo-500/40" />
                      </div>
                      <div className="flex items-center gap-1.5 text-zinc-200">
                        <Wifi className="h-3 w-3" />
                        <div className="flex items-center">
                          <div className="h-2.5 w-5 rounded-[3px] border border-white/60 p-[1.5px]">
                            <div className="h-full w-4/5 rounded-[1px] bg-white" />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <EtraLogo size="sm" darkBg />
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        &lt;60ms
                      </span>
                    </div>

                    <div className="mt-3.5 rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
                      <div className="text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                        Self-Custody Fiber Wallet
                      </div>
                      <div className="mt-1 text-lg font-black text-white truncate">
                        {wallet ? shortHash(wallet.address, 8, 6) : 'Connect Wallet'}
                      </div>
                      <div className="mt-0.5 text-[10px] font-semibold text-amber-300">
                        Zero hidden fees · Live market FX
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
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

                    <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3 space-y-2">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-semibold text-zinc-400">Live Market Rates</span>
                        <span className="font-bold text-emerald-400">Live</span>
                      </div>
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

                    <button
                      type="button"
                      onClick={() => onEnterApp()}
                      className="mt-3 flex w-full items-center justify-between rounded-2xl border border-amber-500/30 bg-amber-500/12 px-3 py-2.5 text-left hover:bg-amber-500/20 transition"
                    >
                      <div>
                        <div className="text-[11px] font-bold text-white">Start Sending Globally</div>
                        <div className="text-[10px] text-amber-300">Claim your @handle on etra</div>
                      </div>
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg amber-pill-gradient text-slate-950">
                        <ArrowRight className="h-3.5 w-3.5" />
                      </div>
                    </button>

                    <div className="mt-3.5 flex items-center justify-around border-t border-white/10 pt-2.5 text-zinc-500">
                      <Home className="h-3.5 w-3.5 text-amber-400" />
                      <Send className="h-3.5 w-3.5" />
                      <div className="flex h-6 w-6 items-center justify-center rounded-lg amber-pill-gradient text-slate-950">
                        <QrCode className="h-3.5 w-3.5" />
                      </div>
                      <Radio className="h-3.5 w-3.5" />
                      <Layers className="h-3.5 w-3.5" />
                    </div>

                    <div className="mx-auto mt-3 h-1 w-24 rounded-full bg-white/30" />
                  </div>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ==================== SECTION 2: LIVE CALCULATOR ==================== */}
      <section id="calculator" className="scroll-mt-20 mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 lg:py-24">
        <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <Reveal className="lg:col-span-6 space-y-4">
            <h2 className="text-3xl sm:text-4xl font-black uppercase tracking-tight text-slate-900 leading-tight">
              CLEAR RATES,
              <br />
              ZERO SURPRISES.
            </h2>
            <p className="max-w-md text-sm sm:text-base text-slate-600 leading-relaxed">
              Check the real live rate before you send. No hidden 7% bank markups, no 3-day wire delays — your money settles over Nervos Fiber in under a second.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-2 text-xs font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 border border-amber-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-amber-600" /> Live Market FX API
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 border border-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Save up to 98% vs. Bank Wires
              </span>
            </div>
          </Reveal>

          <Reveal delayMs={120} className="lg:col-span-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl shadow-slate-200/60 space-y-4 hover:shadow-2xl transition-shadow duration-300">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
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

              <div className="rounded-2xl border border-slate-200 p-4">
                <div className="text-[11px] font-semibold text-slate-400">You Send</div>
                <div className="mt-1.5 flex items-center justify-between gap-3">
                  <select
                    value={fromCurrency}
                    onChange={(e) => setFromCurrency(e.target.value as CurrencyCode)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-900 focus:outline-none shrink-0"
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
                    className="w-full min-w-0 text-right text-xl sm:text-2xl font-black text-slate-900 focus:outline-none tabular-nums"
                  />
                </div>
              </div>

              <div className="flex justify-center -my-2 relative z-10">
                <button
                  type="button"
                  onClick={swapCurrencies}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-white shadow-md hover:bg-amber-500 hover:text-slate-950 transition"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                </button>
              </div>

              <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
                <div className="text-[11px] font-semibold text-amber-700">Recipient Gets Instantly</div>
                <div className="mt-1.5 flex items-center justify-between gap-3">
                  <select
                    value={toCurrency}
                    onChange={(e) => setToCurrency(e.target.value as CurrencyCode)}
                    className="rounded-xl border border-amber-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 focus:outline-none shrink-0"
                  >
                    {currencies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.code}
                      </option>
                    ))}
                  </select>
                  <div className="text-right text-xl sm:text-2xl font-black text-slate-900 tabular-nums truncate">
                    {quote ? formatMoney(quote.receiveAmount, toCurrency, currenciesMap) : '—'}
                  </div>
                </div>
              </div>

              {quote && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-500">
                    etra Fee: <strong className="text-slate-900">${quote.kugoFeeUsd.toFixed(4)}</strong> (vs ${quote.legacyFeeUsd.toFixed(2)} wire)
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
          </Reveal>
        </div>
      </section>

      {/* ==================== SECTION 3: HOW IT WORKS ==================== */}
      <section id="how-it-works" className="scroll-mt-20 bg-slate-50 py-14 lg:py-20 border-y border-slate-100">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Reveal className="text-center max-w-xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-slate-900">
              HOW ETRA WORKS
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Four simple ways to move money globally without touching a complicated wallet address.
            </p>
          </Reveal>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                tag: 'Step 1 · Wallet',
                title: 'Connect & Claim @handle',
                desc: 'Sign in with MetaMask or JoyID Passkey and claim your universal etra @handle.',
                bg: 'from-slate-900 to-slate-800',
              },
              {
                tag: 'Step 2 · Scan QR',
                title: 'Scan Any Merchant QR',
                desc: 'Scan a friend or café QR code and settle in your local currency in under 60ms.',
                bg: 'from-amber-600 to-orange-700',
              },
              {
                tag: 'Step 3 · Nearby Tap',
                title: 'Pay People Nearby',
                desc: 'Spot nearby etra users and shops via Web Bluetooth and tap to send instantly.',
                bg: 'from-emerald-700 to-teal-900',
              },
              {
                tag: 'Step 4 · Proof',
                title: 'Verified Fiber Receipt',
                desc: 'Every transfer includes a SHA-256 HTLC payment proof backed by Nervos CKB.',
                bg: 'from-indigo-800 to-slate-900',
              },
            ].map((card, idx) => (
              <Reveal key={card.tag} delayMs={idx * 90}>
                <div
                  className={`rounded-3xl bg-gradient-to-br ${card.bg} p-6 text-white flex flex-col justify-between min-h-[200px] shadow-lg hover:-translate-y-1.5 transition-transform duration-300`}
                >
                  <span className="inline-flex w-fit rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold">
                    {card.tag}
                  </span>
                  <div>
                    <div className="text-lg font-black tracking-tight">{card.title}</div>
                    <p className="mt-1.5 text-xs text-white/80 leading-relaxed">{card.desc}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== SECTION 4: USE ETRA YOUR WAY ==================== */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20 space-y-10">
        <Reveal className="text-center">
          <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-slate-900">
            USE ETRA YOUR WAY
          </h2>
        </Reveal>

        <div className="grid gap-5 md:grid-cols-2">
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
              desc: 'Generate a live payment QR or share a 1-tap etra link on WhatsApp. Buyers pay in their currency, you receive in yours.',
              badge: 'etra-pay.vercel.app/?pay=@you',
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
          ].map((item, idx) => {
            const Icon = item.icon;
            return (
              <Reveal key={item.title} delayMs={idx * 90}>
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm hover:shadow-md hover:-translate-y-1 transition-all duration-300 flex items-start gap-4 h-full">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                      {item.badge}
                    </span>
                    <h3 className="mt-2 text-base font-extrabold text-slate-900">{item.title}</h3>
                    <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* ==================== SECTION 5: WHO IS ETRA FOR? ==================== */}
      <section id="who-its-for" className="scroll-mt-20 bg-hero-hex py-14 lg:py-20 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Reveal className="text-center">
            <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight">
              WHO IS ETRA FOR?
            </h2>
            <p className="mt-2 text-sm text-zinc-400">
              Built for real people moving money between emerging markets and the world.
            </p>
          </Reveal>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Users, title: 'Freelancers', desc: 'Get paid by global clients in seconds with zero bank delays.' },
              { icon: Store, title: 'Local Merchants', desc: 'Accept instant QR & Nearby payments with near-zero fees.' },
              { icon: Globe, title: 'Diaspora & Family', desc: 'Send money home across Africa & Southeast Asia without 7% markups.' },
              { icon: Zap, title: 'Remote Teams', desc: 'Settle international sprints and micro-payouts in <60ms.' },
            ].map((p, idx) => {
              const Icon = p.icon;
              return (
                <Reveal key={p.title} delayMs={idx * 90}>
                  <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 hover:border-amber-500/40 hover:-translate-y-1 transition-all duration-300 h-full">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-base font-extrabold text-white">{p.title}</h3>
                    <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">{p.desc}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* ==================== SECTION 6: SAFETY FIRST ==================== */}
      <section id="safety" className="scroll-mt-20 mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <Reveal className="text-center max-w-xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-slate-900">
            SAFETY FIRST
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Every etra payment is protected by Nervos CKB Layer-1 settlement and verifiable cryptography.
          </p>
        </Reveal>

        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <Reveal>
            <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6 flex items-start gap-4 h-full">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Backed by Nervos CKB Layer-1</h3>
                <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Payment channels lock funds on Nervos Proof-of-Work Layer 1. You stay in control of your own wallet — etra never touches your private keys.
                </p>
              </div>
            </div>
          </Reveal>
          <Reveal delayMs={110}>
            <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6 flex items-start gap-4 h-full">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Verified Math Proof on Every Transfer</h3>
                <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Every payment uses a SHA-256 HTLC preimage secret so money only moves when the recipient cryptographically confirms delivery.
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ==================== UPRIGHT PRODUCTION FOOTER ==================== */}
      <footer className="bg-hero-hex text-white border-t border-white/10">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 space-y-12">
          <Reveal>
            <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 sm:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
              <div>
                <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white">
                  SEND &amp; RECEIVE MONEY GLOBALLY NOW
                </h2>
                <p className="mt-1.5 text-xs sm:text-sm text-zinc-400">
                  Connect your real wallet, claim your @handle, and settle in under 60ms on Nervos Fiber.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onEnterApp()}
                  className="rounded-xl amber-pill-gradient px-6 py-3 text-xs font-extrabold text-slate-950 hover:opacity-95 transition text-center"
                >
                  Open etra App
                </button>
                <button
                  type="button"
                  onClick={onOpenWalletModal}
                  className="rounded-xl bg-[#fff8ec] px-6 py-3 text-xs font-bold text-slate-950 hover:bg-white transition text-center"
                >
                  Connect Wallet
                </button>
              </div>
            </div>
          </Reveal>

          <div className="grid grid-cols-2 gap-8 md:grid-cols-4 text-left border-t border-white/10 pt-10">
            <div className="col-span-2 md:col-span-1 space-y-3">
              <EtraLogo size="md" darkBg />
              <p className="text-xs text-zinc-400 leading-relaxed">
                Universal cross-border payment app powered by Nervos CKB Fiber Network payment channels.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-zinc-300">Product</div>
              <ul className="space-y-2 text-xs text-zinc-400">
                <li><a href="#calculator" className="hover:text-amber-400 transition">Live Rate Calculator</a></li>
                <li><a href="#how-it-works" className="hover:text-amber-400 transition">How etra Works</a></li>
                <li><a href="#who-its-for" className="hover:text-amber-400 transition">Who It&apos;s For</a></li>
                <li><a href="#safety" className="hover:text-amber-400 transition">Security &amp; Proofs</a></li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-zinc-300">Nervos Fiber</div>
              <ul className="space-y-2 text-xs text-zinc-400">
                <li><a href="https://www.fiber.world/docs" target="_blank" rel="noreferrer" className="hover:text-amber-400 transition">Fiber Docs</a></li>
                <li><a href="https://faucet.nervos.org/" target="_blank" rel="noreferrer" className="hover:text-amber-400 transition">CKB Testnet Faucet</a></li>
                <li><a href="https://pudge.explorer.nervos.org/" target="_blank" rel="noreferrer" className="hover:text-amber-400 transition">Pudge Explorer</a></li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-zinc-300">Network Status</div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 space-y-1 text-xs">
                <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  CKB Testnet Live
                </div>
                <div className="font-mono text-[11px] text-zinc-400">
                  {ckbTipBlock ? `Tip #${ckbTipBlock.toLocaleString()}` : 'Fiber Channel Rail'}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-zinc-500">
            <div>© 2026 etra · Built on Nervos Fiber Network</div>
            <div>Self-Custody · Zero Hidden FX Markups</div>
          </div>
        </div>
      </footer>
    </div>
  );
};
