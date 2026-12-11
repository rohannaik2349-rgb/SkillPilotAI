import { useEffect, useState, type FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Briefcase, Sparkles, Plus, Trash2, AlertCircle } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';

interface PlacementApplication {
  id: string;
  company_name: string;
  role_title: string;
  status: 'planned' | 'applied' | 'interviewing' | 'offer' | 'rejected';
  deadline: string | null;
  notes: string | null;
}

export function CareerPage() {
  const { user, accessToken } = useAuth();
  const [targetRole, setTargetRole] = useState('');
  const [focusArea, setFocusArea] = useState<'roadmap' | 'interview_prep' | 'resume_tips' | 'aptitude'>('roadmap');
  const [guidance, setGuidance] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [applications, setApplications] = useState<PlacementApplication[]>([]);
  const [companyName, setCompanyName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');

  useEffect(() => {
    if (!accessToken) return;
    apiFetch<PlacementApplication[]>('/modules/career/applications', { accessToken })
      .then(setApplications)
      .catch(() => {});
  }, [accessToken]);

  async function handleGuidance(e: FormEvent) {
    e.preventDefault();
    if (!targetRole.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ markdown: string }>('/modules/career/guidance', {
        method: 'POST',
        accessToken,
        body: JSON.stringify({ targetRole: targetRole.trim(), focusArea }),
      });
      setGuidance(data.markdown);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate career guidance.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAddApp(e: FormEvent) {
    e.preventDefault();
    if (!accessToken || !companyName.trim() || !roleTitle.trim()) return;
    const created = await apiFetch<PlacementApplication>('/modules/career/applications', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({
        company_name: companyName.trim(),
        role_title: roleTitle.trim(),
      }),
    });
    setApplications((prev) => [created, ...prev]);
    setCompanyName('');
    setRoleTitle('');
  }

  async function handleStatusChange(id: string, status: PlacementApplication['status']) {
    if (!accessToken) return;
    const updated = await apiFetch<PlacementApplication>(`/modules/career/applications/${id}`, {
      method: 'PATCH',
      accessToken,
      body: JSON.stringify({ status }),
    });
    setApplications((prev) => prev.map((a) => (a.id === id ? updated : a)));
  }

  async function handleDeleteApp(id: string) {
    if (!accessToken) return;
    await apiFetch(`/modules/career/applications/${id}`, { method: 'DELETE', accessToken });
    setApplications((prev) => prev.filter((a) => a.id !== id));
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Briefcase className="h-6 w-6 text-indigo-500" />
          Career & Placement Preparation
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Skill roadmaps, interview preparation, and personal placement tracking.
        </p>
      </div>

      {/* AI Guidance */}
      <section className="space-y-4">
        <form
          onSubmit={handleGuidance}
          className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 sm:flex-row"
        >
          <input
            type="text"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="Target role (e.g. Backend Engineer, Data Analyst, Product Manager)"
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <select
            value={focusArea}
            onChange={(e) => setFocusArea(e.target.value as typeof focusArea)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="roadmap">Skill Roadmap</option>
            <option value="interview_prep">Interview Prep</option>
            <option value="resume_tips">Resume Tips</option>
            <option value="aptitude">Aptitude Practice</option>
          </select>
          <button
            type="submit"
            disabled={loading || !targetRole.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'Generating...' : 'Generate Plan'}
          </button>
        </form>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-600 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {guidance && (
          <div className="prose prose-sm max-w-none rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/70 dark:prose-invert">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{guidance}</ReactMarkdown>
          </div>
        )}
      </section>

      {/* Personal Placement Tracker */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
        <h2 className="text-base font-bold">Placement Application Tracker</h2>
        {!user ? (
          <p className="text-xs text-slate-500">
            Sign in to track your personal company applications and interview rounds.
          </p>
        ) : (
          <>
            <form onSubmit={handleAddApp} className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Company name"
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                type="text"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="Role title"
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                <Plus className="h-4 w-4" />
                Add Application
              </button>
            </form>

            <div className="space-y-2">
              {applications.map((app) => (
                <div
                  key={app.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm dark:border-slate-800"
                >
                  <div>
                    <span className="font-semibold">{app.company_name}</span> —{' '}
                    <span className="text-slate-500">{app.role_title}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={app.status}
                      onChange={(e) =>
                        void handleStatusChange(
                          app.id,
                          e.target.value as PlacementApplication['status'],
                        )
                      }
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="planned">Planned</option>
                      <option value="applied">Applied</option>
                      <option value="interviewing">Interviewing</option>
                      <option value="offer">Offer</option>
                      <option value="rejected">Rejected</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => void handleDeleteApp(app.id)}
                      className="text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
