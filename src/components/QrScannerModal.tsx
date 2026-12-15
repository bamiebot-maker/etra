import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, QrCode, Upload, X, Zap } from 'lucide-react';
import { parseKugoQr, type ParsedKugoQr } from '../lib/format';

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDecoded: (parsed: ParsedKugoQr) => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({ open, onClose, onDecoded }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [statusMsg, setStatusMsg] = useState('Align any Kugo QR or Fiber invoice inside the frame');

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let active = true;

    const startCamera = async () => {
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera API unavailable in this browser. Paste a Kugo URI, upload a QR PNG, or tap a sample QR below.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const tick = () => {
          if (!active) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height);
              if (code?.data) {
                const parsed = parseKugoQr(code.data);
                if (parsed) {
                  onDecoded(parsed);
                  onClose();
                  return;
                }
              }
            }
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch {
        setCameraError('Camera permission denied or no camera detected. Use instant QR upload or sample scan below.');
      }
    };

    startCamera();

    return () => {
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [open, onClose, onDecoded]);

  if (!open) return null;

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(data.data, data.width, data.height);
      if (code?.data) {
        const parsed = parseKugoQr(code.data);
        if (parsed) {
          onDecoded(parsed);
          onClose();
          return;
        }
      }
      setStatusMsg('Could not read a Kugo QR from that image.');
    };
    img.src = URL.createObjectURL(file);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseKugoQr(manualInput);
    if (!parsed) {
      setStatusMsg('Enter a valid kugo://pay/@handle URI, @handle, or fibt1... invoice.');
      return;
    }
    onDecoded(parsed);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="glass-card w-full max-w-md rounded-3xl p-5 text-left">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-fiber-500/15 text-fiber-400">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Scan Kugo QR</h3>
              <p className="text-xs text-zinc-400">Pay @handles or Fiber invoices in &lt;60ms</p>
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

        <div className="relative mt-4 overflow-hidden rounded-2xl border border-white/10 bg-black aspect-[4/3] flex items-center justify-center">
          {!cameraError ? (
            <>
              <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
              <canvas ref={canvasRef} className="hidden" />
              <div className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-fiber-400/70 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
            </>
          ) : (
            <div className="p-5 text-center">
              <Camera className="mx-auto h-8 w-8 text-zinc-500" />
              <p className="mt-2 text-xs text-zinc-400 leading-relaxed">{cameraError}</p>
            </div>
          )}
        </div>

        <p className="mt-2.5 text-center text-xs text-zinc-400">{statusMsg}</p>

        {/* Instant demo QR presets for judges on desktop */}
        <div className="mt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Quick Test Merchant QRs
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onDecoded({
                  handle: 'kopi_senja',
                  amount: 120000,
                  currency: 'IDR',
                  memo: '2x Kopi Susu Gula Aren · Jakarta',
                });
                onClose();
              }}
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left text-xs hover:border-fiber-500/40 hover:bg-fiber-500/10 transition"
            >
              <Zap className="h-3.5 w-3.5 shrink-0 text-fiber-400" />
              <div>
                <div className="font-semibold text-white">🇮🇩 @kopi_senja</div>
                <div className="text-[11px] text-zinc-400">Rp 120,000 POS</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                onDecoded({
                  handle: 'zuri_cafe',
                  amount: 12500,
                  currency: 'NGN',
                  memo: 'Day Pass + Espresso · Lagos',
                });
                onClose();
              }}
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left text-xs hover:border-fiber-500/40 hover:bg-fiber-500/10 transition"
            >
              <Zap className="h-3.5 w-3.5 shrink-0 text-fiber-400" />
              <div>
                <div className="font-semibold text-white">🇳🇬 @zuri_cafe</div>
                <div className="text-[11px] text-zinc-400">₦12,500 POS</div>
              </div>
            </button>
          </div>
        </div>

        <form onSubmit={handleManualSubmit} className="mt-4 flex gap-2">
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Paste kugo://pay/@budi or fibt1..."
            className="flex-1 rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-fiber-500/60 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl bg-fiber-500 px-3.5 py-2 text-xs font-bold text-black hover:bg-fiber-400 transition"
          >
            Decode
          </button>
        </form>

        <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 py-2.5 text-xs font-medium text-zinc-300 hover:border-fiber-500/40 hover:text-white transition">
          <Upload className="h-3.5 w-3.5 text-fiber-400" />
          Upload QR Image (PNG / JPG)
          <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
        </label>
      </div>
    </div>
  );
};
