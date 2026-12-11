import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DifficultyLevel, ProviderConnectionStatus, ProviderName } from '@skillpilot/shared';
import { KeyRound, CheckCircle2, AlertCircle, Trash2, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';

interface UserProfile {
  id: string;
  full_name: string | null;
  preferred_difficulty: DifficultyLevel;
  preferred_theme: 'dark' | 'light';
}

const PROVIDER_META: Record<
  ProviderName,
  { label: string; description: string; placeholder: string }
> = {
  gemini: {
    label: 'Google Gemini API',
    description: 'Powers Zara AI teaching, research synthesis, dynamic practice, and video scripts.',
    placeholder: 'AIza...',
  },
  tavily: {
    label: 'Tavily Web Search',
    description: 'Provides real-time, source-backed web research with clickable citations.',
    placeholder: 'tvly-...',
  },
  veo: {
    label: 'Google Veo (Native Video)',
    description: 'Optional native generative AI video engine (requires Veo-enabled Gemini key/account).',
    placeholder: 'AIza...',
  },
  elevenlabs: {
    label: 'ElevenLabs Speech',
    description: 'Optional high-clarity voice narration for AI Video Studio and Voice Tutor.',
    placeholder: 'sk_...',
  },
};

export function SettingsPage() {
  const { user, accessToken } = useAuth();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [fullName, setFullName] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('beginner');
  const [providers, setProviders] = useState<ProviderConnectionStatus[]>([]);
  const [draftKeys, setDraftKeys] = useState<Partial<Record<ProviderName, string>>>({});
  const [busyProvider, setBusyProvider] = useState<ProviderName | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    Promise.all([
      apiFetch<UserProfile>('/profile', { accessToken }),
      apiFetch<ProviderConnectionStatus[]>('/settings/providers', { accessToken }),
    ])
      .then(([prof, provs]) => {
        setProfile(prof);
        setFullName(prof.full_name ?? '');
        setDifficulty(prof.preferred_difficulty);
        setProviders(provs);
      })
      .catch((err) => {
        setBanner({
          type: 'error',
          text: err instanceof Error ? err.message : 'Failed to load settings.',
        });
      });
  }, [accessToken]);

  if (!user || !accessToken) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900/70">
        <ShieldCheck className="mx-auto h-10 w-10 text-indigo-500" />
        <h1 className="mt-3 text-xl font-bold">Sign in to manage Settings & API Keys</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Your API keys are encrypted on the server and isolated to your account.
        </p>
        <Link
          to="/auth"
          className="mt-5 inline-flex rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          Sign In / Create Account
        </Link>
      </div>
    );
  }

  async function handleSaveProfile() {
    setSavingProfile(true);
    setBanner(null);
    try {
      const updated = await apiFetch<UserProfile>('/profile', {
        method: 'PATCH',
        accessToken,
        body: JSON.stringify({
          full_name: fullName.trim() || undefined,
          preferred_difficulty: difficulty,
        }),
      });
      setProfile(updated);
      setBanner({ type: 'success', text: 'Profile preferences saved.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save profile.',
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSaveProvider(provider: ProviderName) {
    const apiKey = draftKeys[provider]?.trim();
    if (!apiKey) return;
    setBusyProvider(provider);
    setBanner(null);
    try {
      const status = await apiFetch<ProviderConnectionStatus>(`/settings/providers/${provider}`, {
        method: 'PUT',
        accessToken,
        body: JSON.stringify({ apiKey }),
      });
      setProviders((prev) => prev.map((p) => (p.provider === provider ? status : p)));
      setDraftKeys((prev) => ({ ...prev, [provider]: '' }));
      setBanner({
        type: status.status === 'connected' ? 'success' : 'error',
        text: `${PROVIDER_META[provider].label}: ${status.message ?? status.status}`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save provider key.',
      });
    } finally {
      setBusyProvider(null);
    }
  }

  async function handleTestProvider(provider: ProviderName) {
    setBusyProvider(provider);
    setBanner(null);
    try {
      const status = await apiFetch<ProviderConnectionStatus>(
        `/settings/providers/${provider}/test`,
        {
          method: 'POST',
          accessToken,
        },
      );
      setProviders((prev) => prev.map((p) => (p.provider === provider ? status : p)));
      setBanner({
        type: status.status === 'connected' ? 'success' : 'error',
        text: `${PROVIDER_META[provider].label}: ${status.message ?? status.status}`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Connection test failed.',
      });
    } finally {
      setBusyProvider(null);
    }
  }

  async function handleDeleteProvider(provider: ProviderName) {
    setBusyProvider(provider);
    setBanner(null);
    try {
      await apiFetch(`/settings/providers/${provider}`, {
        method: 'DELETE',
        accessToken,
      });
      const refreshed = await apiFetch<ProviderConnectionStatus[]>('/settings/providers', {
        accessToken,
      });
      setProviders(refreshed);
      setBanner({
        type: 'success',
        text: `Removed your saved ${PROVIDER_META[provider].label} key.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to remove key.',
      });
    } finally {
      setBusyProvider(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Settings & API Connections</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Manage your learning profile and server-encrypted provider credentials. Keys are never
          stored in browser localStorage.
        </p>
      </div>

      {banner && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3 text-sm ${
            banner.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Learning Profile */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/70">
        <h2 className="text-base font-semibold">Learning Profile</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
              Display Name
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={profile?.full_name ?? 'Your name'}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
              Default Explanation Level
            </label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="beginner">Beginner-friendly</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>
        </div>
        <button
          type="button"
          onClick={handleSaveProfile}
          disabled={savingProfile}
          className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
        >
          {savingProfile ? 'Saving...' : 'Save Profile'}
        </button>
      </section>

      {/* API Connections */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold">AI & Media Provider Connections</h2>
        <div className="grid gap-4">
          {providers.map((item) => {
            const meta = PROVIDER_META[item.provider];
            const isBusy = busyProvider === item.provider;

            return (
              <div
                key={item.provider}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-indigo-500" />
                      <h3 className="text-sm font-semibold">{meta.label}</h3>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {meta.description}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      item.status === 'connected'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : item.status === 'missing'
                          ? 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {item.status === 'connected'
                      ? item.source === 'user'
                        ? 'Connected (Your Key)'
                        : 'Connected (Server)'
                      : item.status}
                  </span>
                </div>

                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="password"
                    autoComplete="off"
                    value={draftKeys[item.provider] ?? ''}
                    onChange={(e) =>
                      setDraftKeys((prev) => ({ ...prev, [item.provider]: e.target.value }))
                    }
                    placeholder={
                      item.source === 'user'
                        ? 'Enter new key to replace saved key'
                        : meta.placeholder
                    }
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    disabled={isBusy || !(draftKeys[item.provider]?.trim())}
                    onClick={() => handleSaveProvider(item.provider)}
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    Save & Test
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || !item.configured}
                    onClick={() => handleTestProvider(item.provider)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Test
                  </button>
                  {item.source === 'user' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDeleteProvider(item.provider)}
                      aria-label={`Remove ${meta.label} key`}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-500/30 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
