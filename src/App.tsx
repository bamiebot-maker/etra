import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Home,
  Layers,
  ListOrdered,
  LogOut,
  Plus,
  QrCode,
  Radio,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  User,
  Wallet,
  Zap,
} from 'lucide-react';
import { kugoApi } from './lib/api';
import { encodeKugoQr, formatMoney, shortHash, timeAgo, type ParsedKugoQr } from './lib/format';
import {
  getSessionToken,
  setSessionToken,
  subscribeWalletAccountChange,
  type ConnectedWallet,
} from './lib/wallet';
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
import { WalletConnectModal } from './components/WalletConnectModal';
import { EtraLogo } from './components/EtraLogo';

type TabId = 'overview' | 'transactions' | 'send' | 'receive' | 'nearby' | 'channels' | 'profile';

const TAB_TO_PATH: Record<TabId, string> = {
  overview: '/app',
  transactions: '/app/transactions',
  send: '/app/send',
  receive: '/app/receive',
  nearby: '/app/nearby',
  channels: '/app/channels',
  profile: '/app/profile',
};

function parseRouteFromLocation(): { view: 'landing' | 'app'; tab: TabId } {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);

  if (params.get('pay')) return { view: 'app', tab: 'send' };
  if (params.get('app') === '1') return { view: 'app', tab: 'overview' };

  if (pathname === '/' || pathname === '') return { view: 'landing', tab: 'overview' };
  if (pathname === '/app' || pathname === '/app/overview') return { view: 'app', tab: 'overview' };
  if (pathname === '/app/transactions') return { view: 'app', tab: 'transactions' };
  if (pathname === '/app/send') return { view: 'app', tab: 'send' };
  if (pathname === '/app/receive') return { view: 'app', tab: 'receive' };
  if (pathname === '/app/nearby') return { view: 'app', tab: 'nearby' };
  if (pathname === '/app/channels') return { view: 'app', tab: 'channels' };
  if (pathname === '/app/profile') return { view: 'app', tab: 'profile' };

  return pathname.startsWith('/app') ? { view: 'app', tab: 'overview' } : { view: 'landing', tab: 'overview' };
}

const DEFAULT_SEND_BY_CURRENCY: Record<CurrencyCode, string> = {
  NGN: '25000',
  IDR: '250000',
  USD: '20',
  KES: '2500',
  GBP: '15',
  EUR: '20',
  PHP: '1000',
  CKB: '500',
};

const DEFAULT_POS_BY_CURRENCY: Record<CurrencyCode, string> = {
  NGN: '10000',
  IDR: '100000',
  USD: '10',
  KES: '1000',
  GBP: '10',
  EUR: '10',
  PHP: '500',
  CKB: '300',
};

