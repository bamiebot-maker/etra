import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download } from 'lucide-react';

interface QrCardProps {
  value: string;
  title: string;
  subtitle?: string;
  badge?: string;
  badgeTone?: 'amber' | 'emerald';
}

export const QrCard: React.FC<QrCardProps> = ({
  value,
  title,
  subtitle,
  badge,
  badgeTone = 'amber',
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: 280,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value]);

  const copyPayload = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="app-card rounded-3xl p-6 flex flex-col items-center text-center">
      {badge && (
        <span
          className={`mb-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
            badgeTone === 'emerald'
              ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border border-amber-200 bg-amber-50 text-amber-700'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full animate-pulse ${
              badgeTone === 'emerald' ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
          {badge}
        </span>
      )}
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        {dataUrl ? (
          <img src={dataUrl} alt={title} className="h-48 w-48 sm:h-52 sm:w-52 rounded-lg" />
        ) : (
          <div className="h-48 w-48 sm:h-52 sm:w-52 animate-pulse rounded-lg bg-slate-100" />
        )}
      </div>
      <div className="mt-4">
        <div className="text-base font-extrabold text-slate-900">{title}</div>
        {subtitle && <div className="mt-0.5 text-xs text-slate-500">{subtitle}</div>}
      </div>
      <div className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-600 truncate">
        {value}
      </div>
      <div className="mt-3 flex w-full gap-2">
        <button
          type="button"
          onClick={copyPayload}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied' : 'Copy Code'}
        </button>
        {dataUrl && (
          <a
            href={dataUrl}
            download={`${title.replace(/[^a-z0-9]/gi, '-').toLowerCase()}-qr.png`}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl amber-pill-gradient px-3.5 py-2.5 text-xs font-bold text-slate-950 hover:opacity-95 transition"
          >
            <Download className="h-3.5 w-3.5" />
            Save PNG
          </a>
        )}
      </div>
    </div>
  );
};
