import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { HealthStatus } from '@skillpilot/shared';
import { Sparkles, Video, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';
import { fetchHealth } from '../../lib/api';
import { NAV_MODULES } from '../../lib/navigation';

export function DashboardPage() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((data) => {
        if (active) {
          setHealth(data);
          setHealthError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setHealthError(err instanceof Error ? err.message : 'Unable to reach backend API');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Hero */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/70 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              Phase 1 Foundation Active
            </span>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome to SkillPilotAI
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
              Your universal AI learning platform powered by Zara AI. Explore any subject, generate
              subject-aware educational or cinematic videos, and test your understanding with
              dynamic practice.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              to="/zara"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500"
            >
              <Sparkles className="h-4 w-4" />
              Open Zara AI
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/video-studio"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Video className="h-4 w-4" />
              Video Studio
            </Link>
          </div>
        </div>
      </section>

      {/* Live Backend & Provider Status */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/70">
        <h2 className="text-base font-semibold">System & Provider Connection Status</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Live status reported by the backend health endpoint (`/api/health`).
        </p>

        {loading ? (
          <div className="mt-4 text-sm text-slate-500">Checking backend health...</div>
        ) : healthError ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Backend unreachable: {healthError}</span>
          </div>
        ) : health ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Backend API', ok: health.status === 'ok' },
              { label: 'Supabase Auth & DB', ok: health.providers.supabaseConfigured },
              { label: 'Gemini AI', ok: health.providers.geminiConfigured },
              { label: 'Web Search (Tavily)', ok: health.providers.searchConfigured },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/60"
              >
                <span className="text-sm font-medium">{item.label}</span>
                {item.ok ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Ready
                  </span>
                ) : (
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Not configured
                  </span>
                )}
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* Module Roadmap Grid */}
      <section className="space-y-4">
        <div>
          <h2 className="text-base font-semibold">Platform Modules</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Modules are built and verified in phases. Unbuilt modules are clearly marked.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {NAV_MODULES.filter((m) => m.id !== 'dashboard').map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.id}
                to={mod.path}
                className="group rounded-xl border border-slate-200 bg-white p-4 transition hover:border-indigo-500/50 dark:border-slate-800 dark:bg-slate-900/70"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="rounded-lg bg-slate-100 p-2 text-indigo-600 dark:bg-slate-800 dark:text-indigo-400">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="text-sm font-semibold group-hover:text-indigo-500">
                      {mod.label}
                    </h3>
                  </div>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                    {mod.ready ? 'Active' : mod.phase}
                  </span>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {mod.description}
                </p>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
