import React, { useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Copy, ShieldCheck, X, Zap } from 'lucide-react';
import type { CurrencyMeta, KugoPayment } from '../lib/types';
import { formatMoney, shortHash } from '../lib/format';

interface ProofDrawerProps {
  payment: KugoPayment | null;
  currencies: Record<string, CurrencyMeta>;
  onClose: () => void;
}

export const ProofDrawer: React.FC<ProofDrawerProps> = ({ payment, currencies, onClose }) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!payment) return null;

  const copyField = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-md">
      <div className="glass-card w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-fiber-500/15 text-fiber-400">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white">Payment Sent &amp; Verified</h3>
                <span className="rounded-full bg-fiber-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-fiber-400">
                  {payment.latencyMs}ms
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                @{payment.fromHandle} → @{payment.toHandle} · Paid via {payment.method.toUpperCase()}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-zinc-400 hover:bg-white/10 hover:text-white transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Corridor Conversion Banner */}
        <div className="mt-5 rounded-2xl border border-fiber-500/20 bg-fiber-500/5 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-zinc-400">Sent</div>
              <div className="mt-0.5 text-lg font-extrabold text-white tabular-nums">
                {formatMoney(payment.sendAmountLocal, payment.fromCurrency, currencies)}
              </div>
            </div>
            <ArrowRight className="h-5 w-5 text-fiber-400 shrink-0" />
            <div className="text-right">
              <div className="text-[11px] uppercase tracking-wider text-zinc-400">Delivered</div>
              <div className="mt-0.5 text-lg font-extrabold text-fiber-400 tabular-nums">
                {formatMoney(payment.receiveAmountLocal, payment.toCurrency, currencies)}
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 text-xs">
            <span className="text-zinc-400">
              Fiber Fee: <strong className="text-white">${payment.kugoFeeUsd.toFixed(4)}</strong>
            </span>
            <span className="font-semibold text-fiber-400">
              Saved ${payment.savingsUsd.toFixed(2)} vs. Legacy Wire
            </span>
          </div>
        </div>

        {/* Payment Route */}
        <div className="mt-4 rounded-2xl border border-white/10 bg-black/40 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <Zap className="h-3.5 w-3.5 text-fiber-400" />
            Fiber Route ({payment.asset})
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
            {payment.routeHops.map((hop, idx) => (
              <React.Fragment key={hop}>
                <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-medium text-zinc-200">
                  {hop}
                </span>
                {idx < payment.routeHops.length - 1 && (
                  <ArrowRight className="h-3.5 w-3.5 text-fiber-400" />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Fiber Proof Fields */}
        <div className="mt-4 space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <ShieldCheck className="h-3.5 w-3.5 text-fiber-400" />
            Fiber Payment Proof ({payment.mode === 'live_fnn_rpc' ? 'Live Testnet Node' : 'Hosted Fiber Engine'})
          </div>
          {[
            { label: 'Channel ID', key: 'ch', val: payment.channelId },
            { label: 'Fiber Invoice', key: 'inv', val: payment.invoiceAddress },
            { label: 'Payment Hash (SHA-256)', key: 'hash', val: payment.paymentHash },
            { label: 'Delivery Proof Code (Preimage)', key: 'pre', val: payment.preimage },
          ].map((row) => (
            <div
              key={row.key}
              className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/40 px-3 py-2.5"
            >
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">{row.label}</div>
                <div className="font-mono text-xs text-zinc-200 truncate">{shortHash(row.val, 14, 10)}</div>
              </div>
              <button
                type="button"
                onClick={() => copyField(row.key, row.val)}
                className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-400 hover:text-white transition shrink-0"
              >
                {copiedKey === row.key ? (
                  <Check className="h-3.5 w-3.5 text-fiber-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-white py-3 text-sm font-bold text-black hover:bg-zinc-200 transition"
        >
          Done
        </button>
      </div>
    </div>
  );
};
