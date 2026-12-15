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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 text-slate-900 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-slate-900">Payment Sent &amp; Verified</h3>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-700">
                  {payment.latencyMs}ms
                </span>
              </div>
              <p className="text-xs text-slate-500">
                @{payment.fromHandle} → @{payment.toHandle} · Paid via {payment.method.toUpperCase()}
              </p>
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

        <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Sent</div>
              <div className="mt-0.5 text-lg font-black text-slate-900 tabular-nums">
                {formatMoney(payment.sendAmountLocal, payment.fromCurrency, currencies)}
              </div>
            </div>
            <ArrowRight className="h-5 w-5 text-amber-600 shrink-0" />
            <div className="text-right">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Delivered</div>
              <div className="mt-0.5 text-lg font-black text-emerald-600 tabular-nums">
                {formatMoney(payment.receiveAmountLocal, payment.toCurrency, currencies)}
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-amber-200/70 pt-2.5 text-xs">
            <span className="text-slate-600">
              Fiber Fee: <strong className="text-slate-900">${payment.kugoFeeUsd.toFixed(4)}</strong>
            </span>
            <span className="font-extrabold text-emerald-700">
              Saved ${payment.savingsUsd.toFixed(2)} vs. Legacy Wire
            </span>
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <Zap className="h-3.5 w-3.5 text-amber-500" />
            Fiber Route ({payment.asset})
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
            {payment.routeHops.map((hop, idx) => (
              <React.Fragment key={hop}>
                <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700">
                  {hop}
                </span>
                {idx < payment.routeHops.length - 1 && (
                  <ArrowRight className="h-3.5 w-3.5 text-amber-500" />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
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
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"
            >
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{row.label}</div>
                <div className="font-mono text-xs text-slate-800 truncate">{shortHash(row.val, 14, 10)}</div>
              </div>
              <button
                type="button"
                onClick={() => copyField(row.key, row.val)}
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-slate-900 transition shrink-0"
              >
                {copiedKey === row.key ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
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
          className="mt-5 w-full rounded-xl amber-pill-gradient py-3 text-sm font-extrabold text-slate-950 hover:opacity-95 transition"
        >
          Done
        </button>
      </div>
    </div>
  );
};
