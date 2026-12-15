import React, { useState } from 'react';
import { Bluetooth, Radio, Send, Sparkles, Store } from 'lucide-react';
import type { KugoUser } from '../lib/types';

interface NearbyRadarProps {
  peers: KugoUser[];
  onSelectPeer: (peer: KugoUser) => void;
}

const ORBIT_POSITIONS = [
  'top-[16%] left-[22%]',
  'top-[22%] right-[16%]',
  'bottom-[20%] left-[18%]',
  'bottom-[18%] right-[20%]',
];

export const NearbyRadar: React.FC<NearbyRadarProps> = ({ peers, onSelectPeer }) => {
  const [bleStatus, setBleStatus] = useState<string>('Proximity Radar Active · Ready for Tap');
  const [scanningBle, setScanningBle] = useState(false);

  const triggerWebBluetooth = async () => {
    setScanningBle(true);
    const nav = navigator as Navigator & {
      bluetooth?: { requestDevice: (opts: unknown) => Promise<{ name?: string }> };
    };
    if (!nav.bluetooth) {
      setBleStatus('Web Bluetooth unavailable in this browser — using Kugo Local Proximity Radar.');
      setTimeout(() => setScanningBle(false), 900);
      return;
    }
    try {
      const device = await nav.bluetooth.requestDevice({
        acceptAllDevices: true,
      });
      setBleStatus(`Paired Bluetooth beacon: ${device.name || 'Nearby Kugo Device'} — tap a peer below to pay.`);
    } catch {
      setBleStatus('Bluetooth picker closed — Kugo Proximity Radar stays live below.');
    } finally {
      setScanningBle(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-fiber-500/30 bg-fiber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-fiber-400">
              <Radio className="h-3 w-3 animate-pulse" />
              Nearby Tap Discovery
            </div>
            <h2 className="mt-2 text-xl font-bold text-white">Pay People & Merchants Around You</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Discover nearby Kugo users via Bluetooth or local proximity — no wallet addresses, no typing.
            </p>
          </div>
          <button
            type="button"
            onClick={triggerWebBluetooth}
            disabled={scanningBle}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-fiber-500/40 bg-fiber-500/15 px-4 py-2.5 text-xs font-bold text-fiber-400 hover:bg-fiber-500/25 transition shrink-0"
          >
            <Bluetooth className={`h-4 w-4 ${scanningBle ? 'animate-spin' : ''}`} />
            {scanningBle ? 'Scanning BLE…' : 'Scan Bluetooth'}
          </button>
        </div>

        {/* Animated Concentric Radar */}
        <div className="relative mx-auto mt-6 flex h-72 w-full max-w-md items-center justify-center overflow-hidden rounded-3xl border border-white/10 bg-[#050810]">
          <div className="absolute h-64 w-64 rounded-full border border-fiber-500/15" />
          <div className="absolute h-44 w-44 rounded-full border border-fiber-500/25" />
          <div className="absolute h-24 w-24 rounded-full border border-fiber-500/35" />
          <div
            className="animate-radar absolute h-64 w-64 rounded-full"
            style={{
              background:
                'conic-gradient(from 0deg, rgba(16,217,152,0.28) 0deg, rgba(16,217,152,0.0) 70deg, transparent 360deg)',
            }}
          />

          {/* Center self node */}
          <div className="relative z-10 flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-fiber-400 bg-surface-900 shadow-glow">
            <Sparkles className="h-5 w-5 text-fiber-400" />
            <span className="text-[9px] font-bold uppercase tracking-wider text-fiber-400">You</span>
          </div>

          {/* Orbiting nearby peers */}
          {peers.slice(0, 4).map((peer, idx) => (
            <button
              key={peer.handle}
              type="button"
              onClick={() => onSelectPeer(peer)}
              className={`group absolute z-20 flex flex-col items-center ${ORBIT_POSITIONS[idx % ORBIT_POSITIONS.length]}`}
            >
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br ${peer.avatarGradient} text-sm font-bold text-white ring-2 ring-white/20 group-hover:scale-110 group-hover:ring-fiber-400 transition shadow-lg`}
              >
                {peer.displayName.slice(0, 2).toUpperCase()}
              </div>
              <span className="mt-1 rounded-full bg-black/80 px-2 py-0.5 text-[10px] font-semibold text-white border border-white/10">
                @{peer.handle} · {peer.distanceMeters ?? 10}m
              </span>
            </button>
          ))}
        </div>

        <p className="mt-3 text-center text-xs text-zinc-400">{bleStatus}</p>
      </div>

      {/* Nearby Cards List */}
      <div className="grid gap-3 sm:grid-cols-2">
        {peers.map((peer) => (
          <button
            key={peer.handle}
            type="button"
            onClick={() => onSelectPeer(peer)}
            className="glass-card flex items-center justify-between rounded-2xl p-4 text-left hover:border-fiber-500/40 transition group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${peer.avatarGradient} text-sm font-bold text-white`}
              >
                {peer.displayName.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-sm text-white truncate">{peer.displayName}</span>
                  {peer.role === 'merchant' && (
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                      <Store className="h-2.5 w-2.5" /> POS
                    </span>
                  )}
                </div>
                <div className="text-xs text-zinc-400 truncate">
                  @{peer.handle} · {peer.flag} {peer.homeCurrency} · {peer.distanceMeters ?? 12}m away
                </div>
              </div>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-fiber-500/15 text-fiber-400 group-hover:bg-fiber-500 group-hover:text-black transition">
              <Send className="h-4 w-4" />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
