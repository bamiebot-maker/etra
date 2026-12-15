import React, { useState } from 'react';
import { CheckCircle2, ChevronRight, Fingerprint, Loader2, LogOut, ShieldCheck, X } from 'lucide-react';
import {
  attestPasskeyChallenge,
  hasInjectedEvmWallet,
  hasWebAuthnPasskey,
  setSessionToken,
  signEvmChallenge,
  type ConnectedWallet,
} from '../lib/wallet';
import { kugoApi } from '../lib/api';
import { shortHash } from '../lib/format';
import type { CurrencyCode, CurrencyMeta, KugoUser } from '../lib/types';
import { EtraLogo } from './EtraLogo';

interface WalletConnectModalProps {
  open: boolean;
  onClose: () => void;
  currencies: CurrencyMeta[];
  wallet: ConnectedWallet | null;
  onAuthenticated: (wallet: ConnectedWallet, user: KugoUser) => void;
  onDisconnect: () => void;
}

const MetaMaskMark: React.FC = () => (
  <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none" aria-hidden="true">
    <path d="M27.2 4.2L17.9 11.1L19.6 7L27.2 4.2Z" fill="#E17726" />
    <path d="M4.8 4.2L14 11.2L12.4 7L4.8 4.2Z" fill="#E27625" />
    <path d="M23.8 21.6L21.3 25.4L26.6 26.9L28.1 21.7L23.8 21.6Z" fill="#E27625" />
    <path d="M3.9 21.7L5.4 26.9L10.7 25.4L8.2 21.6L3.9 21.7Z" fill="#E27625" />
    <path d="M10.4 14.3L8.9 16.5L14.2 16.8L14 11.1L10.4 14.3Z" fill="#E27625" />
    <path d="M21.6 14.3L17.9 11L17.8 16.8L23.1 16.5L21.6 14.3Z" fill="#E27625" />
    <path d="M10.7 25.4L13.9 23.9L11.2 21.8L10.7 25.4Z" fill="#E27625" />
    <path d="M18.1 23.9L21.3 25.4L20.8 21.8L18.1 23.9Z" fill="#E27625" />
    <path d="M21.3 25.4L18.1 23.9L18.4 26L18.3 26.9L21.3 25.4Z" fill="#D5BFB2" />
    <path d="M10.7 25.4L13.7 26.9L13.6 26L13.9 23.9L10.7 25.4Z" fill="#D5BFB2" />
    <path d="M13.8 19.6L11.1 18.8L13 17.9L13.8 19.6Z" fill="#233447" />
    <path d="M18.2 19.6L19 17.9L20.9 18.8L18.2 19.6Z" fill="#233447" />
  </svg>
);

