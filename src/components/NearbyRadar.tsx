import React, { useEffect, useState } from 'react';
import {
  Bluetooth,
  BluetoothOff,
  CheckCircle2,
  Info,
  QrCode,
  Radio,
  RefreshCw,
  Send,
  Sparkles,
  Store,
  Wifi,
} from 'lucide-react';
import type { KugoUser } from '../lib/types';

interface NearbyRadarProps {
  me: KugoUser;
  peers: KugoUser[];
  onSelectPeer: (peer: KugoUser) => void;
  onToggleVisibility: (enabled: boolean) => Promise<void>;
  onRefreshPeers: () => Promise<void>;
  onOpenQrScanner: () => void;
}

interface DiscoveredBleDevice {
  id: string;
  name: string;
  discoveredAt: string;
}

type BleNav = Navigator & {
  bluetooth?: {
    getAvailability?: () => Promise<boolean>;
    requestDevice: (opts: {
      acceptAllDevices?: boolean;
      optionalServices?: string[];
    }) => Promise<{ id: string; name?: string }>;
  };
};

const ORBIT_POSITIONS = [
  'top-[14%] left-[14%]',
  'top-[18%] right-[12%]',
  'bottom-[18%] left-[14%]',
  'bottom-[16%] right-[14%]',
];

export const NearbyRadar: React.FC<NearbyRadarProps> = ({
  me,
  peers,
  onSelectPeer,
  onToggleVisibility,
  onRefreshPeers,
  onOpenQrScanner,
}) => {
  const [bleDevices, setBleDevices] = useState<DiscoveredBleDevice[]>([]);
  const [hasScanned, setHasScanned] = useState(false);
  const [scanningBle, setScanningBle] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingVis, setTogglingVis] = useState(false);
  const [bleSupported, setBleSupported] = useState<boolean | null>(null);
  const [bleRadioAvailable, setBleRadioAvailable] = useState<boolean | null>(null);
  const [bleStatus, setBleStatus] = useState<string>(
    'Checking Bluetooth support on this device…'
  );

  useEffect(() => {
    let active = true;
    const checkBle = async () => {
      const nav = navigator as BleNav;
      if (!window.isSecureContext) {
        if (!active) return;
        setBleSupported(false);
        setBleStatus('Bluetooth requires HTTPS. Use Nearby Broadcast or QR Scan below.');
        return;
      }
      if (!nav.bluetooth) {
        if (!active) return;
        setBleSupported(false);
        setBleStatus(
          'This browser (e.g. iPhone Safari or Firefox) does not support Web Bluetooth. Use "Visible Nearby" or "Scan QR" below — works on every phone.'
        );
        return;
      }
      setBleSupported(true);
      try {
        if (typeof nav.bluetooth.getAvailability === 'function') {
          const avail = await nav.bluetooth.getAvailability();
          if (!active) return;
          setBleRadioAvailable(avail);
          setBleStatus(
            avail
              ? 'Bluetooth radio ready. Tap "Scan Bluetooth" to pair nearby BLE devices, or enable "Visible Nearby" so other etra users can tap your @handle.'
              : 'Device Bluetooth adapter appears off or unavailable. Turn on Bluetooth in system settings, or use "Visible Nearby" below.'
          );
        } else {
          if (!active) return;
          setBleRadioAvailable(true);
          setBleStatus('Bluetooth ready. Tap "Scan Bluetooth" to discover nearby BLE devices.');
        }
      } catch {
        if (!active) return;
        setBleRadioAvailable(null);
        setBleStatus('Tap "Scan Bluetooth" to check nearby BLE devices, or use "Visible Nearby" below.');
      }
    };
    checkBle();
    return () => {
      active = false;
    };
  }, []);

  const triggerWebBluetooth = async () => {
    setScanningBle(true);
    const nav = navigator as BleNav;
    if (!nav.bluetooth) {
      setBleStatus(
        'Web Bluetooth is not supported in this browser (use Chrome on Android/Desktop, or use "Visible Nearby" & QR Scan below).'
      );
      setScanningBle(false);
      return;
    }
    try {
      const device = await nav.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['generic_access', 'battery_service', 'device_information'],
      });
      setHasScanned(true);
      setBleDevices((prev) => {
        if (prev.some((d) => d.id === device.id)) return prev;
        return [
          {
            id: device.id,
            name: device.name || 'Nearby BLE Device',
            discoveredAt: new Date().toLocaleTimeString(),
          },
          ...prev,
        ];
      });
      setBleStatus(
        `Bluetooth device discovered: ${device.name || device.id}. Select a discoverable @handle below or scan their QR to settle over Fiber.`
      );
    } catch (err) {
      const domErr = err as { name?: string; message?: string };
      if (domErr?.name === 'NotFoundError') {
        setBleStatus(
          'No BLE peripheral selected (phones do not broadcast BLE to web browsers by default). Turn on "Visible Nearby" on both phones and tap Refresh Nearby below!'
        );
      } else if (domErr?.name === 'SecurityError' || domErr?.name === 'NotAllowedError') {
        setBleStatus(
          'Bluetooth permission was denied by your browser or OS. Allow Bluetooth access or use "Visible Nearby" / QR Scan below.'
        );
      } else {
        setBleStatus(
          'Bluetooth scan did not complete. Make sure Bluetooth is ON, or use "Visible Nearby" & QR Scan below.'
        );
      }
    } finally {
      setScanningBle(false);
    }
  };

  const handleToggle = async () => {
    setTogglingVis(true);
    try {
      await onToggleVisibility(!me.nearbyActive);
    } finally {
      setTogglingVis(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshPeers();
      setHasScanned(true);
    } finally {
      setRefreshing(false);
    }
  };

  const radarActive = scanningBle || hasScanned || me.nearbyActive || peers.length > 0;

  return (
    <div className="space-y-5">
      <div className="app-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
              <Radio className={`h-3 w-3 ${radarActive ? 'animate-pulse' : ''}`} />
              Nearby Discovery &amp; Web Bluetooth
            </div>
            <h2 className="mt-2 text-xl font-extrabold text-slate-900">Pay People Nearby</h2>
            <p className="mt-1 text-xs text-slate-500">
              Zero fake or pre-populated people. Discover opted-in etra users around you or scan local Bluetooth BLE hardware.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh Nearby
            </button>
            <button
              type="button"
              onClick={triggerWebBluetooth}
              disabled={scanningBle || bleSupported === false}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl amber-pill-gradient px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:opacity-95 transition shadow-sm disabled:opacity-50"
            >
              <Bluetooth className={`h-4 w-4 ${scanningBle ? 'animate-spin' : ''}`} />
              {scanningBle ? 'Scanning BLE…' : 'Scan Bluetooth'}
            </button>
          </div>
        </div>

        {/* 1-Tap Broadcast My Presence Nearby Bar */}
        <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/90 p-3.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                me.nearbyActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-500'
              }`}
            >
              {me.nearbyActive ? <CheckCircle2 className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900">
                {me.nearbyActive
                  ? `@${me.handle} is visible to nearby etra users`
                  : `Make @${me.handle} discoverable on Nearby Radar`}
              </div>
              <div className="text-[11px] text-slate-500">
                Turn this ON on both phones (iPhone or Android) so you can tap each other instantly without typing addresses.
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggle}
              disabled={togglingVis}
              className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                me.nearbyActive
                  ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              {togglingVis ? 'Updating…' : me.nearbyActive ? 'Visible: ON' : 'Turn ON Visibility'}
            </button>
            <button
              type="button"
              onClick={onOpenQrScanner}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
            >
              <QrCode className="h-3.5 w-3.5" /> Scan QR
            </button>
          </div>
        </div>

        {/* Radar (Renders ONLY real opted-in etra peers or real paired BLE devices!) */}
        <div className="relative mx-auto mt-5 flex h-64 sm:h-72 w-full max-w-md items-center justify-center overflow-hidden rounded-3xl border border-slate-200 bg-[#141311]">
          <div className="absolute h-60 w-60 rounded-full border border-amber-500/20" />
          <div className="absolute h-40 w-40 rounded-full border border-amber-500/30" />
          <div className="absolute h-20 w-20 rounded-full border border-amber-500/40" />

          {radarActive && (
            <div
              className="animate-radar absolute h-60 w-60 rounded-full"
              style={{
                background:
                  'conic-gradient(from 0deg, rgba(245,158,11,0.34) 0deg, rgba(245,158,11,0.0) 70deg, transparent 360deg)',
              }}
            />
          )}

          <div className="relative z-10 flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-amber-400 bg-zinc-900 shadow-lg">
            {radarActive ? (
              <Sparkles className="h-5 w-5 text-amber-400" />
            ) : (
              <BluetoothOff className="h-5 w-5 text-zinc-400" />
            )}
            <span className="text-[9px] font-bold uppercase tracking-wider text-amber-300">You</span>
          </div>

          {/* Real opted-in etra users orbiting on radar (clickable!) */}
          {peers.slice(0, 4).map((peer, idx) => (
            <button
              key={`peer-${peer.handle}`}
              type="button"
              onClick={() => onSelectPeer(peer)}
              className={`absolute z-20 flex flex-col items-center group ${ORBIT_POSITIONS[idx % ORBIT_POSITIONS.length]}`}
            >
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br ${peer.avatarGradient} text-xs font-black text-white ring-2 ring-amber-300 shadow-lg group-hover:scale-110 transition`}
              >
                {peer.displayName.slice(0, 2).toUpperCase()}
              </div>
              <span className="mt-1 max-w-[110px] truncate rounded-full bg-black/85 px-2.5 py-0.5 text-[10px] font-semibold text-white border border-amber-400/40">
                @{peer.handle}
              </span>
            </button>
          ))}

          {/* Real paired BLE hardware devices */}
          {peers.length === 0 &&
            bleDevices.slice(0, 4).map((dev, idx) => (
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

        <div className="mt-3 space-y-1.5 text-center">
          <p className="text-xs text-slate-600">
            {bleRadioAvailable === false && (
              <span className="font-bold text-amber-700 mr-1">[Bluetooth Off]</span>
            )}
            {bleStatus}
          </p>
          <p className="inline-flex items-center justify-center gap-1 text-[11px] text-slate-400">
            <Info className="h-3 w-3 shrink-0" />
            Bluetooth &amp; Nearby handle discovery only — payment settlement runs securely over HTTPS to Nervos Fiber.
          </p>
        </div>
      </div>

      {/* Real Paired Bluetooth Devices */}
      {bleDevices.length > 0 && (
        <div className="app-card rounded-3xl p-5 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Paired Bluetooth Hardware ({bleDevices.length})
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
                    <div className="text-[11px] text-slate-500">Detected at {dev.discoveredAt}</div>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 shrink-0">
                  BLE Active
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Real Opted-In etra Users Nearby */}
      <div className="app-card rounded-3xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Discoverable etra Users ({peers.length})
          </div>
          <span className="text-[11px] font-semibold text-slate-400">Tap any user to pay</span>
        </div>
        {peers.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-8 px-4 text-center text-xs text-slate-500">
            No other etra users have enabled Nearby Discovery yet. Ask your recipient to tap{' '}
            <strong className="text-slate-700">Turn ON Visibility</strong> on their Nearby screen, then tap{' '}
            <strong className="text-slate-700">Refresh Nearby</strong>.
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
