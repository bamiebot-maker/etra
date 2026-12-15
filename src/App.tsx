import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Globe,
  Layers,
  Plus,
  QrCode,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingDown,
  Wallet,
  Zap,
} from 'lucide-react';
import { kugoApi } from './lib/api';
import { encodeKugoQr, formatMoney, shortHash, timeAgo, type ParsedKugoQr } from './lib/format';
import type {
  CorridorQuote,
  CurrencyCode,
  CurrencyMeta,
  FiberChannel,
  FiberNodeStatus,
  KugoInvoice,
  KugoPayment,
  KugoUser,
} from './lib/types';
import { QrCard } from './components/QrCard';
import { QrScannerModal } from './components/QrScannerModal';
import { NearbyRadar } from './components/NearbyRadar';
import { ProofDrawer } from './components/ProofDrawer';
import { OnboardingModal } from './components/OnboardingModal';

type TabId = 'overview' | 'send' | 'receive' | 'nearby' | 'channels';

const DEFAULT_SEND_BY_CURRENCY: Record<CurrencyCode, string> = {
  NGN: '50000',
  IDR: '500000',
  USD: '35',
  KES: '4500',
  GBP: '30',
  EUR: '35',
  PHP: '2000',
  CKB: '1500',
};

const DEFAULT_POS_BY_CURRENCY: Record<CurrencyCode, string> = {
  NGN: '15000',
  IDR: '120000',
  USD: '15',
  KES: '1500',
  GBP: '12',
  EUR: '15',
  PHP: '800',
  CKB: '500',
};