export const WalletConnectModal: React.FC<WalletConnectModalProps> = ({
  open,
  onClose,
  currencies,
  wallet,
  onAuthenticated,
  onDisconnect,
}) => {
  const [step, setStep] = useState<'connect' | 'profile'>('connect');
  const [onboardingTicket, setOnboardingTicket] = useState<string | null>(null);
  const [verifiedWallet, setVerifiedWallet] = useState<ConnectedWallet | null>(null);
  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [homeCurrency, setHomeCurrency] = useState<CurrencyCode>('NGN');
  const [city, setCity] = useState('Lagos');
  const [role, setRole] = useState<'personal' | 'merchant'>('personal');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const evmReady = hasInjectedEvmWallet();
  const passkeyReady = hasWebAuthnPasskey();

  const runVerifiedAuth = async (kind: 'evm' | 'passkey') => {
    setBusy(kind);
    setError(null);
    try {
      const challenge = await kugoApi.requestNonce();

      let verifyRes;
      if (kind === 'evm') {
        const { address, signature } = await signEvmChallenge(challenge.message);
        verifyRes = await kugoApi.verifyWalletProof({
          authType: 'evm_signature',
          nonceToken: challenge.nonceToken,
          address,
          signature,
        });
      } else {
        const attestation = await attestPasskeyChallenge(challenge.nonce);
        verifyRes = await kugoApi.verifyWalletProof({
          authType: 'webauthn_passkey',
          nonceToken: challenge.nonceToken,
          ...attestation,
        });
      }

      if (!verifyRes.needsProfile && verifyRes.token && verifyRes.user) {
        setSessionToken(verifyRes.token);
        onAuthenticated(verifyRes.wallet, verifyRes.user);
        setStep('connect');
        onClose();
        return;
      }

      if (verifyRes.onboardingTicket) {
        setOnboardingTicket(verifyRes.onboardingTicket);
        setVerifiedWallet(verifyRes.wallet);
        setStep('profile');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallet verification failed');
    } finally {
      setBusy(null);
    }
  };

  const submitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onboardingTicket) return;
    setBusy('profile');
    setError(null);
    try {
      const res = await kugoApi.completeProfile({
        onboardingTicket,
        handle,
        displayName,
        homeCurrency,
        city,
        role,
      });
      setSessionToken(res.token);
      onAuthenticated(res.wallet, res.user);
      setStep('connect');
      setOnboardingTicket(null);
      setVerifiedWallet(null);
      setHandle('');
      setDisplayName('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your etra account');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-[420px] overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-slate-900 shadow-[0_24px_70px_-20px_rgba(15,23,42,0.35)]">
        {/* Clean Executive Header */}
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <EtraLogo size="sm" />
            <h3 className="mt-2 text-base font-bold tracking-tight text-slate-900">
              {step === 'profile' ? 'Complete your profile' : 'Connect wallet'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {step === 'profile'
                ? 'Choose your personal @handle and home currency.'
                : 'Select a wallet to sign in securely on Nervos Fiber.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setStep('connect');
              setError(null);
              onClose();
            }}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5">
          {wallet && step === 'connect' ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Connected
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">{wallet.chainLabel}</span>
                </div>
                <div className="text-xs font-semibold text-slate-700">{wallet.provider}</div>
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-[11px] text-slate-700 break-all">
                  {wallet.address}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onDisconnect();
                  onClose();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
              >
                <LogOut className="h-3.5 w-3.5" />
                Disconnect &amp; Sign Out
              </button>
            </div>
          ) : step === 'profile' && verifiedWallet ? (
            <form onSubmit={submitProfile} className="space-y-3.5">
              <div className="flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-800">
                <span className="font-semibold">Wallet verified</span>
                <span className="font-mono text-[11px]">{shortHash(verifiedWallet.address, 8, 6)}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600">Handle</label>
                  <input
                    required
                    minLength={2}
                    maxLength={24}
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    placeholder="@yourname"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600">Display Name</label>
                  <input
                    required
                    minLength={2}
                    maxLength={48}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Full name"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600">Home Currency</label>
                  <select
                    value={homeCurrency}
                    onChange={(e) => setHomeCurrency(e.target.value as CurrencyCode)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    {currencies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600">Account Type</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'personal' | 'merchant')}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    <option value="personal">Personal</option>
                    <option value="merchant">Merchant POS</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-600">City</label>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Lagos, Jakarta, London..."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy !== null}
                className="w-full rounded-xl bg-slate-900 py-3 text-xs font-semibold text-white hover:bg-slate-800 transition disabled:opacity-60"
              >
                {busy === 'profile' ? 'Creating account…' : 'Create etra account'}
              </button>
            </form>
          ) : (
            <div className="space-y-2.5">
              {/* Option 1: MetaMask / EVM */}
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => runVerifiedAuth('evm')}
                className="group flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-left hover:border-slate-900 hover:bg-slate-50/70 transition disabled:opacity-60"
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50">
                    <MetaMaskMark />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {busy === 'evm' ? 'Waiting for signature…' : 'MetaMask'}
                    </div>
                    <div className="text-xs text-slate-500">
                      Browser wallet · CKB Omnilock ECDSA
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {busy === 'evm' ? (
                    <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
                  ) : (
                    <>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            evmReady ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        />
                        {evmReady ? 'Detected' : 'Not installed'}
                      </span>
                      <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-slate-600 transition" />
                    </>
                  )}
                </div>
              </button>

              {/* Option 2: JoyID Passkey */}
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => runVerifiedAuth('passkey')}
                className="group flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-left hover:border-slate-900 hover:bg-slate-50/70 transition disabled:opacity-60"
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50 text-slate-800">
                    <Fingerprint className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {busy === 'passkey' ? 'Verifying device passkey…' : 'JoyID Passkey'}
                    </div>
                    <div className="text-xs text-slate-500">
                      Biometric WebAuthn · Nervos CKB Testnet
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {busy === 'passkey' ? (
                    <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
                  ) : (
                    <>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            passkeyReady ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        />
                        {passkeyReady ? 'Available' : 'Unsupported'}
                      </span>
                      <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-slate-600 transition" />
                    </>
                  )}
                </div>
              </button>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50/90 px-3.5 py-2.5 text-xs text-rose-700 leading-relaxed">
                  {error}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Understated Institutional Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-6 py-3.5 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
            Non-custodial · Single-use signed challenge
          </span>
          <span className="font-mono text-[10px] text-slate-400">Nervos Fiber</span>
        </div>
      </div>
    </div>
  );
};
