import React, { useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import type { CurrencyCode, CurrencyMeta, KugoUser } from '../lib/types';

interface OnboardingModalProps {
  open: boolean;
  onClose: () => void;
  currencies: CurrencyMeta[];
  quickAccounts: KugoUser[];
  activeHandle: string;
  onSwitchAccount: (handle: string) => void;
  onRegister: (payload: {
    handle: string;
    displayName: string;
    homeCurrency: CurrencyCode;
    city: string;
    role: 'personal' | 'merchant';
  }) => Promise<void>;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  onClose,
  currencies,
  quickAccounts,
  activeHandle,
  onSwitchAccount,
  onRegister,
}) => {
  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [homeCurrency, setHomeCurrency] = useState<CurrencyCode>('NGN');
  const [city, setCity] = useState('Lagos');
  const [role, setRole] = useState<'personal' | 'merchant'>('personal');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onRegister({ handle, displayName, homeCurrency, city, role });
      setHandle('');
      setDisplayName('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create @handle');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="glass-card w-full max-w-md rounded-3xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-fiber-500/15 text-fiber-400">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Universal Kugo Identity</h3>
              <p className="text-xs text-zinc-400">Switch corridor persona or claim a new @handle</p>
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

        {/* Instant persona switcher */}
        <div className="mt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Instant Demo Personas
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {quickAccounts.slice(0, 4).map((acc) => (
              <button
                key={acc.handle}
                type="button"
                onClick={() => {
                  onSwitchAccount(acc.handle);
                  onClose();
                }}
                className={`rounded-xl border p-2.5 text-left transition ${
                  acc.handle === activeHandle
                    ? 'border-fiber-500/60 bg-fiber-500/15'
                    : 'border-white/10 bg-white/5 hover:border-white/20'
                }`}
              >
                <div className="text-xs font-bold text-white">
                  {acc.flag} @{acc.handle}
                </div>
                <div className="text-[11px] text-zinc-400">
                  {acc.city} · {acc.homeCurrency}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Claim brand new handle */}
        <form onSubmit={submit} className="mt-5 space-y-3 border-t border-white/10 pt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Or Claim a New @handle (Gets $250 Testnet RUSD)
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] text-zinc-400">@handle</label>
              <input
                required
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="tunde_ng"
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-fiber-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400">Full Name</label>
              <input
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Tunde Adeyemi"
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-fiber-500/60 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] text-zinc-400">Home Currency</label>
              <select
                value={homeCurrency}
                onChange={(e) => setHomeCurrency(e.target.value as CurrencyCode)}
                className="mt-1 w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-2 text-xs text-white focus:border-fiber-500/60 focus:outline-none"
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] text-zinc-400">Account Type</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'personal' | 'merchant')}
                className="mt-1 w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-2 text-xs text-white focus:border-fiber-500/60 focus:outline-none"
              >
                <option value="personal">Personal Wallet</option>
                <option value="merchant">Merchant POS</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[11px] text-zinc-400">City</label>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Lagos / Jakarta / Nairobi"
              className="mt-1 w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-fiber-500/60 focus:outline-none"
            />
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-fiber-500 py-2.5 text-xs font-bold text-black hover:bg-fiber-400 transition disabled:opacity-50"
          >
            {saving ? 'Creating Fiber Identity…' : 'Claim @handle & Open Wallet'}
          </button>
        </form>
      </div>
    </div>
  );
};
