import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download } from 'lucide-react';

interface QrCardProps {
  value: string;
  title: string;
  subtitle?: string;
  badge?: string;
}

export const QrCard: React.FC<QrCardProps> = ({ value, title, subtitle, badge }) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: 280,
      margin: 2,
      color: {
        dark: '#06080d',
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
    <div className="glass-card rounded-2xl p-5 flex flex-col items-center text-center">
      {badge && (
        <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-fiber-500/30 bg-fiber-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-fiber-400">
          <span className="h-1.5 w-1.5 rounded-full bg-fiber-400 animate-pulse" />
          {badge}
        </span>
      )}
      <div className="rounded-2xl bg-white p-3.5 shadow-glow">
        {dataUrl ? (
          <img src={dataUrl} alt={title} className="h-48 w-48 sm:h-52 sm:w-52 rounded-lg" />
        ) : (
          <div className="h-48 w-48 sm:h-52 sm:w-52 animate-pulse rounded-lg bg-zinc-200" />
        )}
      </div>
      <div className="mt-4">
        <div className="text-base font-bold text-white">{title}</div>
        {subtitle && <div className="mt-0.5 text-xs text-zinc-400">{subtitle}</div>}
      </div>
      <div className="mt-3 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-[11px] text-zinc-300 truncate">
        {value}
      </div>
      <div className="mt-3 flex w-full gap-2">
        <button
          type="button"
          onClick={copyPayload}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 transition"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-fiber-400" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied' : 'Copy Code'}
        </button>
        {dataUrl && (
          <a
            href={dataUrl}
            download={`${title.replace(/[^a-z0-9]/gi, '-').toLowerCase()}-qr.png`}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-fiber-500/30 bg-fiber-500/15 px-3 py-2 text-xs font-semibold text-fiber-400 hover:bg-fiber-500/25 transition"
          >
            <Download className="h-3.5 w-3.5" />
            Save PNG
          </a>
        )}
      </div>
    </div>
  );
};
