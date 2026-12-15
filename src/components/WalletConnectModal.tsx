import React, { useState } from 'react';
import { CheckCircle2, Fingerprint, KeyRound, LogOut, ShieldCheck, Wallet, X } from 'lucide-react';
import {
  connectCkbExtensionWallet,
  connectDirectCkbAddress,
  connectEvmWallet,
  connectJoyIdPasskey,
  hasInjectedCkbWallet,
  hasInjectedEvmWallet,
  hasWebAuthnPasskey,
  type ConnectedWallet,
} from '../lib/wallet';
import { kugoApi } from '../lib/api';
import { shortHash } from '../lib/format';
import type { CurrencyCode, CurrencyMeta, KugoUser } from '../lib/types';

interface WalletConnectModalProps {
  open: boolean;
  onClose: () => void;
  currencies: CurrencyMeta[];
  wallet: ConnectedWallet | null;
  onAuthenticated: (wallet: ConnectedWallet, user: KugoUser) => void;
  onDisconnect: () => void;
}

export const WalletConnectModal: React.FC<WalletConnectModalProps> = ({
  open,
  onClose,
  currencies,
  wallet,
  onAuthenticated,
  onDisconnect,
}) => {
  const [step, setStep] = useState<'connect' | 'profile'>('connect');
  const [pendingWallet, setPendingWallet] = useState<ConnectedWallet | null>(null);
  const [ckbInput, setCkbInput] = useState('');
  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [homeCurrency, setHomeCurrency] = useState<CurrencyCode>('NGN');
  const [city, setCity] = useState('Lagos');
  const [role, setRole] = useState<'personal' | 'merchant'>('personal');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const evmReady = hasInjectedEvmWallet();
  const ckbReady = hasInjectedCkbWallet();
  const passkeyReady = hasWebAuthnPasskey();

  const finishWalletStep = async (connected: ConnectedWallet) => {
    const lookup = await kugoApi.lookupWallet(connected.address);
    if (lookup.exists && lookup.user) {
      onAuthenticated(connected, lookup.user);
      setStep('connect');
      setPendingWallet(null);
      onClose();
      return;
    }
    setPendingWallet(connected);
    setStep('profile');
  };

  const runConnect = async (kind: 'evm' | 'ckb' | 'passkey' | 'direct') => {
    setBusy(kind);
    setError(null);
    try {
      const connected =
        kind === 'evm'
          ? await connectEvmWallet('kugo_user')
          : kind === 'ckb'
            ? await connectCkbExtensionWallet()
            : kind === 'passkey'
              ? await connectJoyIdPasskey('kugo_user')
              : connectDirectCkbAddress(ckbInput);
      await finishWalletStep(connected);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallet connection failed');
    } finally {
      setBusy(null);
    }
  };

  const submitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingWallet) return;
    setBusy('profile');
    setError(null);
    try {
      const res = await kugoApi.createWalletSession({
        walletAddress: pendingWallet.address,
        walletProvider: pendingWallet.provider,
        chainLabel: pendingWallet.chainLabel,
        handle,
        displayName,
        homeCurrency,
        city,
        role,
      });
      onAuthenticated(pendingWallet, res.user);
      setStep('connect');
      setPendingWallet(null);
      setHandle('');
      setDisplayName('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create Kugo account');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 text-slate-900 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                {step === 'profile' ? 'Claim Your Kugo @handle' : 'Connect Real Wallet'}
              </h3>
              <p className="text-xs text-slate-500">
                {step === 'profile'
                  ? 'Link your personal @handle to this wallet'
                  : 'Sign in with your own wallet — zero fake balances'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setStep('connect');
              setError(null);
              onClose();
            }}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Already Connected View */}
        {wallet && step === 'connect' ? (
          <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" /> Wallet Connected Live
              </span>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-slate-600 border border-emerald-200">
                {wallet.chainLabel}
              </span>
            </div>
            <div className="rounded-xl bg-white p-3 border border-emerald-100">
              <div className="text-[11px] text-slate-400">{wallet.provider}</div>
              <div className="mt-0.5 font-mono text-xs font-bold text-slate-800 break-all">
                {wallet.address}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onDisconnect();
                onClose();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white py-2.5 text-xs font-bold text-rose-600 hover:bg-rose-50 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              Disconnect &amp; Sign Out
            </button>
          </div>
        ) : step === 'profile' && pendingWallet ? (
          <form onSubmit={submitProfile} className="mt-5 space-y-3.5">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
              <span className="font-bold">Wallet Verified:</span>{' '}
              <span className="font-mono">{shortHash(pendingWallet.address, 10, 6)}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Choose @handle</label>
                <input
                  required
                  minLength={2}
                  maxLength={24}
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="yourname"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Display Name</label>
                <input
                  required
                  minLength={2}
                  maxLength={48}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your Name"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Home Currency</label>
                <select
                  value={homeCurrency}
                  onChange={(e) => setHomeCurrency(e.target.value as CurrencyCode)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-amber-400 focus:outline-none"
                >
                  {currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Account Type</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as 'personal' | 'merchant')}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-amber-400 focus:outline-none"
                >
                  <option value="personal">Personal Wallet</option>
                  <option value="merchant">Merchant POS</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600">City</label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Lagos / Jakarta / London"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-amber-400 focus:outline-none"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy !== null}
              className="w-full rounded-xl amber-pill-gradient py-3 text-xs font-extrabold text-slate-950 hover:opacity-95 transition disabled:opacity-60"
            >
              {busy === 'profile' ? 'Creating Live Account…' : 'Create My Live Kugo Account'}
            </button>
          </form>
        ) : (
          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => runConnect('evm')}
              className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-left hover:border-amber-400 hover:bg-amber-50/40 transition disabled:opacity-60"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/15 text-lg">
                  🦊
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {busy === 'evm' ? 'Approve in your wallet…' : 'MetaMask / Browser Wallet'}
                  </div>
                  <div className="text-xs text-slate-500">Live EIP-1193 + CKB Omnilock signature</div>
                </div>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  evmReady ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {evmReady ? 'Detected' : 'Install'}
              </span>
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={() => runConnect('passkey')}
              className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-left hover:border-amber-400 hover:bg-amber-50/40 transition disabled:opacity-60"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600">
                  <Fingerprint className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {busy === 'passkey' ? 'Verify FaceID / Windows Hello…' : 'JoyID Passkey (CKB Testnet)'}
                  </div>
                  <div className="text-xs text-slate-500">Real hardware passkey — zero extensions</div>
                </div>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  passkeyReady ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {passkeyReady ? 'Ready' : 'N/A'}
              </span>
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={() => runConnect('ckb')}
              className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-left hover:border-amber-400 hover:bg-amber-50/40 transition disabled:opacity-60"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 font-black text-xs">
                  CKB
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {busy === 'ckb' ? 'Connecting CKB extension…' : 'Nervos CKB Wallet (Rei)'}
                  </div>
                  <div className="text-xs text-slate-500">Native CKB browser extension</div>
                </div>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  ckbReady ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {ckbReady ? 'Detected' : 'Extension'}
              </span>
            </button>

            {/* Direct Real CKB Pudge Testnet Address (Reads Live On-Chain Balance!) */}
            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 mb-1.5">
                <KeyRound className="h-3.5 w-3.5 text-amber-500" />
                Or link your Nervos CKB Testnet address (reads live on-chain balance)
              </div>
              <div className="flex gap-2">
                <input
                  value={ckbInput}
                  onChange={(e) => setCkbInput(e.target.value)}
                  placeholder="ckt1qzda0cr08m85hc..."
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={busy !== null || !ckbInput.trim()}
                  onClick={() => runConnect('direct')}
                  className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 transition disabled:opacity-50"
                >
                  Link
                </button>
              </div>
            </div>
          </div>
        )}

        {error && step === 'connect' && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="mt-4 flex items-center gap-2 text-[11px] text-slate-400">
          <ShieldCheck className="h-4 w-4 text-amber-500 shrink-0" />
          <span>Real wallet authentication. Kugo never stores seed phrases or private keys.</span>
        </div>
      </div>
    </div>
  );
};
