import React, { useState } from 'react';
import { Bluetooth, BluetoothOff, Radio, Send, Sparkles, Store } from 'lucide-react';
import type { KugoUser } from '../lib/types';

interface NearbyRadarProps {
  peers: KugoUser[];
  onSelectPeer: (peer: KugoUser) => void;
}

interface DiscoveredBleDevice {
  id: string;
  name: string;
  discoveredAt: string;
}

const ORBIT_POSITIONS = [
  'top-[16%] left-[20%]',
  'top-[22%] right-[15%]',
  'bottom-[20%] left-[17%]',
  'bottom-[18%] right-[19%]',
];

export const NearbyRadar: React.FC<NearbyRadarProps> = ({ peers, onSelectPeer }) => {
  const [bleDevices, setBleDevices] = useState<DiscoveredBleDevice[]>([]);
  const [hasScanned, setHasScanned] = useState(false);
  const [scanningBle, setScanningBle] = useState(false);
  const [bleStatus, setBleStatus] = useState<string>(
    'Bluetooth scanner is idle. Turn on device Bluetooth and tap "Scan Bluetooth" to discover real nearby devices.'
  );

  const triggerWebBluetooth = async () => {
    setScanningBle(true);
    const nav = navigator as Navigator & {
      bluetooth?: { requestDevice: (opts: unknown) => Promise<{ id: string; name?: string }> };
    };
    if (!nav.bluetooth) {
      setBleStatus(
        'Web Bluetooth is not supported in this browser (use Chrome, Edge, or Brave with Bluetooth enabled).'
      );
      setScanningBle(false);
      return;
    }
    try {
      const device = await nav.bluetooth.requestDevice({ acceptAllDevices: true });
      setHasScanned(true);
      setBleDevices((prev) => {
        if (prev.some((d) => d.id === device.id)) return prev;
        return [
          {
            id: device.id,
            name: device.name || 'Unnamed Bluetooth Device',
            discoveredAt: new Date().toLocaleTimeString(),
          },
          ...prev,
        ];
      });
      setBleStatus(`Bluetooth device paired: ${device.name || device.id}.`);
    } catch {
      setBleStatus('Bluetooth scan cancelled or Bluetooth is turned off on your device.');
    } finally {
      setScanningBle(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="app-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
              <Radio className={`h-3 w-3 ${scanningBle ? 'animate-pulse' : ''}`} />
              Real Hardware Bluetooth Scan
            </div>
            <h2 className="mt-2 text-xl font-extrabold text-slate-900">Pay People Nearby</h2>
            <p className="mt-1 text-xs text-slate-500">
              Uses your device&apos;s real Bluetooth radio — zero fake or pre-populated people when Bluetooth is off.
            </p>
          </div>
          <button
            type="button"
            onClick={triggerWebBluetooth}
            disabled={scanningBle}
            className="inline-flex items-center justify-center gap-2 rounded-xl amber-pill-gradient px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:opacity-95 transition shrink-0 shadow-sm"
          >
            <Bluetooth className={`h-4 w-4 ${scanningBle ? 'animate-spin' : ''}`} />
            {scanningBle ? 'Scanning Bluetooth…' : 'Scan Bluetooth'}
          </button>
        </div>

        {/* Radar (Only sweeps & shows real paired devices or opted-in etra peers!) */}
        <div className="relative mx-auto mt-6 flex h-64 sm:h-72 w-full max-w-md items-center justify-center overflow-hidden rounded-3xl border border-slate-200 bg-[#141311]">
          <div className="absolute h-60 w-60 rounded-full border border-amber-500/20" />
          <div className="absolute h-40 w-40 rounded-full border border-amber-500/30" />
          <div className="absolute h-20 w-20 rounded-full border border-amber-500/40" />

          {(scanningBle || hasScanned) && (
            <div
              className="animate-radar absolute h-60 w-60 rounded-full"
              style={{
                background:
                  'conic-gradient(from 0deg, rgba(245,158,11,0.34) 0deg, rgba(245,158,11,0.0) 70deg, transparent 360deg)',
              }}
            />
          )}

          <div className="relative z-10 flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-amber-400 bg-zinc-900 shadow-lg">
            {hasScanned || scanningBle ? (
              <Sparkles className="h-5 w-5 text-amber-400" />
            ) : (
              <BluetoothOff className="h-5 w-5 text-zinc-400" />
            )}
            <span className="text-[9px] font-bold uppercase tracking-wider text-amber-300">You</span>
          </div>

          {bleDevices.slice(0, 4).map((dev, idx) => (
            <div
              key={dev.id}
              className={`absolute z-20 flex flex-col items-center ${ORBIT_POSITIONS[idx % ORBIT_POSITIONS.length]}`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500 text-xs font-black text-slate-950 ring-2 ring-white/30 shadow-lg">
                <Bluetooth className="h-4 w-4" />
              </div>
              <span className="mt-1 max-w-[110px] truncate rounded-full bg-black/85 px-2.5 py-0.5 text-[10px] font-semibold text-white border border-white/15">
                {dev.name}
              </span>
            </div>
          ))}
        </div>

        <p className="mt-3 text-center text-xs text-slate-500">{bleStatus}</p>
      </div>

      {/* Real Paired Bluetooth Devices */}
      {bleDevices.length > 0 && (
        <div className="app-card rounded-3xl p-5 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Paired Bluetooth Devices ({bleDevices.length})
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {bleDevices.map((dev) => (
              <div
                key={dev.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600">
                    <Bluetooth className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">{dev.name}</div>
                    <div className="text-[11px] text-slate-500">Paired at {dev.discoveredAt}</div>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 shrink-0">
                  Detected
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Real Opted-In etra Users Nearby */}
      <div className="app-card rounded-3xl p-5 space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Discoverable etra Users ({peers.length})
        </div>
        {peers.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-8 px-4 text-center text-xs text-slate-500">
            No other etra users have enabled Nearby Discovery yet. Turn on &ldquo;Visible Nearby&rdquo; in{' '}
            <strong className="text-slate-700">My Profile</strong> to make your handle discoverable.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {peers.map((peer) => (
              <button
                key={peer.handle}
                type="button"
                onClick={() => onSelectPeer(peer)}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-amber-400 transition group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {peer.avatarUrl ? (
                    <img
                      src={peer.avatarUrl}
                      alt={peer.displayName}
                      className="h-11 w-11 shrink-0 rounded-2xl object-cover border border-slate-200"
                    />
                  ) : (
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${peer.avatarGradient} text-sm font-bold text-white`}
                    >
                      {peer.displayName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-sm text-slate-900 truncate">{peer.displayName}</span>
                      {peer.role === 'merchant' && (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                          <Store className="h-2.5 w-2.5" /> Shop
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      @{peer.handle} · {peer.flag} {peer.homeCurrency}
                    </div>
                  </div>
                </div>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 group-hover:bg-amber-500 group-hover:text-slate-950 transition">
                  <Send className="h-4 w-4" />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