export default function App() {
  const [tab, setTab] = useState<TabId>('overview');
  const [activeHandle, setActiveHandle] = useState<string>('ibrahim');
  const [currenciesList, setCurrenciesList] = useState<CurrencyMeta[]>([]);
  const [me, setMe] = useState<KugoUser | null>(null);
  const [node, setNode] = useState<FiberNodeStatus | null>(null);
  const [channels, setChannels] = useState<FiberChannel[]>([]);
  const [payments, setPayments] = useState<KugoPayment[]>([]);
  const [directory, setDirectory] = useState<KugoUser[]>([]);
  const [nearbyPeers, setNearbyPeers] = useState<KugoUser[]>([]);
  const [loading, setLoading] = useState(true);

  // Send state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecipient, setSelectedRecipient] = useState<KugoUser | null>(null);
  const [sendAmount, setSendAmount] = useState<string>('50000');
  const [sendCurrency, setSendCurrency] = useState<CurrencyCode>('NGN');
  const [sendAsset, setSendAsset] = useState<'RUSD' | 'CKB'>('RUSD');
  const [sendMemo, setSendMemo] = useState('');
  const [sendMethod, setSendMethod] = useState<'handle' | 'qr' | 'nearby'>('handle');
  const [pendingInvoiceAddr, setPendingInvoiceAddr] = useState<string | undefined>(undefined);
  const [quote, setQuote] = useState<CorridorQuote | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  // Receive / POS invoice state
  const [posAmount, setPosAmount] = useState('15000');
  const [posMemo, setPosMemo] = useState('Order payment · Kugo POS');
  const [posAsset, setPosAsset] = useState<'RUSD' | 'CKB'>('RUSD');
  const [generatedInvoice, setGeneratedInvoice] = useState<KugoInvoice | null>(null);
  const [mintingInvoice, setMintingInvoice] = useState(false);

  // Channel creation state
  const [newPeerName, setNewPeerName] = useState('BRI / Jakarta Liquidity Hub');
  const [newRegion, setNewRegion] = useState('Indonesia ↔ Global');
  const [newFundingUsd, setNewFundingUsd] = useState('250');
  const [newChannelAsset, setNewChannelAsset] = useState<'RUSD' | 'CKB'>('RUSD');
  const [openingChannel, setOpeningChannel] = useState(false);

  // Modals & Drawers
  const [scannerOpen, setScannerOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [activeProof, setActiveProof] = useState<KugoPayment | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const currenciesMap = useMemo(
    () => Object.fromEntries(currenciesList.map((c) => [c.code, c])),
    [currenciesList]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  const refreshState = useCallback(
    async (handleToLoad: string) => {
      try {
        const [corrRes, meRes, dirRes, nearRes] = await Promise.all([
          kugoApi.getCorridors(),
          kugoApi.getMe(handleToLoad),
          kugoApi.getDirectory('', handleToLoad),
          kugoApi.getNearby(handleToLoad),
        ]);
        setCurrenciesList(corrRes.currencies);
        setMe(meRes.user);
        setNode(meRes.node);
        setChannels(meRes.channels);
        setPayments(meRes.payments);
        setDirectory(dirRes.users);
        setNearbyPeers(nearRes.peers);
        setSendCurrency(meRes.user.homeCurrency);
        setSendAmount(DEFAULT_SEND_BY_CURRENCY[meRes.user.homeCurrency] || '35');
        setPosAmount(DEFAULT_POS_BY_CURRENCY[meRes.user.homeCurrency] || '15');
        setSelectedRecipient((prev) => {
          if (prev && prev.handle !== meRes.user.handle) {
            return dirRes.users.find((u) => u.handle === prev.handle) || dirRes.users[0] || null;
          }
          return dirRes.users[0] || null;
        });
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    refreshState(activeHandle);
  }, [activeHandle, refreshState]);

  // Live Corridor FX Quote whenever send inputs change
  useEffect(() => {
    const num = Number(sendAmount);
    if (!selectedRecipient || !Number.isFinite(num) || num <= 0) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    kugoApi
      .getQuote(num, sendCurrency, selectedRecipient.homeCurrency, sendAsset)
      .then((res) => {
        if (!cancelled) setQuote(res.quote);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [sendAmount, sendCurrency, selectedRecipient, sendAsset]);

  const filteredDirectory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^@+/, '');
    if (!q) return directory;
    return directory.filter(
      (u) =>
        u.handle.includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.country.toLowerCase().includes(q) ||
        u.homeCurrency.toLowerCase().includes(q)
    );
  }, [directory, searchQuery]);

  const handleQrDecoded = useCallback(
    async (parsed: ParsedKugoQr) => {
      let targetHandle = parsed.handle;
      let targetAmount = parsed.amount;
      let targetCurrency = parsed.currency;
      let targetMemo = parsed.memo;

      // If a raw fibt1... Fiber invoice was scanned without a handle, look it up on the backend
      if (parsed.invoiceAddress && (!targetHandle || !targetAmount)) {
        try {
          const { invoice } = await kugoApi.getInvoice(parsed.invoiceAddress);
          targetHandle = targetHandle || invoice.recipientHandle;
          targetAmount = targetAmount || invoice.amountLocal;
          targetCurrency = targetCurrency || invoice.currency;
          targetMemo = targetMemo || invoice.memo;
        } catch {
          // keep any parsed values if invoice was external
        }
      }

      if (targetHandle) {
        const match = directory.find((u) => u.handle === targetHandle);
        if (match) {
          setSelectedRecipient(match);
        }
      }
      if (targetAmount) setSendAmount(String(targetAmount));
      if (targetCurrency) setSendCurrency(targetCurrency);
      if (targetMemo) setSendMemo(targetMemo);
      setPendingInvoiceAddr(parsed.invoiceAddress);
      setSendMethod('qr');
      setTab('send');
      showToast(`QR ready for @${targetHandle || 'Fiber Invoice'} — tap Send to pay in <60ms`);
    },
    [directory, showToast]
  );

  const handleSelectNearbyPeer = useCallback(
    (peer: KugoUser) => {
      setSelectedRecipient(peer);
      setSendMethod('nearby');
      setPendingInvoiceAddr(undefined);
      setSendMemo(`Nearby Tap to @${peer.handle}`);
      setTab('send');
      showToast(`Locked onto nearby peer @${peer.handle} (${peer.distanceMeters ?? 10}m)`);
    },
    [showToast]
  );

  const handleSendPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me || !selectedRecipient) return;
    const numeric = Number(sendAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setSendError('Enter a valid amount greater than 0.');
      return;
    }
    setSending(true);
    setSendError(null);
    try {
      const res = await kugoApi.sendPayment({
        fromHandle: me.handle,
        toHandle: selectedRecipient.handle,
        amountLocal: numeric,
        fromCurrency: sendCurrency,
        toCurrency: selectedRecipient.homeCurrency,
        asset: sendAsset,
        memo: sendMemo || `Borderless transfer · ${me.flag} → ${selectedRecipient.flag}`,
        method: sendMethod,
        invoiceAddress: pendingInvoiceAddr,
      });
      setPendingInvoiceAddr(undefined);
      setSendMemo('');
      setActiveProof(res.payment);
      await refreshState(activeHandle);
      showToast(`Settled in ${res.payment.latencyMs}ms via Fiber Network!`);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Payment failed');
    } finally {
      setSending(false);
    }
  };

  const handleMintInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me) return;
    const num = Number(posAmount);
    if (!Number.isFinite(num) || num <= 0) return;
    setMintingInvoice(true);
    try {
      const res = await kugoApi.createInvoice({
        recipientHandle: me.handle,
        amountLocal: num,
        currency: me.homeCurrency,
        asset: posAsset,
        memo: posMemo,
      });
      setGeneratedInvoice(res.invoice);
      showToast(`Minted live Fiber invoice (${res.invoice.invoiceAddress.slice(0, 14)}…)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create invoice');
    } finally {
      setMintingInvoice(false);
    }
  };

  const handleOpenChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    const funding = Number(newFundingUsd);
    if (!Number.isFinite(funding) || funding < 10) return;
    setOpeningChannel(true);
    try {
      await kugoApi.openChannel({
        peerName: newPeerName,
        corridorRegion: newRegion,
        asset: newChannelAsset,
        fundingUsd: funding,
      });
      await refreshState(activeHandle);
      showToast(`Opened $${funding} ${newChannelAsset} Fiber channel with ${newPeerName}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to open channel');
    } finally {
      setOpeningChannel(false);
    }
  };

  const handleCloseChannel = async (channelId: string) => {
    try {
      await kugoApi.closeChannel(channelId);
      await refreshState(activeHandle);
      showToast('Channel cooperatively closed to CKB L1');
    } catch {
      // ignore
    }
  };

  const handleRegisterUser = async (payload: {
    handle: string;
    displayName: string;
    homeCurrency: CurrencyCode;
    city: string;
    role: 'personal' | 'merchant';
  }) => {
    const res = await kugoApi.registerUser(payload);
    setActiveHandle(res.user.handle);
    showToast(`Welcome @${res.user.handle}! Funded with $250 Testnet RUSD.`);
  };

  const localBalance = useMemo(() => {
    if (!me) return 0;
    const rate = currenciesMap[me.homeCurrency]?.ratePerUsd ?? 1;
    return me.balanceUsd * rate;
  }, [me, currenciesMap]);

  const personalQrUri = me
    ? encodeKugoQr({ handle: me.handle, currency: me.homeCurrency })
    : 'kugo://pay/@ibrahim';

  const invoiceQrUri =
    me && generatedInvoice
      ? encodeKugoQr({
          handle: me.handle,
          amount: generatedInvoice.amountLocal,
          currency: generatedInvoice.currency,
          memo: generatedInvoice.memo,
          invoiceAddress: generatedInvoice.invoiceAddress,
        })
      : '';

  const navItems: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: Wallet },
    { id: 'send', label: 'Send Global', icon: Send },
    { id: 'receive', label: 'Receive & POS', icon: QrCode },
    { id: 'nearby', label: 'Nearby Radar', icon: Radio },
    { id: 'channels', label: 'Fiber Channels', icon: Layers },
  ];

  if (loading || !me) {
    return (
      <div className="min-h-screen bg-surface-950 bg-kugo-grid flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-fiber-500/15 border border-fiber-500/40 flex items-center justify-center shadow-glow">
            <Zap className="h-6 w-6 text-fiber-400 animate-pulse" />
          </div>
          <p className="text-sm font-medium text-zinc-400">Connecting to Nervos Fiber Network…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-950 bg-kugo-grid text-zinc-100 pb-24 lg:pb-8">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2 rounded-2xl border border-fiber-500/40 bg-surface-900/95 px-4 py-3 text-xs font-semibold text-white shadow-glow backdrop-blur-md">
          <CheckCircle2 className="h-4 w-4 text-fiber-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="mx-auto flex max-w-[1440px] min-h-screen">
        {/* Desktop Left Navigation Rail */}
        <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:justify-between border-r border-white/[0.06] bg-surface-950/80 p-5 sticky top-0 h-screen">
          <div>
            {/* Brand */}
            <div className="flex items-center gap-3 px-1">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-fiber-400 to-emerald-600 text-black font-black text-xl shadow-glow">
                K
              </div>
              <div>
                <div className="text-lg font-extrabold tracking-tight text-white leading-none">Kugo</div>
                <div className="mt-0.5 text-[11px] font-medium text-fiber-400">Fiber Zero-FX Rail</div>
              </div>
            </div>

            {/* Active Persona Switcher */}
            <button
              type="button"
              onClick={() => setOnboardingOpen(true)}
              className="mt-6 flex w-full items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-left hover:border-fiber-500/40 transition"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${me.avatarGradient} text-xs font-bold text-white`}
                >
                  {me.displayName.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">@{me.handle}</div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    {me.flag} {me.city} · {me.homeCurrency}
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-zinc-500 shrink-0" />
            </button>

            {/* Navigation */}
            <nav className="mt-6 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                      active
                        ? 'bg-fiber-500/15 text-fiber-400 border border-fiber-500/25'
                        : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100 border border-transparent'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Live Fiber Node Telemetry Card */}
          <div className="rounded-2xl border border-white/10 bg-surface-900/90 p-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-fiber-400">
                <span className="h-2 w-2 rounded-full bg-fiber-400 animate-pulse" />
                {node?.mode === 'live_fnn_rpc' ? 'Live FNN RPC' : 'Fiber Engine'}
              </span>
              <span className="font-mono text-[10px] text-zinc-400">{node?.avgLatencyMs ?? 44}ms</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs">
              <span className="text-zinc-500">Liquidity</span>
              <span className="font-bold text-white tabular-nums">
                ${(node?.totalLiquidityUsd ?? 0).toLocaleString()}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-xs">
              <span className="text-zinc-500">Active Channels</span>
              <span className="font-mono text-zinc-200">{node?.activeChannels ?? 0} READY</span>
            </div>
            <div className="mt-2 truncate rounded-lg bg-black/50 px-2 py-1 font-mono text-[10px] text-zinc-500">
              {shortHash(node?.nodePubkey || '', 12, 8)}
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex-1 min-w-0">
          {/* Top Header */}
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.06] bg-surface-950/85 px-4 py-3.5 backdrop-blur-xl sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5">
              <div className="flex lg:hidden h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-fiber-400 to-emerald-600 text-black font-black text-base">
                K
              </div>
              <div>
                <h1 className="text-sm sm:text-base font-bold text-white leading-tight">
                  {tab === 'overview' && 'Kugo Home'}
                  {tab === 'send' && 'Send Money Globally'}
                  {tab === 'receive' && 'Receive & Merchant QR'}
                  {tab === 'nearby' && 'Pay People Nearby'}
                  {tab === 'channels' && 'Fiber Payment Channels'}
                </h1>
                <p className="hidden sm:block text-xs text-zinc-400">
                  Send money across borders in under a second with near-zero fees on Nervos Fiber
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-fiber-500/35 bg-fiber-500/15 px-3 py-2 text-xs font-bold text-fiber-400 hover:bg-fiber-500/25 transition"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Scan QR</span>
              </button>
              <button
                type="button"
                onClick={() => setOnboardingOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 transition"
              >
                <span>{me.flag}</span>
                <span>@{me.handle}</span>
              </button>
            </div>
          </header>

          {/* Content Container */}
          <main className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8 space-y-6">
            {/* ==================== OVERVIEW TAB ==================== */}
            {tab === 'overview' && (
              <>
                <div className="grid gap-5 lg:grid-cols-12">
                  {/* Hero Balance & Savings Card */}
                  <div className="hero-card rounded-3xl p-5 sm:p-7 lg:col-span-7 flex flex-col justify-between">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-fiber-500/30 bg-fiber-500/10 px-3 py-1 text-[11px] font-semibold text-fiber-400">
                          <Zap className="h-3 w-3" />
                          Nervos Fiber · {node?.network === 'mainnet' ? 'Mainnet' : 'Pudge Testnet'}
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-3 py-1 text-[11px] font-semibold text-zinc-300">
                          <TrendingDown className="h-3 w-3 text-fiber-400" />
                          Saved <strong className="text-fiber-400">${me.totalSavedUsd.toFixed(2)}</strong> in FX fees
                        </span>
                      </div>

                      <div className="mt-6">
                        <div className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                          Your Balance ({me.homeCurrency})
                        </div>
                        <div className="mt-1.5 text-3xl sm:text-5xl font-extrabold tracking-tight text-white tabular-nums">
                          {formatMoney(localBalance, me.homeCurrency, currenciesMap)}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-zinc-400 tabular-nums">
                          <span className="rounded-lg bg-white/5 px-2.5 py-1 font-semibold text-zinc-200">
                            ${me.balanceUsd.toLocaleString(undefined, { minimumFractionDigits: 2 })} RUSD
                          </span>
                          <span className="rounded-lg bg-white/5 px-2.5 py-1 font-mono text-zinc-300">
                            {me.ckbBalance.toLocaleString()} CKB
                          </span>
                          <span className="text-fiber-400 font-semibold">⚡ &lt;60ms finality</span>
                        </div>
                      </div>
                    </div>

                    {/* Primary Quick Actions */}
                    <div className="mt-7 grid grid-cols-3 gap-2.5 sm:gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSendMethod('handle');
                          setTab('send');
                        }}
                        className="flex items-center justify-center gap-2 rounded-2xl bg-fiber-500 py-3 px-3 text-xs sm:text-sm font-bold text-black hover:bg-fiber-400 transition shadow-glow"
                      >
                        <ArrowUpRight className="h-4 w-4" />
                        Send
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('receive')}
                        className="flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.06] py-3 px-3 text-xs sm:text-sm font-bold text-white hover:bg-white/10 transition"
                      >
                        <ArrowDownLeft className="h-4 w-4 text-fiber-400" />
                        Receive
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('nearby')}
                        className="flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.06] py-3 px-3 text-xs sm:text-sm font-bold text-white hover:bg-white/10 transition"
                      >
                        <Radio className="h-4 w-4 text-fiber-400" />
                        Nearby
                      </button>
                    </div>
                  </div>

                  {/* Quick Borderless Corridor Widget */}
                  <div className="glass-card rounded-3xl p-5 sm:p-6 lg:col-span-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between">
                        <div>
                          <h2 className="text-sm font-bold text-white">Quick Global Send</h2>
                          <p className="text-xs text-zinc-400">Tap a contact to see live rates &amp; fee savings</p>
                        </div>
                        <Globe className="h-4 w-4 text-fiber-400" />
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2">
                        {directory.slice(0, 4).map((peer) => {
                          const isSelected = selectedRecipient?.handle === peer.handle;
                          return (
                            <button
                              key={peer.handle}
                              type="button"
                              onClick={() => {
                                setSelectedRecipient(peer);
                                setSendMethod('handle');
                              }}
                              className={`flex items-center gap-2.5 rounded-2xl border p-2.5 text-left transition ${
                                isSelected
                                  ? 'border-fiber-500/60 bg-fiber-500/10'
                                  : 'border-white/10 bg-white/[0.03] hover:border-white/20'
                              }`}
                            >
                              <div
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${peer.avatarGradient} text-[11px] font-bold text-white`}
                              >
                                {peer.displayName.slice(0, 2).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white truncate">@{peer.handle}</div>
                                <div className="text-[10px] text-zinc-400 truncate">
                                  {peer.flag} {peer.homeCurrency}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {selectedRecipient && quote && (
                        <div className="mt-4 rounded-2xl border border-white/10 bg-black/40 p-3.5 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-zinc-400">
                              {me.flag} You send ({sendCurrency})
                            </span>
                            <input
                              type="number"
                              min="1"
                              step="any"
                              value={sendAmount}
                              onChange={(e) => setSendAmount(e.target.value)}
                              className="w-28 rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 text-right font-mono text-xs font-bold text-white focus:border-fiber-500 focus:outline-none"
                            />
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-zinc-400">
                              {selectedRecipient.flag} @{selectedRecipient.handle} gets
                            </span>
                            <span className="font-mono text-sm font-extrabold text-fiber-400 tabular-nums">
                              {formatMoney(quote.receiveAmount, quote.toCurrency, currenciesMap)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between border-t border-white/10 pt-2 text-[11px]">
                            <span className="text-zinc-400">
                              Fee: <strong className="text-white">${quote.kugoFeeUsd.toFixed(4)}</strong> (vs ${quote.legacyFeeUsd.toFixed(2)})
                            </span>
                            <span className="font-bold text-fiber-400">
                              Save ${quote.savingsVsLegacyUsd.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setTab('send')}
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3 text-xs font-bold text-black hover:bg-zinc-200 transition"
                    >
                      Continue to Instant Fiber Send
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Metrics Strip */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    {
                      label: 'Avg Fiber Finality',
                      value: `${node?.avgLatencyMs ?? 44} ms`,
                      sub: 'vs. 1–3 days bank wire',
                      icon: Zap,
                    },
                    {
                      label: 'Active Corridors',
                      value: `${currenciesList.length} Rails`,
                      sub: 'NGN · IDR · USD · KES · GBP',
                      icon: Globe,
                    },
                    {
                      label: 'Channel Liquidity',
                      value: `$${(node?.totalLiquidityUsd ?? 0).toLocaleString()}`,
                      sub: `${node?.activeChannels ?? 0} channels READY`,
                      icon: Layers,
                    },
                    {
                      label: 'Settlement Security',
                      value: 'HTLC SHA-256',
                      sub: 'Nervos CKB L1 backed',
                      icon: ShieldCheck,
                    },
                  ].map((stat) => {
                    const Icon = stat.icon;
                    return (
                      <div key={stat.label} className="glass-card rounded-2xl p-4">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-medium text-zinc-400">{stat.label}</span>
                          <Icon className="h-4 w-4 text-fiber-400" />
                        </div>
                        <div className="mt-2 text-lg sm:text-xl font-extrabold text-white tabular-nums">
                          {stat.value}
                        </div>
                        <div className="mt-0.5 text-[11px] text-zinc-500">{stat.sub}</div>
                      </div>
                    );
                  })}
                </div>

                {/* Recent Borderless Activity */}
                <div className="glass-card rounded-3xl p-5 sm:p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-bold text-white">Recent Transfers</h2>
                      <p className="text-xs text-zinc-400">
                        Tap any transfer to view its verified Fiber payment proof
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => refreshState(activeHandle)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/10 transition"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Refresh
                    </button>
                  </div>

                  <div className="mt-4 divide-y divide-white/[0.06]">
                    {payments.map((tx) => {
                      const isOutgoing = tx.fromHandle === me.handle;
                      return (
                        <button
                          key={tx.id}
                          type="button"
                          onClick={() => setActiveProof(tx)}
                          className="flex w-full items-center justify-between gap-3 py-3.5 text-left hover:bg-white/[0.02] rounded-xl px-2 -mx-2 transition"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                                isOutgoing
                                  ? 'bg-white/[0.06] text-zinc-200'
                                  : 'bg-fiber-500/15 text-fiber-400'
                              }`}
                            >
                              {isOutgoing ? (
                                <ArrowUpRight className="h-5 w-5" />
                              ) : (
                                <ArrowDownLeft className="h-5 w-5" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-bold text-white truncate">
                                  {isOutgoing ? `To @${tx.toHandle}` : `From @${tx.fromHandle}`}
                                </span>
                                <span className="rounded-md bg-fiber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-fiber-400">
                                  {tx.latencyMs}ms
                                </span>
                                <span className="hidden sm:inline rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] uppercase text-zinc-400">
                                  {tx.method}
                                </span>
                              </div>
                              <div className="text-xs text-zinc-400 truncate">
                                {tx.memo} · {timeAgo(tx.createdAt)}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div
                              className={`text-sm font-extrabold tabular-nums ${
                                isOutgoing ? 'text-white' : 'text-fiber-400'
                              }`}
                            >
                              {isOutgoing ? '-' : '+'}
                              {formatMoney(
                                isOutgoing ? tx.sendAmountLocal : tx.receiveAmountLocal,
                                isOutgoing ? tx.fromCurrency : tx.toCurrency,
                                currenciesMap
                              )}
                            </div>
                            <div className="text-[11px] text-fiber-400/90">
                              Saved ${tx.savingsUsd.toFixed(2)}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {/* ==================== SEND GLOBAL TAB ==================== */}
            {tab === 'send' && (
              <div className="grid gap-6 lg:grid-cols-12">
                {/* Left: Recipient Search Directory */}
                <div className="glass-card rounded-3xl p-5 lg:col-span-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-white">1. Pick Recipient</h2>
                    <button
                      type="button"
                      onClick={() => setScannerOpen(true)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-fiber-400 hover:underline"
                    >
                      <QrCode className="h-3.5 w-3.5" /> Scan QR
                    </button>
                  </div>

                  <div className="relative mt-3">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search @handle, country, or IDR/NGN..."
                      className="w-full rounded-2xl border border-white/10 bg-black/50 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-fiber-500/60 focus:outline-none"
                    />
                  </div>

                  <div className="mt-4 space-y-2 max-h-[420px] overflow-y-auto pr-1">
                    {filteredDirectory.map((peer) => {
                      const active = selectedRecipient?.handle === peer.handle;
                      return (
                        <button
                          key={peer.handle}
                          type="button"
                          onClick={() => {
                            setSelectedRecipient(peer);
                            setSendMethod('handle');
                            setPendingInvoiceAddr(undefined);
                          }}
                          className={`flex w-full items-center justify-between rounded-2xl border p-3 text-left transition ${
                            active
                              ? 'border-fiber-500/60 bg-fiber-500/12'
                              : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${peer.avatarGradient} text-xs font-bold text-white`}
                            >
                              {peer.displayName.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-bold text-white truncate">
                                  {peer.displayName}
                                </span>
                                {peer.role === 'merchant' && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                    <Store className="h-2.5 w-2.5" /> Merchant
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-zinc-400 truncate">
                                @{peer.handle} · {peer.flag} {peer.city} ({peer.homeCurrency})
                              </div>
                            </div>
                          </div>
                          {active && <CheckCircle2 className="h-5 w-5 text-fiber-400 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right: Amount, Corridor FX Comparison & Send */}
                <form onSubmit={handleSendPayment} className="glass-card rounded-3xl p-5 sm:p-6 lg:col-span-7 space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-bold text-white">2. Enter Amount &amp; Send</h2>
                      <p className="text-xs text-zinc-400">
                        {selectedRecipient
                          ? `Sending to @${selectedRecipient.handle} (${selectedRecipient.flag} ${selectedRecipient.country})`
                          : 'Pick someone on the left'}
                      </p>
                    </div>
                    <div className="inline-flex rounded-xl border border-white/10 bg-black/40 p-1 text-xs">
                      {(['RUSD', 'CKB'] as const).map((asset) => (
                        <button
                          key={asset}
                          type="button"
                          onClick={() => setSendAsset(asset)}
                          className={`rounded-lg px-3 py-1 font-bold transition ${
                            sendAsset === asset
                              ? 'bg-fiber-500 text-black'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {asset}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Send / Receive Boxes */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-white/10 bg-black/45 p-4">
                      <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        You Send
                      </label>
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          required
                          value={sendAmount}
                          onChange={(e) => setSendAmount(e.target.value)}
                          className="w-full bg-transparent text-2xl font-extrabold text-white focus:outline-none tabular-nums"
                        />
                        <select
                          value={sendCurrency}
                          onChange={(e) => setSendCurrency(e.target.value as CurrencyCode)}
                          className="rounded-xl border border-white/10 bg-surface-900 px-2.5 py-1.5 text-xs font-bold text-white focus:outline-none"
                        >
                          {currenciesList.map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.flag} {c.code}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="mt-2 text-[11px] text-zinc-500">
                        Available: ${me.balanceUsd.toFixed(2)} RUSD
                      </div>
                    </div>

                    <div className="rounded-2xl border border-fiber-500/25 bg-fiber-500/[0.04] p-4">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-fiber-400">
                        Recipient Gets Instantly
                      </div>
                      <div className="mt-2 text-2xl font-extrabold text-fiber-400 tabular-nums">
                        {quote && selectedRecipient
                          ? formatMoney(quote.receiveAmount, selectedRecipient.homeCurrency, currenciesMap)
                          : '—'}
                      </div>
                      <div className="mt-2 text-[11px] text-zinc-400">
                        {selectedRecipient
                          ? `${selectedRecipient.flag} ${selectedRecipient.homeCurrency} · Real mid-market rate`
                          : 'Pick a recipient'}
                      </div>
                    </div>
                  </div>

                  {/* Fee Comparison Table (BRI & MDI Venture Killer Proof!) */}
                  {quote && (
                    <div className="rounded-2xl border border-white/10 bg-black/40 p-4 space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-zinc-300">Corridor Fee & Speed Comparison</span>
                        <span className="rounded-full bg-fiber-500/15 px-2.5 py-0.5 text-[11px] text-fiber-400">
                          You Save ${quote.savingsVsLegacyUsd.toFixed(2)}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div className="rounded-xl border border-fiber-500/40 bg-fiber-500/10 p-2.5">
                          <div className="font-bold text-fiber-400">Kugo Fiber</div>
                          <div className="mt-1 font-mono text-sm font-extrabold text-white">
                            ${quote.kugoFeeUsd.toFixed(4)}
                          </div>
                          <div className="text-[10px] text-fiber-300">{quote.settlementTimeLabel}</div>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
                          <div className="font-semibold text-zinc-400">Wise / Fintech</div>
                          <div className="mt-1 font-mono text-sm font-bold text-zinc-300">
                            ${quote.wiseFeeUsd.toFixed(2)}
                          </div>
                          <div className="text-[10px] text-zinc-500">2–24 hours</div>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
                          <div className="font-semibold text-zinc-400">Western Union</div>
                          <div className="mt-1 font-mono text-sm font-bold text-rose-400">
                            ${quote.legacyFeeUsd.toFixed(2)}
                          </div>
                          <div className="text-[10px] text-zinc-500">{quote.legacyTimeLabel}</div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-xs font-semibold text-zinc-400">Payment Note / Reference</label>
                    <input
                      type="text"
                      value={sendMemo}
                      onChange={(e) => setSendMemo(e.target.value)}
                      placeholder="e.g. Lagos → Jakarta design invoice"
                      className="mt-1.5 w-full rounded-2xl border border-white/10 bg-black/50 px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-fiber-500/60 focus:outline-none"
                    />
                  </div>

                  {sendError && (
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                      {sendError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={sending || !selectedRecipient}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-fiber-500 py-3.5 text-sm font-extrabold text-black hover:bg-fiber-400 transition shadow-glow disabled:opacity-50"
                  >
                    <Zap className="h-4 w-4" />
                    {sending
                      ? 'Sending via Fiber…'
                      : `Send Instantly to @${selectedRecipient?.handle || 'recipient'}`}
                  </button>
                </form>
              </div>
            )}

            {/* ==================== RECEIVE & POS TAB ==================== */}
            {tab === 'receive' && (
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <QrCard
                    value={personalQrUri}
                    title={`@${me.handle}`}
                    subtitle={`${me.displayName} · ${me.flag} ${me.homeCurrency} Universal QR`}
                    badge="Personal Kugo ID"
                  />
                </div>

                <div className="glass-card rounded-3xl p-5 sm:p-6 lg:col-span-7 space-y-5">
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                      <Store className="h-3 w-3" /> Merchant POS & Request Invoice
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-white">Create a Payment QR Request</h2>
                    <p className="text-xs text-zinc-400">
                      Enter an amount in your local currency — anyone can scan and pay you in under a second.
                    </p>
                  </div>

                  <form onSubmit={handleMintInvoice} className="space-y-3.5">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="text-xs text-zinc-400">Amount ({me.homeCurrency})</label>
                        <input
                          type="number"
                          min="1"
                          required
                          value={posAmount}
                          onChange={(e) => setPosAmount(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2.5 font-mono text-sm font-bold text-white focus:border-fiber-500/60 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-zinc-400">Settlement Asset</label>
                        <select
                          value={posAsset}
                          onChange={(e) => setPosAsset(e.target.value as 'RUSD' | 'CKB')}
                          className="mt-1 w-full rounded-xl border border-white/10 bg-surface-900 px-3.5 py-2.5 text-sm font-semibold text-white focus:outline-none"
                        >
                          <option value="RUSD">RUSD (RGB++ Stablecoin)</option>
                          <option value="CKB">CKB (Native Nervos)</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="text-xs text-zinc-400">Item / Order Description</label>
                      <input
                        type="text"
                        value={posMemo}
                        onChange={(e) => setPosMemo(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2.5 text-sm text-white focus:border-fiber-500/60 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={mintingInvoice}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-fiber-500 py-3 text-sm font-bold text-black hover:bg-fiber-400 transition"
                    >
                      <Sparkles className="h-4 w-4" />
                      {mintingInvoice ? 'Minting Fiber Invoice…' : 'Mint Scannable Fiber Invoice QR'}
                    </button>
                  </form>

                  {generatedInvoice && (
                    <div className="border-t border-white/10 pt-5">
                      <QrCard
                        value={invoiceQrUri}
                        title={formatMoney(generatedInvoice.amountLocal, generatedInvoice.currency, currenciesMap)}
                        subtitle={`Fiber Invoice · ${shortHash(generatedInvoice.invoiceAddress, 14, 10)}`}
                        badge={`PENDING · ${generatedInvoice.asset}`}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ==================== NEARBY RADAR TAB ==================== */}
            {tab === 'nearby' && (
              <NearbyRadar peers={nearbyPeers} onSelectPeer={handleSelectNearbyPeer} />
            )}

            {/* ==================== FIBER CHANNELS TAB ==================== */}
            {tab === 'channels' && (
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-7">
                  <div className="glass-card rounded-3xl p-5">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-base font-bold text-white">Active Payment Channels</h2>
                        <p className="text-xs text-zinc-400">
                          Fast payment lines that move your money in under a second with near-zero fees
                        </p>
                      </div>
                      <Activity className="h-5 w-5 text-fiber-400" />
                    </div>

                    <div className="mt-4 space-y-3">
                      {channels.map((ch) => {
                        const localPct =
                          ch.capacityUsd > 0 ? Math.min(100, Math.round((ch.localBalanceUsd / ch.capacityUsd) * 100)) : 0;
                        return (
                          <div
                            key={ch.channelId}
                            className="rounded-2xl border border-white/10 bg-black/40 p-4 space-y-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-bold text-white">{ch.peerName}</span>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                      ch.state === 'CHANNEL_READY'
                                        ? 'bg-fiber-500/15 text-fiber-400'
                                        : 'bg-zinc-700/50 text-zinc-400'
                                    }`}
                                  >
                                    {ch.state}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-xs text-zinc-400">
                                  {ch.corridorRegion} · Asset: <strong className="text-zinc-200">{ch.asset}</strong>
                                </div>
                              </div>
                              {ch.state === 'CHANNEL_READY' && channels.filter((c) => c.state === 'CHANNEL_READY').length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleCloseChannel(ch.channelId)}
                                  className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] font-semibold text-zinc-400 hover:border-rose-500/40 hover:text-rose-300 transition"
                                >
                                  Close
                                </button>
                              )}
                            </div>

                            <div>
                              <div className="flex justify-between text-[11px] tabular-nums mb-1.5">
                                <span className="text-fiber-400 font-semibold">
                                  Outbound: ${ch.localBalanceUsd.toFixed(2)}
                                </span>
                                <span className="text-sky-400 font-semibold">
                                  Inbound: ${ch.remoteBalanceUsd.toFixed(2)}
                                </span>
                              </div>
                              <div className="h-2 w-full overflow-hidden rounded-full bg-sky-500/30">
                                <div
                                  className="h-full rounded-full bg-fiber-400 transition-all duration-500"
                                  style={{ width: `${localPct}%` }}
                                />
                              </div>
                            </div>

                            <div className="font-mono text-[10px] text-zinc-500 truncate">
                              ID: {ch.channelId}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Open New Channel Card */}
                <form onSubmit={handleOpenChannel} className="glass-card rounded-3xl p-5 sm:p-6 lg:col-span-5 h-fit space-y-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-fiber-500/15 text-fiber-400">
                      <Plus className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-white">Open Fiber Channel</h2>
                      <p className="text-xs text-zinc-400">Calls Fiber JSON-RPC `open_channel`</p>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs text-zinc-400">LSP / Peer Node Name</label>
                    <input
                      required
                      value={newPeerName}
                      onChange={(e) => setNewPeerName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2.5 text-sm text-white focus:border-fiber-500/60 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-zinc-400">Corridor Region</label>
                    <input
                      required
                      value={newRegion}
                      onChange={(e) => setNewRegion(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2.5 text-sm text-white focus:border-fiber-500/60 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-zinc-400">Funding (USD)</label>
                      <input
                        type="number"
                        min="10"
                        max="50000"
                        required
                        value={newFundingUsd}
                        onChange={(e) => setNewFundingUsd(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2.5 font-mono text-sm font-bold text-white focus:border-fiber-500/60 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-zinc-400">Channel Asset</label>
                      <select
                        value={newChannelAsset}
                        onChange={(e) => setNewChannelAsset(e.target.value as 'RUSD' | 'CKB')}
                        className="mt-1 w-full rounded-xl border border-white/10 bg-surface-900 px-3.5 py-2.5 text-sm font-semibold text-white focus:outline-none"
                      >
                        <option value="RUSD">RUSD</option>
                        <option value="CKB">CKB</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={openingChannel}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-fiber-500 py-3 text-sm font-bold text-black hover:bg-fiber-400 transition"
                  >
                    <Zap className="h-4 w-4" />
                    {openingChannel ? 'Opening Channel on CKB…' : 'Open Channel Now'}
                  </button>
                </form>
              </div>
            )}
          </main>
        </div>
      </div>

      {/* Sleek Mobile Floating Bottom Navigation Dock */}
      <nav className="fixed bottom-0 inset-x-0 z-40 lg:hidden border-t border-white/10 bg-surface-950/92 px-3 pb-3 pt-2 backdrop-blur-xl">
        <div className="mx-auto grid max-w-md grid-cols-5 items-center">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className={`flex flex-col items-center gap-1 py-1 text-[10px] font-semibold ${
              tab === 'overview' ? 'text-fiber-400' : 'text-zinc-500'
            }`}
          >
            <Wallet className="h-5 w-5" />
            Home
          </button>
          <button
            type="button"
            onClick={() => setTab('send')}
            className={`flex flex-col items-center gap-1 py-1 text-[10px] font-semibold ${
              tab === 'send' ? 'text-fiber-400' : 'text-zinc-500'
            }`}
          >
            <Send className="h-5 w-5" />
            Send
          </button>
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="-mt-6 flex flex-col items-center"
          >
            <div className="flex h-13 w-13 items-center justify-center rounded-2xl bg-fiber-500 p-3 text-black shadow-glow ring-4 ring-surface-950">
              <QrCode className="h-6 w-6" />
            </div>
            <span className="mt-1 text-[10px] font-bold text-fiber-400">Scan</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('nearby')}
            className={`flex flex-col items-center gap-1 py-1 text-[10px] font-semibold ${
              tab === 'nearby' ? 'text-fiber-400' : 'text-zinc-500'
            }`}
          >
            <Radio className="h-5 w-5" />
            Nearby
          </button>
          <button
            type="button"
            onClick={() => setTab('channels')}
            className={`flex flex-col items-center gap-1 py-1 text-[10px] font-semibold ${
              tab === 'channels' ? 'text-fiber-400' : 'text-zinc-500'
            }`}
          >
            <Layers className="h-5 w-5" />
            Fiber
          </button>
        </div>
      </nav>

      {/* Modals */}
      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDecoded={handleQrDecoded}
      />
      <ProofDrawer
        payment={activeProof}
        currencies={currenciesMap}
        onClose={() => setActiveProof(null)}
      />
      <OnboardingModal
        open={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
        currencies={currenciesList}
        quickAccounts={[me, ...directory]}
        activeHandle={activeHandle}
        onSwitchAccount={(h) => setActiveHandle(h)}
        onRegister={handleRegisterUser}
      />
    </div>
  );
}
