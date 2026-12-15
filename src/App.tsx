import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Home,
  Layers,
  ListOrdered,
  Plus,
  QrCode,
  Radio,
  RefreshCw,
  Search,
  Send,
  Share2,
  Sparkles,
  Store,
  User,
  Wallet,
  Zap,
} from 'lucide-react';
import { kugoApi } from './lib/api';
import { encodeKugoQr, formatMoney, shortHash, timeAgo, type ParsedKugoQr } from './lib/format';
import { loadSavedWallet, saveWallet, type ConnectedWallet } from './lib/wallet';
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
import { LandingPage } from './components/LandingPage';
import { QrCard } from './components/QrCard';
import { QrScannerModal } from './components/QrScannerModal';
import { NearbyRadar } from './components/NearbyRadar';
import { ProofDrawer } from './components/ProofDrawer';
import { OnboardingModal } from './components/OnboardingModal';
import { WalletConnectModal } from './components/WalletConnectModal';

type TabId = 'overview' | 'transactions' | 'send' | 'receive' | 'nearby' | 'channels' | 'profile';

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
  const [view, setView] = useState<'landing' | 'app'>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('pay') || params.get('app') === '1' ? 'app' : 'landing';
  });
  const [tab, setTab] = useState<TabId>('overview');
  const [activeHandle, setActiveHandle] = useState<string>('ibrahim');
  const [currenciesList, setCurrenciesList] = useState<CurrencyMeta[]>([]);
  const [fxSource, setFxSource] = useState<'live_market_api' | 'cached_fallback'>('cached_fallback');
  const [me, setMe] = useState<KugoUser | null>(null);
  const [node, setNode] = useState<FiberNodeStatus | null>(null);
  const [channels, setChannels] = useState<FiberChannel[]>([]);
  const [payments, setPayments] = useState<KugoPayment[]>([]);
  const [directory, setDirectory] = useState<KugoUser[]>([]);
  const [nearbyPeers, setNearbyPeers] = useState<KugoUser[]>([]);
  const [loading, setLoading] = useState(true);

  // Real Wallet Connect state
  const [wallet, setWallet] = useState<ConnectedWallet | null>(() => loadSavedWallet());
  const [walletModalOpen, setWalletModalOpen] = useState(false);

  // Send state
  const [searchQuery, setSearchQuery] = useState('');
  const [txFilter, setTxFilter] = useState<'all' | 'sent' | 'received'>('all');
  const [txSearch, setTxSearch] = useState('');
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
  const [simulatingPosPay, setSimulatingPosPay] = useState(false);

  // Channel creation state
  const [newPeerName, setNewPeerName] = useState('Jakarta Fiber Liquidity Hub');
  const [newRegion, setNewRegion] = useState('Indonesia ↔ Global');
  const [newFundingUsd, setNewFundingUsd] = useState('250');
  const [newChannelAsset, setNewChannelAsset] = useState<'RUSD' | 'CKB'>('RUSD');
  const [openingChannel, setOpeningChannel] = useState(false);

  // Modals & UI feedback
  const [scannerOpen, setScannerOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [activeProof, setActiveProof] = useState<KugoPayment | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const currenciesMap = useMemo(
    () => Object.fromEntries(currenciesList.map((c) => [c.code, c])),
    [currenciesList]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  const refreshState = useCallback(async (handleToLoad: string) => {
    try {
      const [corrRes, meRes, dirRes, nearRes] = await Promise.all([
        kugoApi.getCorridors(),
        kugoApi.getMe(handleToLoad),
        kugoApi.getDirectory('', handleToLoad),
        kugoApi.getNearby(handleToLoad),
      ]);
      setCurrenciesList(corrRes.currencies);
      if (corrRes.fxSource) setFxSource(corrRes.fxSource);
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
  }, []);

  useEffect(() => {
    refreshState(activeHandle);
  }, [activeHandle, refreshState]);

  // Handle incoming Shareable Pay Links (?pay=@budi&amount=50000&currency=NGN&memo=...)
  useEffect(() => {
    if (!directory.length) return;
    const params = new URLSearchParams(window.location.search);
    const payTarget = params.get('pay')?.replace(/^@+/, '').toLowerCase();
    if (!payTarget) return;
    const match = directory.find((u) => u.handle === payTarget);
    if (match) {
      setSelectedRecipient(match);
      const amt = params.get('amount');
      const curr = params.get('currency')?.toUpperCase() as CurrencyCode | undefined;
      const memo = params.get('memo');
      if (amt && Number(amt) > 0) setSendAmount(amt);
      if (curr && currenciesMap[curr]) setSendCurrency(curr);
      if (memo) setSendMemo(memo);
      setSendMethod('handle');
      setView('app');
      setTab('send');
      showToast(`Pay link opened for @${match.handle}`);
      window.history.replaceState({}, '', '/?app=1');
    }
  }, [directory, currenciesMap, showToast]);

  // Live FX Quote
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

  const handleWalletConnected = useCallback(
    async (connected: ConnectedWallet) => {
      setWallet(connected);
      try {
        await kugoApi.bindWallet(activeHandle, connected.address, connected.provider);
        await refreshState(activeHandle);
      } catch {
        // local wallet remains connected even if backend bind fails
      }
      showToast(`Connected ${connected.provider} (${shortHash(connected.address, 6, 4)})`);
    },
    [activeHandle, refreshState, showToast]
  );

  const handleWalletDisconnect = useCallback(() => {
    saveWallet(null);
    setWallet(null);
    showToast('Wallet disconnected');
  }, [showToast]);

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

  const filteredPayments = useMemo(() => {
    if (!me) return [];
    const q = txSearch.trim().toLowerCase();
    return payments.filter((tx) => {
      const isOut = tx.fromHandle === me.handle;
      if (txFilter === 'sent' && !isOut) return false;
      if (txFilter === 'received' && isOut) return false;
      if (!q) return true;
      return (
        tx.fromHandle.includes(q) ||
        tx.toHandle.includes(q) ||
        tx.memo.toLowerCase().includes(q) ||
        tx.fromCurrency.toLowerCase().includes(q) ||
        tx.toCurrency.toLowerCase().includes(q)
      );
    });
  }, [payments, me, txFilter, txSearch]);

  const handleQrDecoded = useCallback(
    async (parsed: ParsedKugoQr) => {
      let targetHandle = parsed.handle;
      let targetAmount = parsed.amount;
      let targetCurrency = parsed.currency;
      let targetMemo = parsed.memo;

      if (parsed.invoiceAddress && (!targetHandle || !targetAmount)) {
        try {
          const { invoice } = await kugoApi.getInvoice(parsed.invoiceAddress);
          targetHandle = targetHandle || invoice.recipientHandle;
          targetAmount = targetAmount || invoice.amountLocal;
          targetCurrency = targetCurrency || invoice.currency;
          targetMemo = targetMemo || invoice.memo;
        } catch {
          // ignore
        }
      }

      if (targetHandle) {
        const match = directory.find((u) => u.handle === targetHandle);
        if (match) setSelectedRecipient(match);
      }
      if (targetAmount) setSendAmount(String(targetAmount));
      if (targetCurrency) setSendCurrency(targetCurrency);
      if (targetMemo) setSendMemo(targetMemo);
      setPendingInvoiceAddr(parsed.invoiceAddress);
      setSendMethod('qr');
      setView('app');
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
      showToast(`Selected nearby user @${peer.handle} (${peer.distanceMeters ?? 10}m)`);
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
        memo: sendMemo || `Instant transfer · ${me.flag} → ${selectedRecipient.flag}`,
        method: sendMethod,
        invoiceAddress: pendingInvoiceAddr,
      });
      setPendingInvoiceAddr(undefined);
      setSendMemo('');
      setActiveProof(res.payment);
      await refreshState(activeHandle);
      showToast(`Sent & verified in ${res.payment.latencyMs}ms on Fiber!`);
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
      showToast('Live Fiber QR Invoice created!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create invoice');
    } finally {
      setMintingInvoice(false);
    }
  };

  // Real live test: a buyer pays the merchant's pending POS invoice right now!
  const handleSimulateIncomingPosPay = async () => {
    if (!me || !generatedInvoice || generatedInvoice.status === 'PAID') return;
    const testBuyer = directory.find((u) => u.handle !== me.handle && u.balanceUsd >= generatedInvoice.usdAmount);
    if (!testBuyer) return;
    setSimulatingPosPay(true);
    try {
      const res = await kugoApi.sendPayment({
        fromHandle: testBuyer.handle,
        toHandle: me.handle,
        amountLocal: generatedInvoice.amountLocal,
        fromCurrency: generatedInvoice.currency,
        toCurrency: me.homeCurrency,
        asset: generatedInvoice.asset,
        memo: generatedInvoice.memo,
        method: 'qr',
        invoiceAddress: generatedInvoice.invoiceAddress,
      });
      setGeneratedInvoice({ ...generatedInvoice, status: 'PAID' });
      setActiveProof(res.payment);
      await refreshState(activeHandle);
      showToast(`Received payment from @${testBuyer.handle} in ${res.payment.latencyMs}ms!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not complete test payment');
    } finally {
      setSimulatingPosPay(false);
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
      showToast(`Opened $${funding} ${newChannelAsset} Fiber channel`);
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
      showToast('Channel closed cleanly');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not close channel');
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
    showToast(`Welcome @${res.user.handle}! Funded with $250 test RUSD.`);
  };

  const shareablePayLink = me
    ? `${window.location.origin}/?pay=@${me.handle}&currency=${me.homeCurrency}`
    : '';

  const copyPayLink = async () => {
    if (!shareablePayLink) return;
    try {
      await navigator.clipboard.writeText(shareablePayLink);
      setCopiedLink(true);
      showToast('Personal Pay Link copied!');
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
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

  if (loading || !me) {
    return (
      <div className="min-h-screen bg-app-canvas flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-12 w-12 rounded-2xl amber-pill-gradient flex items-center justify-center shadow-lg">
            <Zap className="h-6 w-6 text-slate-950 animate-pulse" />
          </div>
          <p className="text-sm font-semibold text-slate-500">Connecting to Nervos Fiber Network…</p>
        </div>
      </div>
    );
  }

  // ==================== LANDING PAGE VIEW (Images 1 & 2) ====================
  if (view === 'landing') {
    return (
      <>
        <LandingPage
          currencies={currenciesList}
          currenciesMap={currenciesMap}
          wallet={wallet}
          onOpenWalletModal={() => setWalletModalOpen(true)}
          onEnterApp={(prefill) => {
            if (prefill?.amount) setSendAmount(prefill.amount);
            if (prefill?.fromCurrency) setSendCurrency(prefill.fromCurrency);
            if (prefill?.asset) setSendAsset(prefill.asset);
            if (prefill?.toCurrency) {
              const target = directory.find((u) => u.homeCurrency === prefill.toCurrency);
              if (target) setSelectedRecipient(target);
            }
            setView('app');
            setTab(prefill?.amount ? 'send' : 'overview');
          }}
        />
        <WalletConnectModal
          open={walletModalOpen}
          onClose={() => setWalletModalOpen(false)}
          activeHandle={activeHandle}
          wallet={wallet}
          onConnected={handleWalletConnected}
          onDisconnect={handleWalletDisconnect}
        />
      </>
    );
  }

  const navItems: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: Home },
    { id: 'transactions', label: 'Transactions', icon: ListOrdered },
    { id: 'send', label: 'Send Money', icon: Send },
    { id: 'receive', label: 'Receive & POS', icon: QrCode },
    { id: 'nearby', label: 'Nearby Radar', icon: Radio },
    { id: 'channels', label: 'Fiber Channels', icon: Layers },
    { id: 'profile', label: 'My Profile', icon: User },
  ];

  // ==================== DASHBOARD APP VIEW (Modeled on Image 3) ====================
  return (
    <div className="min-h-screen bg-app-canvas text-slate-900 pb-24 lg:pb-8">
      {toast && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2 rounded-2xl border border-amber-200 bg-slate-900 px-4 py-3 text-xs font-bold text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4 text-amber-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="mx-auto flex max-w-[1440px] min-h-screen">
        {/* Crisp White Left Sidebar (Exact Image 3 Style) */}
        <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:justify-between border-r border-slate-200/80 bg-white py-5 pr-4 pl-0 sticky top-0 h-screen">
          <div>
            {/* Logo -> click returns to Landing Page */}
            <button
              type="button"
              onClick={() => setView('landing')}
              className="flex items-center gap-2.5 px-6 text-left group"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl amber-pill-gradient text-slate-950 font-black text-lg shadow-sm group-hover:scale-105 transition">
                K
              </div>
              <div>
                <div className="text-lg font-black tracking-tight text-slate-900 leading-none">kugo</div>
                <div className="mt-0.5 text-[10px] font-bold text-amber-600">Nervos Fiber Rail</div>
              </div>
            </button>

            {/* Navigation with Image 3's signature rounded-right Amber active pill */}
            <nav className="mt-7 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex w-full items-center gap-3 rounded-r-2xl py-3 pl-6 pr-4 text-sm font-bold transition ${
                      active
                        ? 'amber-pill-gradient text-white shadow-md shadow-amber-500/25'
                        : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Fiber Node Status Footer */}
          <div className="ml-5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                {node?.mode === 'live_fnn_rpc' ? 'Live FNN Node' : 'Fiber Engine'}
              </span>
              <span className="font-mono text-[10px] font-bold text-slate-500">{node?.avgLatencyMs ?? 44}ms</span>
            </div>
            <div className="mt-2 flex justify-between text-xs">
              <span className="text-slate-500">Liquidity</span>
              <span className="font-extrabold text-slate-900 tabular-nums">
                ${(node?.totalLiquidityUsd ?? 0).toLocaleString()}
              </span>
            </div>
            <div className="mt-1 flex justify-between text-xs">
              <span className="text-slate-500">Channels</span>
              <span className="font-mono font-bold text-slate-700">{node?.activeChannels ?? 0} READY</span>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0">
          {/* Top Bar (Exact Image 3 Style: Connect Wallet dark pill + User pill + Amber CTA) */}
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/70 bg-white/85 px-4 py-3.5 backdrop-blur-md sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setView('landing')}
                className="flex lg:hidden h-8 w-8 items-center justify-center rounded-xl amber-pill-gradient text-slate-950 font-black text-base"
              >
                K
              </button>
              <span className="text-sm font-extrabold text-slate-900 lg:hidden">kugo</span>
              <span className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {fxSource === 'live_market_api' ? 'Live Market FX Active' : 'Nervos Fiber Testnet'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
              >
                <QrCode className="h-3.5 w-3.5 text-amber-600" />
                <span className="hidden sm:inline">Scan QR</span>
              </button>

              <button
                type="button"
                onClick={() => setWalletModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 transition"
              >
                <Wallet className="h-3.5 w-3.5 text-amber-400" />
                <span>{wallet ? shortHash(wallet.address, 6, 4) : 'Connect Wallet'}</span>
              </button>

              <button
                type="button"
                onClick={() => setOnboardingOpen(true)}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 transition"
              >
                <span>{me.flag}</span>
                <span>@{me.handle}</span>
              </button>
            </div>
          </header>

          <main className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8 space-y-6">
            {/* ==================== OVERVIEW (Image 3 Screen 1) ==================== */}
            {tab === 'overview' && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="text-2xl font-black tracking-tight text-slate-900">
                      Hello, {me.displayName.split(' ')[0]} 👋
                    </h1>
                    <p className="text-xs text-slate-500">
                      Send &amp; receive globally in under 60ms with zero bank markups
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('send')}
                    className="inline-flex items-center gap-2 rounded-xl amber-pill-gradient px-5 py-2.5 text-xs font-extrabold text-slate-950 shadow-md shadow-amber-500/20 hover:opacity-95 transition"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send Money
                  </button>
                </div>

                {/* Golden Highlight Banner (Image 3 Signature Banner!) */}
                <div className="rounded-3xl amber-pill-gradient p-5 sm:p-6 text-slate-950 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-lg shadow-amber-500/20">
                  <div className="space-y-1 max-w-xl">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-black/10 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider">
                      <Zap className="h-3 w-3" /> Zero-FX Fiber Corridor
                    </div>
                    <h2 className="text-lg sm:text-xl font-black leading-snug">
                      Share your @{me.handle} link and get paid in under a second — save up to 98% vs. Western Union!
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={copyPayLink}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-xs font-extrabold text-white hover:bg-slate-800 transition shrink-0"
                  >
                    {copiedLink ? <Check className="h-4 w-4 text-amber-400" /> : <Share2 className="h-4 w-4 text-amber-400" />}
                    {copiedLink ? 'Pay Link Copied!' : 'Copy My Pay Link'}
                  </button>
                </div>

                {/* 4-Column White KPI Summary Card (Exact Image 3 Layout) */}
                <div className="app-card rounded-3xl p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div className="text-sm font-extrabold text-slate-900">Account Summary</div>
                    <div className="inline-flex items-center gap-1 rounded-full bg-slate-100 p-1 text-[11px] font-bold">
                      <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-white">All</span>
                      <span className="px-2.5 py-0.5 text-slate-500">1M</span>
                      <span className="px-2.5 py-0.5 text-slate-500">3M</span>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
                    <div className="rounded-2xl bg-slate-50/80 p-4 border border-slate-100">
                      <div className="text-[11px] font-semibold text-slate-500">Balance ({me.homeCurrency})</div>
                      <div className="mt-1 text-xl sm:text-2xl font-black text-slate-900 tabular-nums">
                        {formatMoney(localBalance, me.homeCurrency, currenciesMap)}
                      </div>
                      <div className="mt-1 text-[11px] font-semibold text-slate-500">
                        ${me.balanceUsd.toFixed(2)} RUSD · {me.ckbBalance.toLocaleString()} CKB
                      </div>
                    </div>

                    <div className="rounded-2xl bg-emerald-50/60 p-4 border border-emerald-100">
                      <div className="text-[11px] font-semibold text-emerald-700">Saved in FX Fees</div>
                      <div className="mt-1 text-xl sm:text-2xl font-black text-emerald-700 tabular-nums">
                        ${me.totalSavedUsd.toFixed(2)}
                      </div>
                      <div className="mt-1 text-[11px] font-medium text-emerald-600">
                        vs. bank wires &amp; Western Union
                      </div>
                    </div>

                    <div className="rounded-2xl bg-amber-50/60 p-4 border border-amber-100">
                      <div className="text-[11px] font-semibold text-amber-700">Avg Settlement</div>
                      <div className="mt-1 text-xl sm:text-2xl font-black text-slate-900 tabular-nums">
                        {node?.avgLatencyMs ?? 44} ms
                      </div>
                      <div className="mt-1 text-[11px] font-medium text-amber-700">
                        Nervos Fiber off-chain
                      </div>
                    </div>

                    <div className="rounded-2xl bg-slate-50/80 p-4 border border-slate-100">
                      <div className="text-[11px] font-semibold text-slate-500">Active Channels</div>
                      <div className="mt-1 text-xl sm:text-2xl font-black text-slate-900 tabular-nums">
                        {node?.activeChannels ?? 0} READY
                      </div>
                      <div className="mt-1 text-[11px] font-medium text-slate-500">
                        ${(node?.totalLiquidityUsd ?? 0).toLocaleString()} liquidity
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2-Column Mid Row: Live Exchange Rates + Share Pay Link (Image 3 Screen 1) */}
                <div className="grid gap-5 lg:grid-cols-12">
                  <div className="app-card rounded-3xl p-5 sm:p-6 lg:col-span-7">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-extrabold text-slate-900">Live Kugo Exchange Rates</h3>
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                        {fxSource === 'live_market_api' ? 'Live Market API' : 'Mid-Market'}
                      </span>
                    </div>
                    <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                      {[
                        { from: '🇺🇸 1 USD', to: `🇳🇬 ₦${(currenciesMap.NGN?.ratePerUsd ?? 1580).toLocaleString()}` },
                        { from: '🇺🇸 1 USD', to: `🇮🇩 Rp ${(currenciesMap.IDR?.ratePerUsd ?? 15950).toLocaleString()}` },
                        { from: '🇺🇸 1 USD', to: `🇰🇪 KSh ${(currenciesMap.KES?.ratePerUsd ?? 129).toLocaleString()}` },
                        { from: '🇺🇸 1 USD', to: `⚡ ${(currenciesMap.CKB?.ratePerUsd ?? 82.5).toLocaleString()} CKB` },
                      ].map((pair) => (
                        <div
                          key={pair.to}
                          className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5"
                        >
                          <span className="text-xs font-bold text-slate-700">{pair.from}</span>
                          <ArrowLeftRight className="h-3.5 w-3.5 text-amber-500" />
                          <span className="text-xs font-black text-slate-900 tabular-nums">{pair.to}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="app-card rounded-3xl p-5 sm:p-6 lg:col-span-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-extrabold text-slate-900">Your Personal Pay Link</h3>
                        <QrCode className="h-4 w-4 text-amber-500" />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Drop this link on WhatsApp, X, or invoices — anyone can pay you in 1 tap.
                      </p>
                      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-[11px] text-slate-700 truncate">
                        {shareablePayLink}
                      </div>
                    </div>
                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        onClick={copyPayLink}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl amber-pill-gradient py-2.5 text-xs font-extrabold text-slate-950 hover:opacity-95 transition"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy Link
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('receive')}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                      >
                        Show QR
                      </button>
                    </div>
                  </div>
                </div>

                {/* Recent Transactions Table (Image 3 Bottom Card) */}
                <div className="app-card rounded-3xl p-5 sm:p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">Recent Transfers</h3>
                      <p className="text-xs text-slate-500">Click any row to view its verified Fiber payment proof</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('transactions')}
                      className="text-xs font-bold text-amber-600 hover:underline"
                    >
                      View all →
                    </button>
                  </div>

                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          <th className="pb-2.5">Transfer</th>
                          <th className="pb-2.5">Corridor</th>
                          <th className="pb-2.5">Speed</th>
                          <th className="pb-2.5">Status</th>
                          <th className="pb-2.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {payments.slice(0, 5).map((tx) => {
                          const isOut = tx.fromHandle === me.handle;
                          return (
                            <tr
                              key={tx.id}
                              onClick={() => setActiveProof(tx)}
                              className="cursor-pointer hover:bg-slate-50/80 transition"
                            >
                              <td className="py-3.5 pr-3">
                                <div className="flex items-center gap-2.5">
                                  <div
                                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                                      isOut ? 'bg-slate-100 text-slate-700' : 'bg-emerald-100 text-emerald-700'
                                    }`}
                                  >
                                    {isOut ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownLeft className="h-4 w-4" />}
                                  </div>
                                  <div>
                                    <div className="font-bold text-slate-900">
                                      {isOut ? `To @${tx.toHandle}` : `From @${tx.fromHandle}`}
                                    </div>
                                    <div className="text-[11px] text-slate-400">{timeAgo(tx.createdAt)}</div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 pr-3 font-semibold text-slate-700">
                                {tx.fromCurrency} → {tx.toCurrency}
                              </td>
                              <td className="py-3.5 pr-3 font-mono font-bold text-slate-600">{tx.latencyMs}ms</td>
                              <td className="py-3.5 pr-3">
                                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                                  Settled
                                </span>
                              </td>
                              <td className="py-3.5 text-right">
                                <div className={`font-black tabular-nums ${isOut ? 'text-slate-900' : 'text-emerald-600'}`}>
                                  {isOut ? '-' : '+'}
                                  {formatMoney(
                                    isOut ? tx.sendAmountLocal : tx.receiveAmountLocal,
                                    isOut ? tx.fromCurrency : tx.toCurrency,
                                    currenciesMap
                                  )}
                                </div>
                                <div className="text-[10px] font-semibold text-emerald-600">
                                  Saved ${tx.savingsUsd.toFixed(2)}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* ==================== TRANSACTIONS (Image 3 Screen 2) ==================== */}
            {tab === 'transactions' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="text-2xl font-black text-slate-900">Transactions</h1>
                  <button
                    type="button"
                    onClick={() => refreshState(activeHandle)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Refresh
                  </button>
                </div>

                <div className="app-card rounded-3xl p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
                    <div className="relative flex-1 max-w-sm">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        value={txSearch}
                        onChange={(e) => setTxSearch(e.target.value)}
                        placeholder="Search @handle, memo, or currency…"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
                      {(['all', 'sent', 'received'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setTxFilter(f)}
                          className={`rounded-lg px-3 py-1 capitalize transition ${
                            txFilter === f ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {filteredPayments.map((tx) => {
                      const isOut = tx.fromHandle === me.handle;
                      return (
                        <button
                          key={tx.id}
                          type="button"
                          onClick={() => setActiveProof(tx)}
                          className="flex w-full items-center justify-between gap-3 py-3.5 text-left hover:bg-slate-50 rounded-xl px-2 -mx-2 transition"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-slate-900">
                                {isOut ? `To @${tx.toHandle}` : `From @${tx.fromHandle}`}
                              </span>
                              <span className="rounded-md bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
                                {tx.latencyMs}ms
                              </span>
                              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-500">
                                {tx.method}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 truncate">
                              {tx.memo} · {tx.fromCurrency} → {tx.toCurrency} · {timeAgo(tx.createdAt)}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className={`text-sm font-black tabular-nums ${isOut ? 'text-slate-900' : 'text-emerald-600'}`}>
                              {isOut ? '-' : '+'}
                              {formatMoney(
                                isOut ? tx.sendAmountLocal : tx.receiveAmountLocal,
                                isOut ? tx.fromCurrency : tx.toCurrency,
                                currenciesMap
                              )}
                            </div>
                            <div className="text-[11px] font-semibold text-emerald-600">
                              Saved ${tx.savingsUsd.toFixed(2)}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                    {filteredPayments.length === 0 && (
                      <div className="py-10 text-center text-xs text-slate-400">
                        No transfers match that filter yet.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ==================== SEND MONEY TAB ==================== */}
            {tab === 'send' && (
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="app-card rounded-3xl p-5 lg:col-span-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-extrabold text-slate-900">1. Pick Recipient</h2>
                    <button
                      type="button"
                      onClick={() => setScannerOpen(true)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 hover:underline"
                    >
                      <QrCode className="h-3.5 w-3.5" /> Scan QR
                    </button>
                  </div>

                  <div className="relative mt-3">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search @handle, country, or IDR/NGN..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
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
                              ? 'border-amber-400 bg-amber-50/70'
                              : 'border-slate-200/80 bg-white hover:border-slate-300'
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
                                <span className="text-sm font-bold text-slate-900 truncate">{peer.displayName}</span>
                                {peer.role === 'merchant' && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                                    <Store className="h-2.5 w-2.5" /> Shop
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500 truncate">
                                @{peer.handle} · {peer.flag} {peer.city} ({peer.homeCurrency})
                              </div>
                            </div>
                          </div>
                          {active && <CheckCircle2 className="h-5 w-5 text-amber-500 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <form onSubmit={handleSendPayment} className="app-card rounded-3xl p-5 sm:p-6 lg:col-span-7 space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-extrabold text-slate-900">2. Enter Amount &amp; Send</h2>
                      <p className="text-xs text-slate-500">
                        {selectedRecipient
                          ? `Sending to @${selectedRecipient.handle} (${selectedRecipient.flag} ${selectedRecipient.country})`
                          : 'Pick someone on the left'}
                      </p>
                    </div>
                    <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs">
                      {(['RUSD', 'CKB'] as const).map((asset) => (
                        <button
                          key={asset}
                          type="button"
                          onClick={() => setSendAsset(asset)}
                          className={`rounded-lg px-3 py-1 font-bold transition ${
                            sendAsset === asset
                              ? 'amber-pill-gradient text-slate-950'
                              : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          {asset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">You Send</label>
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          required
                          value={sendAmount}
                          onChange={(e) => setSendAmount(e.target.value)}
                          className="w-full bg-transparent text-2xl font-black text-slate-900 focus:outline-none tabular-nums"
                        />
                        <select
                          value={sendCurrency}
                          onChange={(e) => setSendCurrency(e.target.value as CurrencyCode)}
                          className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none"
                        >
                          {currenciesList.map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.flag} {c.code}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="mt-2 text-[11px] text-slate-500">
                        Available: {sendAsset === 'CKB' ? `${me.ckbBalance.toLocaleString()} CKB` : `$${me.balanceUsd.toFixed(2)} RUSD`}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                        Recipient Gets Instantly
                      </div>
                      <div className="mt-2 text-2xl font-black text-slate-900 tabular-nums">
                        {quote && selectedRecipient
                          ? formatMoney(quote.receiveAmount, selectedRecipient.homeCurrency, currenciesMap)
                          : '—'}
                      </div>
                      <div className="mt-2 text-[11px] text-slate-600">
                        {selectedRecipient
                          ? `${selectedRecipient.flag} ${selectedRecipient.homeCurrency} · Real mid-market rate`
                          : 'Pick a recipient'}
                      </div>
                    </div>
                  </div>

                  {quote && (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-700">Fee &amp; Speed Comparison</span>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] text-emerald-700">
                          You Save ${quote.savingsVsLegacyUsd.toFixed(2)}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div className="rounded-xl border border-amber-300 bg-white p-2.5">
                          <div className="font-extrabold text-amber-600">Kugo Fiber</div>
                          <div className="mt-1 font-mono text-sm font-black text-slate-900">
                            ${quote.kugoFeeUsd.toFixed(4)}
                          </div>
                          <div className="text-[10px] font-semibold text-emerald-600">{quote.settlementTimeLabel}</div>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                          <div className="font-semibold text-slate-500">Wise</div>
                          <div className="mt-1 font-mono text-sm font-bold text-slate-700">
                            ${quote.wiseFeeUsd.toFixed(2)}
                          </div>
                          <div className="text-[10px] text-slate-400">2–24 hours</div>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                          <div className="font-semibold text-slate-500">Western Union</div>
                          <div className="mt-1 font-mono text-sm font-bold text-rose-600">
                            ${quote.legacyFeeUsd.toFixed(2)}
                          </div>
                          <div className="text-[10px] text-slate-400">{quote.legacyTimeLabel}</div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-xs font-bold text-slate-600">Note (Optional)</label>
                    <input
                      type="text"
                      value={sendMemo}
                      onChange={(e) => setSendMemo(e.target.value)}
                      placeholder="e.g. Lagos → Jakarta design payment"
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  {sendError && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                      {sendError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={sending || !selectedRecipient}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl amber-pill-gradient py-3.5 text-sm font-extrabold text-slate-950 hover:opacity-95 transition shadow-md shadow-amber-500/20 disabled:opacity-50"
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
                <div className="lg:col-span-5 space-y-4">
                  <QrCard
                    value={personalQrUri}
                    title={`@${me.handle}`}
                    subtitle={`${me.displayName} · ${me.flag} ${me.homeCurrency} Personal QR`}
                    badge="Personal Kugo ID"
                  />
                </div>

                <div className="app-card rounded-3xl p-5 sm:p-6 lg:col-span-7 space-y-5">
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
                      <Store className="h-3 w-3" /> Merchant POS &amp; Payment Request
                    </div>
                    <h2 className="mt-2 text-lg font-extrabold text-slate-900">Create a Payment QR Request</h2>
                    <p className="text-xs text-slate-500">
                      Enter an amount in your local currency — anyone can scan and pay you in under a second.
                    </p>
                  </div>

                  <form onSubmit={handleMintInvoice} className="space-y-3.5">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="text-xs font-semibold text-slate-600">Amount ({me.homeCurrency})</label>
                        <input
                          type="number"
                          min="1"
                          required
                          value={posAmount}
                          onChange={(e) => setPosAmount(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm font-bold text-slate-900 focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-slate-600">Settlement Asset</label>
                        <select
                          value={posAsset}
                          onChange={(e) => setPosAsset(e.target.value as 'RUSD' | 'CKB')}
                          className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:outline-none"
                        >
                          <option value="RUSD">RUSD (Stablecoin)</option>
                          <option value="CKB">CKB (Nervos Native)</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-600">Order / Item Description</label>
                      <input
                        type="text"
                        value={posMemo}
                        onChange={(e) => setPosMemo(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={mintingInvoice}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl amber-pill-gradient py-3 text-sm font-extrabold text-slate-950 hover:opacity-95 transition"
                    >
                      <Sparkles className="h-4 w-4" />
                      {mintingInvoice ? 'Creating Fiber QR…' : 'Generate Payment QR'}
                    </button>
                  </form>

                  {generatedInvoice && (
                    <div className="border-t border-slate-200 pt-5 space-y-3">
                      <QrCard
                        value={invoiceQrUri}
                        title={formatMoney(generatedInvoice.amountLocal, generatedInvoice.currency, currenciesMap)}
                        subtitle={`Fiber Invoice · ${shortHash(generatedInvoice.invoiceAddress, 14, 10)}`}
                        badge={`${generatedInvoice.status} · ${generatedInvoice.asset}`}
                        badgeTone={generatedInvoice.status === 'PAID' ? 'emerald' : 'amber'}
                      />
                      {generatedInvoice.status === 'PENDING' && (
                        <button
                          type="button"
                          disabled={simulatingPosPay}
                          onClick={handleSimulateIncomingPosPay}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-xs font-bold text-white hover:bg-slate-800 transition"
                        >
                          <Zap className="h-4 w-4 text-amber-400" />
                          {simulatingPosPay ? 'Settling incoming payment…' : 'Test Incoming Customer Payment (Live Demo)'}
                        </button>
                      )}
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
                  <div className="app-card rounded-3xl p-5 sm:p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-base font-extrabold text-slate-900">Active Payment Channels</h2>
                        <p className="text-xs text-slate-500">
                          Fast payment lines that move your money in under a second
                        </p>
                      </div>
                      <Activity className="h-5 w-5 text-amber-500" />
                    </div>

                    <div className="mt-4 space-y-3">
                      {channels.map((ch) => {
                        const localPct =
                          ch.capacityUsd > 0 ? Math.min(100, Math.round((ch.localBalanceUsd / ch.capacityUsd) * 100)) : 0;
                        return (
                          <div
                            key={ch.channelId}
                            className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-bold text-slate-900">{ch.peerName}</span>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                      ch.state === 'CHANNEL_READY'
                                        ? 'bg-emerald-100 text-emerald-700'
                                        : 'bg-slate-200 text-slate-500'
                                    }`}
                                  >
                                    {ch.state}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-xs text-slate-500">
                                  {ch.corridorRegion} · Asset: <strong className="text-slate-800">{ch.asset}</strong>
                                </div>
                              </div>
                              {ch.state === 'CHANNEL_READY' && channels.filter((c) => c.state === 'CHANNEL_READY').length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleCloseChannel(ch.channelId)}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:border-rose-300 hover:text-rose-600 transition"
                                >
                                  Close
                                </button>
                              )}
                            </div>

                            <div>
                              <div className="flex justify-between text-[11px] tabular-nums mb-1.5">
                                <span className="text-amber-700 font-bold">
                                  Outbound: ${ch.localBalanceUsd.toFixed(2)}
                                </span>
                                <span className="text-sky-700 font-bold">
                                  Inbound: ${ch.remoteBalanceUsd.toFixed(2)}
                                </span>
                              </div>
                              <div className="h-2 w-full overflow-hidden rounded-full bg-sky-200">
                                <div
                                  className="h-full rounded-full amber-pill-gradient transition-all duration-500"
                                  style={{ width: `${localPct}%` }}
                                />
                              </div>
                            </div>

                            <div className="font-mono text-[10px] text-slate-400 truncate">
                              ID: {ch.channelId}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <form onSubmit={handleOpenChannel} className="app-card rounded-3xl p-5 sm:p-6 lg:col-span-5 h-fit space-y-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600">
                      <Plus className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-extrabold text-slate-900">Open Fiber Channel</h2>
                      <p className="text-xs text-slate-500">Calls Fiber JSON-RPC `open_channel`</p>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-600">Liquidity Hub / Peer Name</label>
                    <input
                      required
                      value={newPeerName}
                      onChange={(e) => setNewPeerName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-600">Region</label>
                    <input
                      required
                      value={newRegion}
                      onChange={(e) => setNewRegion(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-slate-600">Funding (USD)</label>
                      <input
                        type="number"
                        min="10"
                        max="50000"
                        required
                        value={newFundingUsd}
                        onChange={(e) => setNewFundingUsd(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm font-bold text-slate-900 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-600">Asset</label>
                      <select
                        value={newChannelAsset}
                        onChange={(e) => setNewChannelAsset(e.target.value as 'RUSD' | 'CKB')}
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:outline-none"
                      >
                        <option value="RUSD">RUSD</option>
                        <option value="CKB">CKB</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={openingChannel}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl amber-pill-gradient py-3 text-sm font-extrabold text-slate-950 hover:opacity-95 transition"
                  >
                    <Zap className="h-4 w-4" />
                    {openingChannel ? 'Opening Channel…' : 'Open Channel Now'}
                  </button>
                </form>
              </div>
            )}

            {/* ==================== MY PROFILE (Image 3 Screen 7) ==================== */}
            {tab === 'profile' && (
              <div className="app-card rounded-3xl p-6 max-w-2xl space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div
                      className={`flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br ${me.avatarGradient} text-xl font-black text-white shadow-md`}
                    >
                      {me.displayName.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h2 className="text-xl font-black text-slate-900">{me.displayName}</h2>
                      <p className="text-xs font-semibold text-slate-500">
                        @{me.handle} · {me.flag} {me.city} ({me.homeCurrency})
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOnboardingOpen(true)}
                    className="rounded-xl amber-pill-gradient px-4 py-2 text-xs font-extrabold text-slate-950"
                  >
                    Switch / New @handle
                  </button>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 border-t border-slate-100 pt-5">
                  <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200/80">
                    <div className="text-[11px] font-bold uppercase text-slate-400">Fiber Node Public Key</div>
                    <div className="mt-1 font-mono text-xs text-slate-700 break-all">{me.pubkey}</div>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200/80">
                    <div className="text-[11px] font-bold uppercase text-slate-400">Connected Real Wallet</div>
                    {wallet ? (
                      <div className="mt-1">
                        <div className="text-xs font-bold text-emerald-700">{wallet.provider}</div>
                        <div className="font-mono text-xs text-slate-700 truncate">{wallet.address}</div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setWalletModalOpen(true)}
                        className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <Wallet className="h-3.5 w-3.5 text-amber-400" /> Connect Wallet Now
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                  <div className="text-xs text-slate-700">
                    Want to show the public landing page &amp; rate calculator?
                  </div>
                  <button
                    type="button"
                    onClick={() => setView('landing')}
                    className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-700 hover:underline"
                  >
                    View Landing Page <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      {/* Sleek Mobile White Bottom Dock with Elevated Amber Scan Button */}
      <nav className="fixed bottom-0 inset-x-0 z-40 lg:hidden border-t border-slate-200 bg-white/95 px-3 pb-3 pt-2 backdrop-blur-xl shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.12)]">
        <div className="mx-auto grid max-w-md grid-cols-5 items-center">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className={`flex flex-col items-center gap-1 py-1 text-[10px] font-bold ${
              tab === 'overview' ? 'text-amber-600' : 'text-slate-400'
            }`}
          >
            <Home className="h-5 w-5" />
            Home
          </button>
          <button
            type="button"
            onClick={() => setTab('send')}
            className={`flex flex-col items-center gap-1 py-1 text-[10px] font-bold ${
              tab === 'send' ? 'text-amber-600' : 'text-slate-400'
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
            <div className="flex h-13 w-13 items-center justify-center rounded-2xl amber-pill-gradient p-3 text-slate-950 shadow-lg shadow-amber-500/35 ring-4 ring-white">
              <QrCode className="h-6 w-6" />
            </div>
            <span className="mt-1 text-[10px] font-extrabold text-amber-600">Scan</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('nearby')}
            className={`flex flex-col items-center gap-1 py-1 text-[10px] font-bold ${
              tab === 'nearby' ? 'text-amber-600' : 'text-slate-400'
            }`}
          >
            <Radio className="h-5 w-5" />
            Nearby
          </button>
          <button
            type="button"
            onClick={() => setTab('channels')}
            className={`flex flex-col items-center gap-1 py-1 text-[10px] font-bold ${
              tab === 'channels' ? 'text-amber-600' : 'text-slate-400'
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
      <WalletConnectModal
        open={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        activeHandle={activeHandle}
        wallet={wallet}
        onConnected={handleWalletConnected}
        onDisconnect={handleWalletDisconnect}
      />
    </div>
  );
}
