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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Your Kugo Account</h3>
              <p className="text-xs text-slate-500">Switch account or create a new @handle</p>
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

        <div className="mt-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Quick Switch Accounts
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
                    ? 'border-amber-400 bg-amber-50'
                    : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-bold text-slate-900">
                  {acc.flag} @{acc.handle}
                </div>
                <div className="text-[11px] text-slate-500">
                  {acc.city} · {acc.homeCurrency}
                </div>
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={submit} className="mt-5 space-y-3 border-t border-slate-200 pt-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Or Create a New @handle (Starts with $250 Test RUSD)
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] font-semibold text-slate-600">@handle</label>
              <input
                required
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="tunde_ng"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-amber-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Full Name</label>
              <input
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Tunde Adeyemi"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Home Currency</label>
              <select
                value={homeCurrency}
                onChange={(e) => setHomeCurrency(e.target.value as CurrencyCode)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-amber-400 focus:outline-none"
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Account Type</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'personal' | 'merchant')}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-amber-400 focus:outline-none"
              >
                <option value="personal">Personal Wallet</option>
                <option value="merchant">Merchant POS</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-600">City</label>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Lagos / Jakarta / Nairobi"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-amber-400 focus:outline-none"
            />
          </div>

          {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl amber-pill-gradient py-2.5 text-xs font-extrabold text-slate-950 hover:opacity-95 transition disabled:opacity-50"
          >
            {saving ? 'Creating Account…' : 'Create @handle & Open Wallet'}
          </button>
        </form>
      </div>
    </div>
  );
};
