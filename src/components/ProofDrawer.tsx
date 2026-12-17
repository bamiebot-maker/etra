import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';
import type { CurrencyMeta, KugoPayment } from '../lib/types';
import { formatMoney, shortHash } from '../lib/format';
import { EtraLogo } from './EtraLogo';

interface ProofDrawerProps {
  payment: KugoPayment | null;
  currencies: Record<string, CurrencyMeta>;
  onClose: () => void;
}

function formatReceiptDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export const ProofDrawer: React.FC<ProofDrawerProps> = ({ payment, currencies, onClose }) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloadingPng, setDownloadingPng] = useState(false);

  if (!payment) return null;

  const sentFormatted = formatMoney(payment.sendAmountLocal, payment.fromCurrency, currencies);
  const receivedFormatted = formatMoney(payment.receiveAmountLocal, payment.toCurrency, currencies);
  const receiptTime = formatReceiptDate(payment.createdAt);
  const engineLabel =
    payment.mode === 'live_fnn_rpc'
      ? 'Live Fiber Testnet Node (fnn RPC)'
      : 'Hosted Fiber Engine (Testnet)';
  const effectiveRate =
    payment.sendAmountLocal > 0
      ? (payment.receiveAmountLocal / payment.sendAmountLocal).toFixed(
          payment.toCurrency === 'NGN' || payment.toCurrency === 'IDR' ? 2 : 4
        )
      : '1.00';

  const copyField = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // ignore
    }
  };

  const handleDownloadPng = () => {
    setDownloadingPng(true);
    try {
      const W = 920;
      const H = 1260;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Outer background
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(0, 0, W, H);

      // Receipt white card
      const pad = 44;
      const cardX = pad;
      const cardY = pad;
      const cardW = W - pad * 2;
      const cardH = H - pad * 2;

      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.12)';
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 10;
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();

      // Top dark header band
      ctx.save();
      drawRoundedRect(ctx, cardX, cardY, cardW, 180, 28);
      ctx.clip();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(cardX, cardY, cardW, 180);
      ctx.restore();
      // Square off bottom corners of header band
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(cardX, cardY + 140, cardW, 40);

      // Colorful etra wordmark
      const letters = [
        { ch: 'e', color: '#E53238' },
        { ch: 't', color: '#38BDF8' },
        { ch: 'r', color: '#F5AF02' },
        { ch: 'a', color: '#86B817' },
      ];
      ctx.font = '900 44px "Segoe UI", system-ui, sans-serif';
      let lx = cardX + 40;
      for (const item of letters) {
        ctx.fillStyle = item.color;
        ctx.fillText(item.ch, lx, cardY + 86);
        lx += ctx.measureText(item.ch).width - 1;
      }

      ctx.font = '600 16px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('OFFICIAL PAYMENT RECEIPT · NERVOS FIBER RAIL', cardX + 40, cardY + 122);

      // Settled pill badge on right of header
      drawRoundedRect(ctx, cardX + cardW - 210, cardY + 52, 170, 44, 22);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
      ctx.fill();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#34d399';
      ctx.textAlign = 'center';
      ctx.fillText(`✓ SETTLED · ${payment.latencyMs}ms`, cardX + cardW - 125, cardY + 79);
      ctx.textAlign = 'left';

      // Amount hero section
      let y = cardY + 230;
      ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#64748b';
      ctx.fillText('AMOUNT DELIVERED TO RECIPIENT', cardX + 40, y);

      y += 52;
      ctx.font = '900 46px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#059669';
      ctx.fillText(receivedFormatted, cardX + 40, y);

      y += 34;
      ctx.font = '600 18px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#334155';
      ctx.fillText(
        `Sent ${sentFormatted}  ·  Rate 1 ${payment.fromCurrency} ≈ ${effectiveRate} ${payment.toCurrency}`,
        cardX + 40,
        y
      );

      // Dashed receipt tear line
      y += 34;
      ctx.save();
      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cardX + 36, y);
      ctx.lineTo(cardX + cardW - 36, y);
      ctx.stroke();
      ctx.restore();

      // Ledger details table
      const rows: Array<[string, string]> = [
        ['Receipt Reference', payment.id.toUpperCase()],
        ['Date & Time', receiptTime],
        ['Sender', `@${payment.fromHandle}`],
        ['Recipient', `@${payment.toHandle}`],
        ['Payment Method', `${payment.method.toUpperCase()} · ${payment.asset}`],
        ['Network Fee', `$${payment.kugoFeeUsd.toFixed(4)} USD (Saved $${payment.savingsUsd.toFixed(2)} vs. wire)`],
        ['Settlement Mode', engineLabel],
        ['Memo / Note', payment.memo || '—'],
      ];

      y += 42;
      for (const [label, value] of rows) {
        ctx.font = '600 16px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#64748b';
        ctx.fillText(label, cardX + 40, y);

        ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'right';
        ctx.fillText(value.slice(0, 56), cardX + cardW - 40, y);
        ctx.textAlign = 'left';

        y += 18;
        ctx.strokeStyle = '#f1f5f9';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cardX + 40, y);
        ctx.lineTo(cardX + cardW - 40, y);
        ctx.stroke();
        y += 34;
      }

      // Cryptographic Proof box
      y += 10;
      drawRoundedRect(ctx, cardX + 36, y, cardW - 72, 240, 18);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = '800 14px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.fillText('CRYPTOGRAPHIC FIBER HTLC PROOF', cardX + 58, y + 34);

      const proofs: Array<[string, string]> = [
        ['Channel ID', payment.channelId],
        ['Fiber Invoice', payment.invoiceAddress],
        ['Payment Hash (SHA-256)', payment.paymentHash],
        ['Delivery Preimage', payment.preimage],
      ];
      let py = y + 66;
      for (const [k, v] of proofs) {
        ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#64748b';
        ctx.fillText(k.toUpperCase(), cardX + 58, py);
        ctx.font = '500 13px Consolas, monospace';
        ctx.fillStyle = '#1e293b';
        ctx.fillText(shortHash(v, 30, 18), cardX + 58, py + 18);
        py += 44;
      }

      // Footer line
      ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.textAlign = 'center';
      ctx.fillText(
        `Verified by etra · Route: ${payment.routeHops.join(' → ')}`,
        W / 2,
        cardY + cardH - 30
      );

      const link = document.createElement('a');
      link.download = `etra-receipt-${payment.id}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      setDownloadingPng(false);
    }
  };

  const handleDownloadPdf = () => {
    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>etra Payment Receipt — ${escapeHtml(payment.id.toUpperCase())}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      background: #ffffff;
      color: #0f172a;
      margin: 0;
      padding: 16px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .receipt {
      max-width: 680px;
      margin: 0 auto;
      border: 1px solid #cbd5e1;
      border-radius: 18px;
      overflow: hidden;
    }
    .header {
      background: #0f172a;
      color: #ffffff;
      padding: 24px 28px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .logo { font-size: 32px; font-weight: 900; letter-spacing: -0.04em; }
    .sub { font-size: 11px; color: #94a3b8; letter-spacing: 0.08em; text-transform: uppercase; margin-top: 4px; }
    .pill {
      background: rgba(16,185,129,0.18);
      border: 1px solid #34d399;
      color: #34d399;
      padding: 6px 14px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 800;
    }
    .body { padding: 24px 28px; }
    .amount-box {
      border-bottom: 2px dashed #cbd5e1;
      padding-bottom: 18px;
      margin-bottom: 18px;
    }
    .amount-label { font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.06em; }
    .amount-main { font-size: 34px; font-weight: 900; color: #059669; margin: 4px 0; }
    .amount-sub { font-size: 13px; color: #334155; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 13px; }
    td { padding: 9px 0; border-bottom: 1px solid #f1f5f9; }
    td.k { color: #64748b; font-weight: 600; }
    td.v { text-align: right; font-weight: 700; color: #0f172a; }
    .proof {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px 16px;
    }
    .proof-title { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 10px; }
    .proof-row { margin-bottom: 8px; }
    .proof-k { font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase; }
    .proof-v { font-family: Consolas, monospace; font-size: 11px; color: #0f172a; word-break: break-all; }
    .foot { text-align: center; font-size: 11px; color: #94a3b8; margin-top: 16px; }
  </style>
</head>
<body>
  <div class="receipt">
    <div class="header">
      <div>
        <div class="logo">
          <span style="color:#E53238">e</span><span style="color:#38BDF8">t</span><span style="color:#F5AF02">r</span><span style="color:#86B817">a</span>
        </div>
        <div class="sub">Official Payment Receipt · Nervos Fiber Rail</div>
      </div>
      <div class="pill">✓ SETTLED · ${payment.latencyMs}ms</div>
    </div>
    <div class="body">
      <div class="amount-box">
        <div class="amount-label">Amount Delivered to Recipient</div>
        <div class="amount-main">${escapeHtml(receivedFormatted)}</div>
        <div class="amount-sub">Sent <strong>${escapeHtml(sentFormatted)}</strong> · Rate 1 ${escapeHtml(payment.fromCurrency)} ≈ ${escapeHtml(effectiveRate)} ${escapeHtml(payment.toCurrency)}</div>
      </div>
      <table>
        <tr><td class="k">Receipt Reference</td><td class="v">${escapeHtml(payment.id.toUpperCase())}</td></tr>
        <tr><td class="k">Date &amp; Time</td><td class="v">${escapeHtml(receiptTime)}</td></tr>
        <tr><td class="k">Sender</td><td class="v">@${escapeHtml(payment.fromHandle)}</td></tr>
        <tr><td class="k">Recipient</td><td class="v">@${escapeHtml(payment.toHandle)}</td></tr>
        <tr><td class="k">Payment Method</td><td class="v">${escapeHtml(payment.method.toUpperCase())} · ${escapeHtml(payment.asset)}</td></tr>
        <tr><td class="k">Fiber Fee</td><td class="v">$${payment.kugoFeeUsd.toFixed(4)} USD (Saved $${payment.savingsUsd.toFixed(2)} vs. wire)</td></tr>
        <tr><td class="k">Settlement Mode</td><td class="v">${escapeHtml(engineLabel)}</td></tr>
        <tr><td class="k">Memo</td><td class="v">${escapeHtml(payment.memo || '—')}</td></tr>
        <tr><td class="k">Route</td><td class="v">${escapeHtml(payment.routeHops.join(' → '))}</td></tr>
      </table>
      <div class="proof">
        <div class="proof-title">Cryptographic Fiber HTLC Proof</div>
        <div class="proof-row"><div class="proof-k">Channel ID</div><div class="proof-v">${escapeHtml(payment.channelId)}</div></div>
        <div class="proof-row"><div class="proof-k">Fiber Invoice</div><div class="proof-v">${escapeHtml(payment.invoiceAddress)}</div></div>
        <div class="proof-row"><div class="proof-k">Payment Hash (SHA-256)</div><div class="proof-v">${escapeHtml(payment.paymentHash)}</div></div>
        <div class="proof-row"><div class="proof-k">Delivery Preimage</div><div class="proof-v">${escapeHtml(payment.preimage)}</div></div>
      </div>
      <div class="foot">Generated by etra · Keep this receipt for your payment verification records.</div>
    </div>
  </div>
  <script>window.onload = function() { window.focus(); window.print(); };</script>
</body>
</html>`;
    const win = window.open('', '_blank', 'width=820,height=980');
    if (!win) {
      // Fallback if popups are blocked: download printable HTML receipt
      const blob = new Blob([html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `etra-receipt-${payment.id}.html`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl max-h-[92vh] overflow-y-auto">
        {/* Authentic Dark Fintech Receipt Header */}
        <div className="bg-slate-950 px-5 py-5 sm:px-6 text-white rounded-t-3xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <EtraLogo size="sm" />
              <div className="mt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                Official Payment Receipt
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-extrabold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                SETTLED · {payment.latencyMs}ms
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close receipt"
                className="rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="mt-5 flex items-end justify-between gap-3 border-t border-white/10 pt-4">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Delivered to @{payment.toHandle}
              </div>
              <div className="mt-0.5 text-2xl sm:text-3xl font-black text-emerald-400 tabular-nums">
                {receivedFormatted}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Sent</div>
              <div className="mt-0.5 text-sm font-extrabold text-white tabular-nums">{sentFormatted}</div>
              <div className="text-[11px] text-amber-300 font-semibold">
                Saved ${payment.savingsUsd.toFixed(2)} vs. wire
              </div>
            </div>
          </div>
        </div>

        {/* Receipt Body */}
        <div className="p-5 sm:p-6 space-y-5">
          {/* Structured Ledger Rows */}
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white px-4 text-xs">
            {[
              { label: 'Receipt Ref', value: payment.id.toUpperCase(), mono: true },
              { label: 'Date & Time', value: receiptTime },
              { label: 'From', value: `@${payment.fromHandle}` },
              { label: 'To', value: `@${payment.toHandle}` },
              {
                label: 'Exchange Rate',
                value: `1 ${payment.fromCurrency} ≈ ${effectiveRate} ${payment.toCurrency}`,
              },
              {
                label: 'Fiber Network Fee',
                value: `$${payment.kugoFeeUsd.toFixed(4)} USD (${payment.asset})`,
              },
              { label: 'Payment Method', value: payment.method.toUpperCase() },
              { label: 'Settlement Mode', value: engineLabel },
              { label: 'Memo', value: payment.memo || '—' },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-3 py-2.5">
                <span className="font-semibold text-slate-500 shrink-0">{row.label}</span>
                <span
                  className={`text-right font-bold text-slate-900 break-all ${
                    row.mono ? 'font-mono text-[11px]' : ''
                  }`}
                >
                  {row.value}
                </span>
              </div>
            ))}
          </div>

          {/* Perforated Divider */}
          <div className="border-t-2 border-dashed border-slate-200" />

          {/* Fiber Route */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <Zap className="h-3.5 w-3.5 text-amber-500" />
              Fiber Payment Route
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
              {payment.routeHops.map((hop, idx) => (
                <React.Fragment key={`${hop}-${idx}`}>
                  <span className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-700">
                    {hop}
                  </span>
                  {idx < payment.routeHops.length - 1 && (
                    <ArrowRight className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* Cryptographic Proof Hashes */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Cryptographic Verification Proof
            </div>
            {[
              { label: 'Channel ID', key: 'ch', val: payment.channelId },
              { label: 'Fiber Invoice', key: 'inv', val: payment.invoiceAddress },
              { label: 'Payment Hash (SHA-256)', key: 'hash', val: payment.paymentHash },
              { label: 'Delivery Preimage', key: 'pre', val: payment.preimage },
            ].map((row) => (
              <div
                key={row.key}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {row.label}
                  </div>
                  <div className="font-mono text-xs text-slate-800 truncate">{shortHash(row.val, 16, 10)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => copyField(row.key, row.val)}
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-slate-900 transition shrink-0"
                  title={`Copy ${row.label}`}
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

          {/* Download Receipt Actions (PNG + PDF) */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloadingPng}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-2.5 px-3 text-xs font-extrabold text-slate-900 hover:bg-slate-50 transition"
            >
              <Download className="h-4 w-4 text-amber-600" />
              {downloadingPng ? 'Saving PNG…' : 'Download PNG'}
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 px-3 text-xs font-extrabold text-white hover:bg-slate-800 transition"
            >
              <FileText className="h-4 w-4 text-amber-400" />
              Download PDF
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl amber-pill-gradient py-3 text-sm font-extrabold text-slate-950 hover:opacity-95 transition"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
