import React, { useState } from 'react';
import { CheckCircle2, Fingerprint, LogOut, ShieldCheck, Wallet, X } from 'lucide-react';
import {
  connectCkbExtensionWallet,
  connectEvmWallet,
  connectJoyIdPasskey,
  hasInjectedCkbWallet,
  hasInjectedEvmWallet,
  hasWebAuthnPasskey,
  type ConnectedWallet,
} from '../lib/wallet';
import { shortHash } from '../lib/format';

interface WalletConnectModalProps {
  open: boolean;
  onClose: () => void;
  activeHandle: string;
  wallet: ConnectedWallet | null;
  onConnected: (wallet: ConnectedWallet) => void;
  onDisconnect: () => void;
}

export const WalletConnectModal: React.FC<WalletConnectModalProps> = ({
  open,
  onClose,
  activeHandle,
  wallet,
  onConnected,
  onDisconnect,
}) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const evmReady = hasInjectedEvmWallet();
  const ckbReady = hasInjectedCkbWallet();
  const passkeyReady = hasWebAuthnPasskey();

  const runConnect = async (kind: 'evm' | 'ckb' | 'passkey') => {
    setBusy(kind);
    setError(null);
    try {
      const connected =
        kind === 'evm'
          ? await connectEvmWallet(activeHandle)
          : kind === 'ckb'
            ? await connectCkbExtensionWallet()
            : await connectJoyIdPasskey(activeHandle);
      onConnected(connected);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallet connection failed');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Connect Your Wallet</h3>
              <p className="text-xs text-slate-500">Link a real wallet to @{activeHandle} on Nervos Fiber</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {wallet ? (
          <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" /> Connected Live
              </span>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 border border-emerald-200">
                {wallet.chainLabel}
              </span>
            </div>
            <div className="rounded-xl bg-white p-3 border border-emerald-100">
              <div className="text-[11px] text-slate-400">{wallet.provider}</div>
              <div className="mt-0.5 font-mono text-xs font-bold text-slate-800 break-all">
                {shortHash(wallet.address, 14, 10)}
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
              Disconnect Wallet
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-2.5">
            {/* 1. MetaMask / EVM (CKB Omnilock) */}
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => runConnect('evm')}
              className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-left hover:border-amber-400 hover:bg-amber-50/40 transition disabled:opacity-60"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/15 text-lg">
                  🦊
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {busy === 'evm' ? 'Waiting for wallet approval…' : 'MetaMask / Browser Wallet'}
                  </div>
                  <div className="text-xs text-slate-500">
                    Real EIP-1193 + CKB Omnilock sign-in
                  </div>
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

            {/* 2. JoyID Hardware Passkey (WebAuthn) */}
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => runConnect('passkey')}
              className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-left hover:border-amber-400 hover:bg-amber-50/40 transition disabled:opacity-60"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600">
                  <Fingerprint className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {busy === 'passkey' ? 'Touch sensor / verify device…' : 'JoyID Passkey (CKB Testnet)'}
                  </div>
                  <div className="text-xs text-slate-500">
                    No extension needed — FaceID, TouchID or Windows Hello
                  </div>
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

            {/* 3. Native CKB Extension (Rei Wallet) */}
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => runConnect('ckb')}
              className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-left hover:border-amber-400 hover:bg-amber-50/40 transition disabled:opacity-60"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 font-black text-sm">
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
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="mt-4 flex items-center gap-2 text-[11px] text-slate-400">
          <ShieldCheck className="h-4 w-4 text-amber-500 shrink-0" />
          <span>Kugo never sees your seed phrase or private keys.</span>
        </div>
      </div>
    </div>
  );
};