export default function App() {
  const initialRoute = parseRouteFromLocation();
  const [view, setViewState] = useState<'landing' | 'app'>(initialRoute.view);
  const [tab, setTabState] = useState<TabId>(initialRoute.tab);

  const navigate = useCallback(
    (nextView: 'landing' | 'app', nextTab: TabId = 'overview', query?: Record<string, string | undefined>) => {
      setViewState(nextView);
      setTabState(nextTab);
      const basePath = nextView === 'landing' ? '/' : TAB_TO_PATH[nextTab];
      const qs = new URLSearchParams();
      if (query) {
        for (const [k, v] of Object.entries(query)) {
          if (v) qs.set(k, v);
        }
      }
      const nextUrl = qs.toString() ? `${basePath}?${qs.toString()}` : basePath;
      if (window.location.pathname + window.location.search + window.location.hash !== nextUrl) {
        window.history.pushState({ view: nextView, tab: nextTab }, '', nextUrl);
      }
      if (nextView === 'landing') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    []
  );

  const setView = useCallback(
    (nextView: 'landing' | 'app') => {
      navigate(nextView, nextView === 'landing' ? 'overview' : tab);
    },
    [navigate, tab]
  );

  const setTab = useCallback(
    (nextTab: TabId, query?: Record<string, string | undefined>) => {
      navigate('app', nextTab, query);
    },
    [navigate]
  );

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseRouteFromLocation();
      setViewState(parsed.view);
      setTabState(parsed.tab);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Public network & directory state (no fake personal data!)
  const [currenciesList, setCurrenciesList] = useState<CurrencyMeta[]>([]);
  const [fxSource, setFxSource] = useState<'live_market_api' | 'cached_fallback'>('cached_fallback');
  const [ckbTipBlock, setCkbTipBlock] = useState<number | null>(null);
  const [directory, setDirectory] = useState<KugoUser[]>([]);
  const [nearbyPeers, setNearbyPeers] = useState<KugoUser[]>([]);

  // Authenticated real wallet user state (strictly verified via signed Bearer token!)
  const [wallet, setWallet] = useState<ConnectedWallet | null>(null);
  const [me, setMe] = useState<KugoUser | null>(null);
  const [node, setNode] = useState<FiberNodeStatus | null>(null);
  const [channels, setChannels] = useState<FiberChannel[]>([]);
  const [payments, setPayments] = useState<KugoPayment[]>([]);
  const [walletModalOpen, setWalletModalOpen] = useState(false);

  // Send state
  const [searchQuery, setSearchQuery] = useState('');
  const [manualHandleInput, setManualHandleInput] = useState('');
  const [txFilter, setTxFilter] = useState<'all' | 'sent' | 'received'>('all');
  const [txSearch, setTxSearch] = useState('');
  const [selectedRecipient, setSelectedRecipient] = useState<KugoUser | null>(null);
  const [sendAmount, setSendAmount] = useState<string>('25000');
  const [sendCurrency, setSendCurrency] = useState<CurrencyCode>('NGN');
  const [sendAsset, setSendAsset] = useState<'RUSD' | 'CKB'>('RUSD');
  const [sendMemo, setSendMemo] = useState('');
  const [sendMethod, setSendMethod] = useState<'handle' | 'qr' | 'nearby'>('handle');
  const [pendingInvoiceAddr, setPendingInvoiceAddr] = useState<string | undefined>(undefined);
  const [quote, setQuote] = useState<CorridorQuote | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  // Receive / POS invoice state
  const [posAmount, setPosAmount] = useState('10000');
  const [posMemo, setPosMemo] = useState('Order payment · etra POS');
  const [posAsset, setPosAsset] = useState<'RUSD' | 'CKB'>('RUSD');
  const [generatedInvoice, setGeneratedInvoice] = useState<KugoInvoice | null>(null);
  const [mintingInvoice, setMintingInvoice] = useState(false);

  // Channel creation & funding state
  const [newPeerName, setNewPeerName] = useState('Jakarta Fiber Liquidity Hub');
  const [newRegion, setNewRegion] = useState('Indonesia ↔ Global');
  const [newFundingUsd, setNewFundingUsd] = useState('250');
  const [newChannelAsset, setNewChannelAsset] = useState<'RUSD' | 'CKB'>('RUSD');
  const [openingChannel, setOpeningChannel] = useState(false);
  const [syncingChain, setSyncingChain] = useState(false);
  const [claimingFaucet, setClaimingFaucet] = useState(false);

  // Profile editing & photo upload state
  const [profileName, setProfileName] = useState('');
  const [profileCity, setProfileCity] = useState('');
  const [profileCurrency, setProfileCurrency] = useState<CurrencyCode>('NGN');
  const [profileNearby, setProfileNearby] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Modals & UI feedback
  const [scannerOpen, setScannerOpen] = useState(false);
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

  // Load public FX corridors, CKB tip block, and recipient directory
  const loadPublicData = useCallback(async (excludeHandle = '') => {
    try {
      const [corrRes, dirRes, nearRes, healthRes] = await Promise.all([
        kugoApi.getCorridors(),
        kugoApi.getDirectory('', excludeHandle),
        kugoApi.getNearby(excludeHandle),
        fetch('/api/health').then((r) => r.json()).catch(() => ({})),
      ]);
      setCurrenciesList(corrRes.currencies);
      if (corrRes.fxSource) setFxSource(corrRes.fxSource);
      if (typeof healthRes?.ckbTipBlock === 'number') setCkbTipBlock(healthRes.ckbTipBlock);
      setDirectory(dirRes.users);
      setNearbyPeers(nearRes.peers);
      setSelectedRecipient((prev) => {
        if (prev && prev.handle !== excludeHandle) {
          return dirRes.users.find((u) => u.handle === prev.handle) || dirRes.users[0] || null;
        }
        return dirRes.users[0] || null;
      });
    } catch (err) {
      console.error(err);
    }
  }, []);

  // Load authenticated user's real account state via verified Bearer token
  const refreshUserAccount = useCallback(async () => {
    try {
      const meRes = await kugoApi.getMe();
      setMe(meRes.user);
      setNode(meRes.node);
      setChannels(meRes.channels);
      setPayments(meRes.payments);
      if (meRes.user.connectedWallet) {
        setWallet({
          address: meRes.user.connectedWallet.address,
          provider: meRes.user.connectedWallet.provider,
          chainLabel: meRes.user.connectedWallet.chainLabel || 'Verified Wallet',
        });
      }
      if (typeof meRes.node?.ckbTipBlock === 'number') {
        setCkbTipBlock(meRes.node.ckbTipBlock);
      }
      setSendCurrency(meRes.user.homeCurrency);
      setSendAmount(DEFAULT_SEND_BY_CURRENCY[meRes.user.homeCurrency] || '20');
      setPosAmount(DEFAULT_POS_BY_CURRENCY[meRes.user.homeCurrency] || '10');
      setProfileName(meRes.user.displayName);
      setProfileCity(meRes.user.city);
      setProfileCurrency(meRes.user.homeCurrency);
      setProfileNearby(Boolean(meRes.user.nearbyActive));
      await loadPublicData(meRes.user.handle);
    } catch {
      // Invalid / expired / tampered Bearer token -> clear session immediately!
      setSessionToken(null);
      setWallet(null);
      setMe(null);
    }
  }, [loadPublicData]);

  // Initial load: ONLY restore session if server verifies our signed Bearer token!
  useEffect(() => {
    loadPublicData();
    if (getSessionToken()) {
      refreshUserAccount();
    }
  }, [loadPublicData, refreshUserAccount]);

  // Listen to MetaMask accountsChanged -> immediately clear stale session
  useEffect(() => {
    return subscribeWalletAccountChange(() => {
      if (getSessionToken()) {
        kugoApi.logout().catch(() => {});
        setSessionToken(null);
        setWallet(null);
        setMe(null);
        setPayments([]);
        showToast('Wallet account changed — please sign in with your new wallet.');
      }
    });
  }, [showToast]);

  // Shareable Pay Link handling (/app/send?to=@budi&amount=... OR /?pay=@budi&amount=...)
  useEffect(() => {
    if (!directory.length) return;
    const params = new URLSearchParams(window.location.search);
    const payTarget = (params.get('pay') || params.get('to'))?.replace(/^@+/, '').toLowerCase();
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
      setViewState('app');
      setTabState('send');
      const cleanQs = new URLSearchParams({ to: `@${match.handle}` });
      if (amt && Number(amt) > 0) cleanQs.set('amount', amt);
      if (curr && currenciesMap[curr]) cleanQs.set('currency', curr);
      window.history.replaceState({ view: 'app', tab: 'send' }, '', `/app/send?${cleanQs.toString()}`);
    }
  }, [directory, currenciesMap]);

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

  const handleAuthenticated = useCallback(
    async (connected: ConnectedWallet, user: KugoUser) => {
      setWallet(connected);
      await refreshUserAccount();
      setView('app');
      showToast(`Signed in as @${user.handle} (${shortHash(connected.address, 6, 4)})`);
    },
    [refreshUserAccount, showToast]
  );

  const handleWalletDisconnect = useCallback(() => {
    kugoApi.logout().catch(() => {});
    setSessionToken(null);
    setWallet(null);
    setMe(null);
    setPayments([]);
    setGeneratedInvoice(null);
    showToast('Signed out & session revoked');
  }, [showToast]);

  const handleSyncOnChain = async () => {
    if (!me) return;
    setSyncingChain(true);
    try {
      const res = await kugoApi.syncOnChainBalance();
      setMe(res.user);
      showToast(
        res.onChain.verifiedOnChain
          ? `On-chain balance synced: ${res.onChain.ckbBalance.toLocaleString()} CKB`
          : 'Sign in with a JoyID CKB Passkey to sync live on-chain CKB balance.'
      );
    } catch {
      showToast('Could not reach Nervos Testnet Explorer right now.');
    } finally {
      setSyncingChain(false);
    }
  };

  const handleClaimTestnetFunds = async () => {
    if (!me) return;
    setClaimingFaucet(true);
    try {
      const res = await kugoApi.requestTestnetFaucet(100);
      setMe(res.user);
      showToast(`Deposited +$${res.creditedUsd} Testnet RUSD & +${res.creditedCkb} CKB`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Testnet funding failed');
    } finally {
      setClaimingFaucet(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me) return;
    setSavingProfile(true);
    try {
      const res = await kugoApi.updateProfile({
        displayName: profileName,
        city: profileCity,
        homeCurrency: profileCurrency,
        nearbyActive: profileNearby,
      });
      setMe(res.user);
      await loadPublicData(res.user.handle);
      showToast('Profile saved cleanly!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !me) return;
    setUploadingPhoto(true);
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = async () => {
      try {
        const canvas = document.createElement('canvas');
        const maxSide = 256;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(64, Math.round(img.width * scale));
        const h = Math.max(64, Math.round(img.height * scale));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.drawImage(img, 0, 0, w, h);
        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.82);
        const res = await kugoApi.updateProfile({ avatarUrl: compressedDataUrl });
        setMe(res.user);
        showToast('Profile picture updated!');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to upload photo');
      } finally {
        URL.revokeObjectURL(objectUrl);
        setUploadingPhoto(false);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setUploadingPhoto(false);
      showToast('Please select a valid PNG or JPG image.');
    };
    img.src = objectUrl;
  };

  const handleRemoveAvatar = async () => {
    if (!me) return;
    setUploadingPhoto(true);
    try {
      const res = await kugoApi.updateProfile({ avatarUrl: '' });
      setMe(res.user);
      showToast('Profile picture removed');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove photo');
    } finally {
      setUploadingPhoto(false);
    }
  };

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
      navigate('app', 'send', targetHandle ? { to: `@${targetHandle}` } : undefined);
      showToast(`QR loaded for @${targetHandle || 'Fiber Invoice'}`);
    },
    [directory, navigate, showToast]
  );

  const handleSelectNearbyPeer = useCallback(
    (peer: KugoUser) => {
      setSelectedRecipient(peer);
      setSendMethod('nearby');
      setPendingInvoiceAddr(undefined);
      setSendMemo(`Nearby Tap to @${peer.handle}`);
      setTab('send', { to: `@${peer.handle}`, via: 'nearby' });
      showToast(`Selected nearby user @${peer.handle}`);
    },
    [setTab, showToast]
  );

  const handleSendPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me) return;
    const recipientHandle =
      selectedRecipient?.handle || manualHandleInput.trim().replace(/^@+/, '').toLowerCase();
    if (!recipientHandle) {
      setSendError('Select or enter a recipient @handle.');
      return;
    }
    const targetCurrency = selectedRecipient?.homeCurrency || sendCurrency;
    const targetFlag = selectedRecipient?.flag || '🌐';
    const numeric = Number(sendAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setSendError('Enter a valid amount greater than 0.');
      return;
    }
    setSending(true);
    setSendError(null);
    try {
      const res = await kugoApi.sendPayment({
        toHandle: recipientHandle,
        amountLocal: numeric,
        fromCurrency: sendCurrency,
        toCurrency: targetCurrency,
        asset: sendAsset,
        memo: sendMemo || `Instant transfer · ${me.flag} → ${targetFlag}`,
        method: sendMethod,
        invoiceAddress: pendingInvoiceAddr,
      });
      setPendingInvoiceAddr(undefined);
      setSendMemo('');
      setActiveProof(res.payment);
      window.history.pushState({ view: 'app', tab }, '', `${TAB_TO_PATH[tab]}?tx=${encodeURIComponent(res.payment.id)}`);
      await refreshUserAccount();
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
        amountLocal: num,
        currency: me.homeCurrency,
        asset: posAsset,
        memo: posMemo,
      });
      setGeneratedInvoice(res.invoice);
      window.history.replaceState(
        { view: 'app', tab: 'receive' },
        '',
        `/app/receive?invoice=${encodeURIComponent(res.invoice.id)}`
      );
      showToast('Live Fiber QR Invoice created!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create invoice');
    } finally {
      setMintingInvoice(false);
    }
  };

  const handleOpenChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me) return;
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
      await refreshUserAccount();
      showToast(`Opened $${funding} ${newChannelAsset} Fiber channel`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to open channel');
    } finally {
      setOpeningChannel(false);
    }
  };

  const handleCloseChannel = async (channelId: string) => {
    if (!me) return;
    try {
      await kugoApi.closeChannel(channelId);
      await refreshUserAccount();
      showToast('Channel closed cleanly');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not close channel');
    }
  };

  const shareablePayLink = me
    ? `${window.location.origin}/app/send?to=@${me.handle}&currency=${me.homeCurrency}`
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

  const personalQrUri = me ? encodeKugoQr({ handle: me.handle, currency: me.homeCurrency }) : '';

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

  // ==================== LANDING PAGE ====================
  if (view === 'landing') {
    return (
      <>
        <LandingPage
          currencies={currenciesList}
          currenciesMap={currenciesMap}
          wallet={wallet}
          activeHandle={me?.handle ?? null}
          ckbTipBlock={ckbTipBlock}
          onOpenWalletModal={() => setWalletModalOpen(true)}
          onEnterApp={(prefill) => {
            if (prefill?.amount) setSendAmount(prefill.amount);
            if (prefill?.fromCurrency) setSendCurrency(prefill.fromCurrency);
            if (prefill?.asset) setSendAsset(prefill.asset);
            if (prefill?.toCurrency) {
              const target = directory.find((u) => u.homeCurrency === prefill.toCurrency);
              if (target) setSelectedRecipient(target);
            }
            navigate(
              'app',
              prefill?.amount ? 'send' : 'overview',
              prefill?.amount
                ? {
                    amount: prefill.amount,
                    currency: prefill.fromCurrency,
                  }
                : undefined
            );
          }}
        />
        <WalletConnectModal
          open={walletModalOpen}
          onClose={() => setWalletModalOpen(false)}
          currencies={currenciesList}
          wallet={wallet}
          onAuthenticated={handleAuthenticated}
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

  // ==================== LOCKED APP SHELL (Fixed Sidebar + Fixed Header, Zero Movement!) ====================
  return (
    <div className="h-screen w-full overflow-hidden flex bg-app-canvas text-slate-900">
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 z-50 flex items-center gap-2 rounded-2xl border border-amber-200 bg-slate-900 px-4 py-3 text-xs font-bold text-white shadow-xl max-w-[90vw]">
          <CheckCircle2 className="h-4 w-4 text-amber-400 shrink-0" />
          <span className="truncate">{toast}</span>
        </div>
      )}

      {/* Fixed Left Sidebar (Never Moves on Scroll!) */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 h-screen flex-col justify-between border-r border-slate-200/80 bg-white py-5 pr-4 pl-0 overflow-y-auto">
        <div>
          <button
            type="button"
            onClick={() => setView('landing')}
            className="flex items-center px-6 text-left hover:opacity-90 transition"
          >
            <EtraLogo size="md" showTagline />
          </button>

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

        {/* Live Nervos Network Card */}
        <div className="ml-5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              {node?.mode === 'live_fnn_rpc' ? 'Live FNN Node' : 'CKB Testnet'}
            </span>
            <span className="font-mono text-[10px] font-bold text-slate-500">{node?.avgLatencyMs ?? 44}ms</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-slate-500">CKB Block</span>
            <span className="font-mono font-bold text-slate-800">
              {ckbTipBlock ? `#${ckbTipBlock.toLocaleString()}` : 'Live RPC'}
            </span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-slate-500">Channels</span>
            <span className="font-mono font-bold text-slate-700">{channels.filter((c) => c.state === 'CHANNEL_READY').length} READY</span>
          </div>
        </div>
      </aside>

      {/* Right Column: Fixed Header + Independently Scrollable Main */}
      <div className="flex-1 min-w-0 flex flex-col h-screen overflow-hidden">
        {/* Fixed Top Header (Never Moves on Scroll!) */}
        <header className="shrink-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setView('landing')}
              className="flex lg:hidden items-center"
            >
              <EtraLogo size="sm" />
            </button>
            <span className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {fxSource === 'live_market_api' ? 'Live Market FX Active' : 'Nervos Fiber Testnet'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {me && (
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                aria-label="Scan QR"
              >
                <QrCode className="h-4 w-4 text-amber-600" />
                <span>Scan QR</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setWalletModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold text-white hover:bg-slate-800 transition"
            >
              <Wallet className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span className="max-w-[78px] sm:max-w-none truncate">
                {wallet ? shortHash(wallet.address, 5, 4) : 'Connect'}
              </span>
            </button>

            {me && (
              <button
                type="button"
                onClick={() => setTab('profile')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold text-slate-800 hover:bg-slate-100 transition"
                aria-label="My Profile"
              >
                {me.avatarUrl ? (
                  <img
                    src={me.avatarUrl}
                    alt={me.displayName}
                    className="h-5 w-5 rounded-full object-cover border border-slate-200"
                  />
                ) : (
                  <span>{me.flag}</span>
                )}
                <span className="max-w-[66px] sm:max-w-none truncate">@{me.handle}</span>
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Content Viewport */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:py-7 lg:pb-10">
          <div className="mx-auto max-w-6xl space-y-6">
            {/* ==================== REAL WALLET GATE (Zero Fake Data When Disconnected!) ==================== */}
            {!me ? (
              <div className="mx-auto max-w-lg py-6 sm:py-12">
                <div className="app-card rounded-3xl p-6 sm:p-8 text-center space-y-5">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl amber-pill-gradient text-slate-950 shadow-lg shadow-amber-500/25">
                    <Wallet className="h-7 w-7" />
                  </div>
                  <div>
                    <h1 className="text-2xl font-black text-slate-900">Connect Your Wallet to Start</h1>
                    <p className="mt-2 text-xs sm:text-sm text-slate-500 leading-relaxed">
                      etra is a non-custodial payment platform on Nervos Fiber. Sign in with MetaMask or JoyID Passkey to create your <strong className="text-slate-800">@handle</strong> and view your real balance.
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-semibold text-slate-600">
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                      <ShieldCheck className="mx-auto h-4 w-4 text-emerald-600 mb-1" />
                      Zero Fake Balances
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                      <Zap className="mx-auto h-4 w-4 text-amber-500 mb-1" />
                      &lt;60ms Fiber Rail
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                      <QrCode className="mx-auto h-4 w-4 text-slate-700 mb-1" />
                      Live POS &amp; QR
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setWalletModalOpen(true)}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl amber-pill-gradient py-3.5 px-5 text-sm font-extrabold text-slate-950 shadow-md shadow-amber-500/25 hover:opacity-95 transition"
                    >
                      <Wallet className="h-4 w-4" />
                      Connect Real Wallet
                    </button>
                    <button
                      type="button"
                      onClick={() => setView('landing')}
                      className="rounded-xl border border-slate-200 bg-white py-3.5 px-5 text-sm font-bold text-slate-700 hover:bg-slate-50 transition"
                    >
                      Back to Home
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* ==================== OVERVIEW ==================== */}
                {tab === 'overview' && (
                  <>
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div>
                        <h1 className="text-2xl font-black tracking-tight text-slate-900">
                          Hello, {me.displayName.split(' ')[0]} 👋
                        </h1>
                        <p className="text-xs text-slate-500">
                          Wallet: <span className="font-mono font-semibold text-slate-700">{shortHash(me.connectedWallet?.address || '', 8, 6)}</span> · @{me.handle}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setTab('receive')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                        >
                          <QrCode className="h-3.5 w-3.5 text-amber-600" />
                          Receive QR
                        </button>
                        <button
                          type="button"
                          onClick={() => setTab('transactions')}
                          className="inline-flex sm:hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                        >
                          <ListOrdered className="h-3.5 w-3.5 text-slate-600" />
                          History
                        </button>
                        <button
                          type="button"
                          onClick={handleClaimTestnetFunds}
                          disabled={claimingFaucet}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                        >
                          <Plus className="h-3.5 w-3.5 text-amber-600" />
                          {claimingFaucet ? 'Funding…' : 'Testnet Faucet (+$100)'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setTab('send')}
                          className="inline-flex items-center gap-2 rounded-xl amber-pill-gradient px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-md shadow-amber-500/20 hover:opacity-95 transition"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Send Money
                        </button>
                      </div>
                    </div>

                    {/* Zero-Balance Onboarding Banner (Only shown when real balance is $0) */}
                    {me.balanceUsd === 0 && me.ckbBalance === 0 && (
                      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                        <div className="space-y-1.5 text-xs text-amber-950 min-w-0">
                          <div>
                            <strong className="font-extrabold">Your live wallet starts at $0.00 (no fake demo balance).</strong>{' '}
                            Copy your valid Nervos CKB Testnet address (<code className="font-mono font-bold">ckt1...</code>) below and paste it into{' '}
                            <a
                              href="https://faucet.nervos.org/"
                              target="_blank"
                              rel="noreferrer"
                              className="underline font-bold inline-flex items-center gap-0.5"
                            >
                              faucet.nervos.org <ExternalLink className="h-3 w-3" />
                            </a>{' '}
                            or deposit Testnet RUSD immediately.
                          </div>
                          {me.ckbDepositAddress && (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-amber-300/80 bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-800 break-all">
                                {me.ckbDepositAddress}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(me.ckbDepositAddress || '');
                                  showToast('Copied your valid ckt1... Testnet address for faucet.nervos.org');
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-900 hover:bg-amber-100 transition shrink-0"
                              >
                                <Copy className="h-3 w-3" /> Copy CKB Address
                              </button>
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={handleClaimTestnetFunds}
                          disabled={claimingFaucet}
                          className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 shrink-0 self-start lg:self-center"
                        >
                          {claimingFaucet ? 'Depositing…' : 'Deposit $100 Test RUSD'}
                        </button>
                      </div>
                    )}

                    {/* Golden Highlight Banner */}
                    <div className="rounded-3xl amber-pill-gradient p-5 sm:p-6 text-slate-950 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-lg shadow-amber-500/20">
                      <div className="space-y-1 max-w-xl">
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-black/10 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider">
                          <Zap className="h-3 w-3" /> Zero-FX Fiber Corridor
                        </div>
                        <h2 className="text-base sm:text-xl font-black leading-snug">
                          Share your @{me.handle} link and get paid in under a second — save up to 98% vs. Western Union.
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

                    {/* 4-Column White KPI Summary Card */}
                    <div className="app-card rounded-3xl p-5 sm:p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
                        <div className="text-sm font-extrabold text-slate-900">Account Summary</div>
                        <button
                          type="button"
                          onClick={handleSyncOnChain}
                          disabled={syncingChain}
                          className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200 transition"
                        >
                          <RefreshCw className={`h-3 w-3 ${syncingChain ? 'animate-spin' : ''}`} />
                          Sync On-Chain CKB
                        </button>
                      </div>
                      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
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
                            {channels.filter((c) => c.state === 'CHANNEL_READY').length} READY
                          </div>
                          <div className="mt-1 text-[11px] font-medium text-slate-500">
                            ${(node?.totalLiquidityUsd ?? 0).toLocaleString()} liquidity
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 2-Column Mid Row */}
                    <div className="grid gap-5 lg:grid-cols-12">
                      <div className="app-card rounded-3xl p-5 sm:p-6 lg:col-span-7 min-w-0">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-extrabold text-slate-900">Live etra Exchange Rates</h3>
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

                      <div className="app-card rounded-3xl p-5 sm:p-6 lg:col-span-5 min-w-0 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between">
                            <h3 className="text-sm font-extrabold text-slate-900">Your Personal Pay Link</h3>
                            <QrCode className="h-4 w-4 text-amber-500" />
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            Share on WhatsApp, X, or invoices — anyone can pay you in 1 tap.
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

                    {/* Recent Transfers (Stacked Cards on Mobile, Crisp Table on Desktop!) */}
                    <div className="app-card rounded-3xl p-5 sm:p-6">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-sm font-extrabold text-slate-900">Your Transfers</h3>
                          <p className="text-xs text-slate-500">Only real transfers made from or to your account appear here</p>
                        </div>
                        {payments.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setTab('transactions')}
                            className="text-xs font-bold text-amber-600 hover:underline"
                          >
                            View all →
                          </button>
                        )}
                      </div>

                      {payments.length === 0 ? (
                        <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-10 px-4 text-center">
                          <p className="text-sm font-bold text-slate-700">No transfers yet</p>
                          <p className="mt-1 text-xs text-slate-500">
                            Send your first instant Fiber payment to see it verified here in under 60ms.
                          </p>
                          <button
                            type="button"
                            onClick={() => setTab('send')}
                            className="mt-4 inline-flex items-center gap-1.5 rounded-xl amber-pill-gradient px-4 py-2 text-xs font-extrabold text-slate-950"
                          >
                            <Send className="h-3.5 w-3.5" /> Send First Transfer
                          </button>
                        </div>
                      ) : (
                        <>
                          {/* Mobile stacked cards */}
                          <div className="mt-4 space-y-2.5 md:hidden">
                            {payments.slice(0, 5).map((tx) => {
                              const isOut = tx.fromHandle === me.handle;
                              return (
                                <button
                                  key={tx.id}
                                  type="button"
                                  onClick={() => setActiveProof(tx)}
                                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3.5 text-left"
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-slate-900 truncate">
                                      {isOut ? `To @${tx.toHandle}` : `From @${tx.fromHandle}`}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {tx.fromCurrency} → {tx.toCurrency} · {tx.latencyMs}ms
                                    </div>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <div className={`text-xs font-black tabular-nums ${isOut ? 'text-slate-900' : 'text-emerald-600'}`}>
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
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {/* Desktop table */}
                          <div className="mt-4 hidden md:block overflow-x-auto">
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
                        </>
                      )}
                    </div>
                  </>
                )}

                {/* ==================== TRANSACTIONS ==================== */}
                {tab === 'transactions' && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h1 className="text-2xl font-black text-slate-900">Transactions</h1>
                      <button
                        type="button"
                        onClick={() => refreshUserAccount()}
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
                        <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold self-start sm:self-auto">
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
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-sm font-bold text-slate-900">
                                    {isOut ? `To @${tx.toHandle}` : `From @${tx.fromHandle}`}
                                  </span>
                                  <span className="rounded-md bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
                                    {tx.latencyMs}ms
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
                            No transfers yet. Send your first payment to see it here.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* ==================== SEND MONEY ==================== */}
                {tab === 'send' && (
                  <div className="grid gap-6 lg:grid-cols-12">
                    <div className="app-card rounded-3xl p-5 lg:col-span-5 min-w-0">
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

                      <div className="mt-4 space-y-2 max-h-[380px] overflow-y-auto pr-1">
                        {filteredDirectory.map((peer) => {
                          const active = selectedRecipient?.handle === peer.handle;
                          return (
                            <button
                              key={peer.handle}
                              type="button"
                              onClick={() => {
                                setSelectedRecipient(peer);
                                setManualHandleInput('');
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
                                {peer.avatarUrl ? (
                                  <img
                                    src={peer.avatarUrl}
                                    alt={peer.displayName}
                                    className="h-10 w-10 shrink-0 rounded-2xl object-cover border border-slate-200"
                                  />
                                ) : (
                                  <div
                                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${peer.avatarGradient} text-xs font-bold text-white`}
                                  >
                                    {peer.displayName.slice(0, 2).toUpperCase()}
                                  </div>
                                )}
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
                        {filteredDirectory.length === 0 && (
                          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center space-y-3">
                            <p className="text-xs font-bold text-slate-700">
                              No other registered etra users found yet.
                            </p>
                            <p className="text-[11px] text-slate-500 leading-relaxed">
                              Share etra with a friend or type their registered <strong className="text-slate-700">@handle</strong> directly below:
                            </p>
                            <input
                              type="text"
                              value={manualHandleInput}
                              onChange={(e) => {
                                setManualHandleInput(e.target.value);
                                setSelectedRecipient(null);
                              }}
                              placeholder="Type recipient @handle (e.g. @amara)"
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-amber-400 focus:outline-none"
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    <form onSubmit={handleSendPayment} className="app-card rounded-3xl p-5 sm:p-6 lg:col-span-7 min-w-0 space-y-5">
                      {channels.filter((c) => c.state === 'CHANNEL_READY').length === 0 && (
                        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                          <div className="text-xs text-amber-950">
                            <strong className="font-bold">Open a Fiber channel first:</strong> Your account currently has 0 active payment channels.
                          </div>
                          <button
                            type="button"
                            onClick={() => setTab('channels')}
                            className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 shrink-0"
                          >
                            Open Fiber Channel
                          </button>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2">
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
                              className="w-full min-w-0 bg-transparent text-xl sm:text-2xl font-black text-slate-900 focus:outline-none tabular-nums"
                            />
                            <select
                              value={sendCurrency}
                              onChange={(e) => setSendCurrency(e.target.value as CurrencyCode)}
                              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none shrink-0"
                            >
                              {currenciesList.map((c) => (
                                <option key={c.code} value={c.code}>
                                  {c.flag} {c.code}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                            <span>
                              Available: {sendAsset === 'CKB' ? `${me.ckbBalance.toLocaleString()} CKB` : `$${me.balanceUsd.toFixed(2)} RUSD`}
                            </span>
                            {me.balanceUsd === 0 && (
                              <button
                                type="button"
                                onClick={handleClaimTestnetFunds}
                                className="font-bold text-amber-600 hover:underline"
                              >
                                + Fund Testnet
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                            Recipient Gets Instantly
                          </div>
                          <div className="mt-2 text-xl sm:text-2xl font-black text-slate-900 tabular-nums truncate">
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
                              <div className="font-extrabold text-amber-600">etra Fiber</div>
                              <div className="mt-1 font-mono text-xs sm:text-sm font-black text-slate-900">
                                ${quote.kugoFeeUsd.toFixed(4)}
                              </div>
                              <div className="text-[10px] font-semibold text-emerald-600">{quote.settlementTimeLabel}</div>
                            </div>
                            <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                              <div className="font-semibold text-slate-500">Wise</div>
                              <div className="mt-1 font-mono text-xs sm:text-sm font-bold text-slate-700">
                                ${quote.wiseFeeUsd.toFixed(2)}
                              </div>
                              <div className="text-[10px] text-slate-400">2–24 hrs</div>
                            </div>
                            <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                              <div className="font-semibold text-slate-500">Wire</div>
                              <div className="mt-1 font-mono text-xs sm:text-sm font-bold text-rose-600">
                                ${quote.legacyFeeUsd.toFixed(2)}
                              </div>
                              <div className="text-[10px] text-slate-400">1–3 days</div>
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
                        disabled={sending || (!selectedRecipient && !manualHandleInput.trim())}
                        className="flex w-full items-center justify-center gap-2 rounded-2xl amber-pill-gradient py-3.5 text-sm font-extrabold text-slate-950 hover:opacity-95 transition shadow-md shadow-amber-500/20 disabled:opacity-50"
                      >
                        <Zap className="h-4 w-4" />
                        {sending
                          ? 'Sending via Fiber…'
                          : `Send Instantly to @${selectedRecipient?.handle || manualHandleInput.trim().replace(/^@+/, '') || 'recipient'}`}
                      </button>
                    </form>
                  </div>
                )}

                {/* ==================== RECEIVE & POS ==================== */}
                {tab === 'receive' && (
                  <div className="grid gap-6 lg:grid-cols-12">
                    <div className="lg:col-span-5 min-w-0">
                      <QrCard
                        value={personalQrUri}
                        title={`@${me.handle}`}
                        subtitle={`${me.displayName} · ${me.flag} ${me.homeCurrency} Personal QR`}
                        badge="Personal etra ID"
                      />
                    </div>

                    <div className="app-card rounded-3xl p-5 sm:p-6 lg:col-span-7 min-w-0 space-y-5">
                      <div>
                        <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
                          <Store className="h-3 w-3" /> Merchant POS &amp; Payment Request
                        </div>
                        <h2 className="mt-2 text-lg font-extrabold text-slate-900">Create a Payment QR Request</h2>
                        <p className="text-xs text-slate-500">
                          Enter an amount in your local currency — buyers scan and settle over Nervos Fiber in under a second.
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
                        <div className="border-t border-slate-200 pt-5">
                          <QrCard
                            value={invoiceQrUri}
                            title={formatMoney(generatedInvoice.amountLocal, generatedInvoice.currency, currenciesMap)}
                            subtitle={`Fiber Invoice · ${shortHash(generatedInvoice.invoiceAddress, 14, 10)}`}
                            badge={`${generatedInvoice.status} · ${generatedInvoice.asset}`}
                            badgeTone={generatedInvoice.status === 'PAID' ? 'emerald' : 'amber'}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* ==================== NEARBY RADAR ==================== */}
                {tab === 'nearby' && (
                  <NearbyRadar
                    me={me}
                    peers={nearbyPeers}
                    onSelectPeer={handleSelectNearbyPeer}
                    onToggleVisibility={async (enabled) => {
                      try {
                        const res = await kugoApi.updateProfile({ nearbyActive: enabled });
                        setMe(res.user);
                        setProfileNearby(res.user.nearbyActive);
                        await loadPublicData(res.user.handle);
                        showToast(
                          enabled
                            ? `@${res.user.handle} is now visible to nearby etra users`
                            : 'Nearby visibility turned off'
                        );
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : 'Failed to update visibility');
                      }
                    }}
                    onRefreshPeers={async () => {
                      await loadPublicData(me.handle);
                      showToast('Nearby radar refreshed');
                    }}
                    onOpenQrScanner={() => setScannerOpen(true)}
                  />
                )}

                {/* ==================== FIBER CHANNELS ==================== */}
                {tab === 'channels' && (
                  <div className="grid gap-6 lg:grid-cols-12">
                    <div className="space-y-4 lg:col-span-7 min-w-0">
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
                          {channels.length === 0 && (
                            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-10 px-4 text-center">
                              <p className="text-sm font-bold text-slate-700">No payment channels open yet</p>
                              <p className="mt-1 text-xs text-slate-500">
                                Every user starts with 0 channels. Use the form on the right to open your own real Fiber payment channel.
                              </p>
                            </div>
                          )}
                          {channels.map((ch) => {
                            const localPct =
                              ch.capacityUsd > 0 ? Math.min(100, Math.round((ch.localBalanceUsd / ch.capacityUsd) * 100)) : 0;
                            return (
                              <div
                                key={ch.channelId}
                                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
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
                                  {ch.state === 'CHANNEL_READY' && (
                                    <button
                                      type="button"
                                      onClick={() => handleCloseChannel(ch.channelId)}
                                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:border-rose-300 hover:text-rose-600 transition shrink-0"
                                    >
                                      Close
                                    </button>
                                  )}
                                </div>

                                <div>
                                  <div className="flex justify-between text-[11px] tabular-nums mb-1.5">
                                    <span className="text-amber-700 font-bold">Outbound: ${ch.localBalanceUsd.toFixed(2)}</span>
                                    <span className="text-sky-700 font-bold">Inbound: ${ch.remoteBalanceUsd.toFixed(2)}</span>
                                  </div>
                                  <div className="h-2 w-full overflow-hidden rounded-full bg-sky-200">
                                    <div
                                      className="h-full rounded-full amber-pill-gradient transition-all duration-500"
                                      style={{ width: `${localPct}%` }}
                                    />
                                  </div>
                                </div>

                                <div className="font-mono text-[10px] text-slate-400 truncate">ID: {ch.channelId}</div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <form onSubmit={handleOpenChannel} className="app-card rounded-3xl p-5 sm:p-6 lg:col-span-5 min-w-0 h-fit space-y-4">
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

                {/* ==================== MY PROFILE ==================== */}
                {tab === 'profile' && (
                  <div className="app-card rounded-3xl p-5 sm:p-6 max-w-2xl space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="relative">
                          {me.avatarUrl ? (
                            <img
                              src={me.avatarUrl}
                              alt={me.displayName}
                              className="h-16 w-16 rounded-2xl object-cover border border-slate-200 shadow-md"
                            />
                          ) : (
                            <div
                              className={`flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br ${me.avatarGradient} text-xl font-black text-white shadow-md`}
                            >
                              {me.displayName.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <label
                            className="absolute -bottom-1.5 -right-1.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-slate-900 text-white shadow hover:bg-amber-500 hover:text-slate-950 transition"
                            title="Upload profile picture"
                          >
                            <Camera className="h-3.5 w-3.5" />
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleAvatarFileChange}
                              className="hidden"
                            />
                          </label>
                        </div>
                        <div>
                          <h2 className="text-xl font-black text-slate-900">{me.displayName}</h2>
                          <p className="text-xs font-semibold text-slate-500">
                            @{me.handle} · {me.flag} {me.city} ({me.homeCurrency})
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2">
                            <label className="cursor-pointer text-[11px] font-bold text-amber-600 hover:underline">
                              {uploadingPhoto ? 'Uploading…' : 'Upload Photo'}
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleAvatarFileChange}
                                className="hidden"
                              />
                            </label>
                            {me.avatarUrl && (
                              <button
                                type="button"
                                onClick={handleRemoveAvatar}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                              >
                                <Trash2 className="h-3 w-3" /> Remove
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleWalletDisconnect}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 transition"
                      >
                        <LogOut className="h-3.5 w-3.5" /> Sign Out
                      </button>
                    </div>

                    {/* Editable Real Profile Form */}
                    <form onSubmit={handleSaveProfile} className="space-y-4 border-t border-slate-100 pt-5">
                      <div className="grid gap-3.5 sm:grid-cols-3">
                        <div>
                          <label className="text-xs font-semibold text-slate-600">Display Name</label>
                          <input
                            required
                            minLength={2}
                            maxLength={48}
                            value={profileName}
                            onChange={(e) => setProfileName(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-amber-400 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-600">City</label>
                          <input
                            required
                            value={profileCity}
                            onChange={(e) => setProfileCity(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-amber-400 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-600">Home Currency</label>
                          <select
                            value={profileCurrency}
                            onChange={(e) => setProfileCurrency(e.target.value as CurrencyCode)}
                            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-amber-400 focus:outline-none"
                          >
                            {currenciesList.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.flag} {c.code}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <label className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 cursor-pointer">
                        <div>
                          <div className="text-xs font-bold text-slate-900">Visible in Nearby Discovery</div>
                          <div className="text-[11px] text-slate-500">
                            Allow nearby signed-in etra users to find @{me.handle} when scanning
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={profileNearby}
                          onChange={(e) => setProfileNearby(e.target.checked)}
                          className="h-4 w-4 accent-amber-500"
                        />
                      </label>

                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="rounded-xl amber-pill-gradient px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:opacity-95 transition disabled:opacity-50"
                      >
                        {savingProfile ? 'Saving Changes…' : 'Save Profile Changes'}
                      </button>
                    </form>

                    <div className="grid gap-4 sm:grid-cols-2 border-t border-slate-100 pt-5">
                      <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200/80 min-w-0">
                        <div className="text-[11px] font-bold uppercase text-slate-400">Connected Signer Wallet</div>
                        <div className="mt-1 text-xs font-bold text-emerald-700">
                          {me.connectedWallet?.provider || wallet?.provider}
                        </div>
                        <div className="mt-0.5 font-mono text-xs text-slate-700 break-all">
                          {me.connectedWallet?.address || wallet?.address}
                        </div>
                      </div>
                      <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200/80 min-w-0">
                        <div className="text-[11px] font-bold uppercase text-slate-400">Fiber Node Public Key</div>
                        <div className="mt-1 font-mono text-xs text-slate-700 break-all">{me.pubkey}</div>
                      </div>
                      <div className="sm:col-span-2 rounded-2xl bg-amber-50/70 p-4 border border-amber-200/90 min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-[11px] font-bold uppercase text-amber-800">
                            CKB Testnet Faucet &amp; Deposit Address (Bech32m ckt1)
                          </div>
                          <div className="flex items-center gap-2">
                            {me.ckbDepositAddress && (
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(me.ckbDepositAddress || '');
                                  showToast('Copied your valid ckt1... Testnet address');
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-900 hover:bg-amber-100 transition"
                              >
                                <Copy className="h-3 w-3" /> Copy
                              </button>
                            )}
                            <a
                              href="https://faucet.nervos.org/"
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-800 transition"
                            >
                              Open Faucet <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        </div>
                        <div className="font-mono text-xs text-slate-900 break-all">
                          {me.ckbDepositAddress || 'Syncing CKB deposit address…'}
                        </div>
                        <p className="text-[11px] text-amber-900/80">
                          Paste this <code className="font-mono font-bold">ckt1...</code> address into{' '}
                          <span className="font-semibold">faucet.nervos.org</span> (MetaMask <code className="font-mono">0x...</code> addresses are automatically mapped to this CKB Testnet receiver).
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                      <div className="text-xs text-slate-700">
                        Return to the public landing page &amp; live rate calculator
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
              </>
            )}
          </div>
        </main>
      </div>

      {/* Fixed Mobile Bottom Dock */}
      {me && (
        <nav className="fixed bottom-0 inset-x-0 z-40 lg:hidden border-t border-slate-200 bg-white/95 px-2 pb-2.5 pt-2 backdrop-blur-xl shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.12)]">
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
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl amber-pill-gradient p-2.5 text-slate-950 shadow-lg shadow-amber-500/35 ring-4 ring-white">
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
      )}

      {/* Modals */}
      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDecoded={handleQrDecoded}
      />
      <ProofDrawer
        payment={activeProof}
        currencies={currenciesMap}
        onClose={() => {
          setActiveProof(null);
          if (window.location.search.includes('tx=')) {
            window.history.replaceState({ view: 'app', tab }, '', TAB_TO_PATH[tab]);
          }
        }}
      />
      <WalletConnectModal
        open={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        currencies={currenciesList}
        wallet={wallet}
        onAuthenticated={handleAuthenticated}
        onDisconnect={handleWalletDisconnect}
      />
    </div>
  );
}
