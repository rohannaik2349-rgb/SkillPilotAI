import { useEffect, useState, type FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { FileText, Sparkles, Save, Trash2, Download, AlertCircle } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';

interface SavedNote {
  id: string;
  title: string;
  subject: string;
  content_markdown: string;
  tags: string[];
  updated_at: string;
}

export function NotesPage() {
  const { accessToken, user } = useAuth();
  const [notes, setNotes] = useState<SavedNote[]>([]);
  const [topic, setTopic] = useState('');
  const [sourceMaterial, setSourceMaterial] = useState('');
  const [activeNote, setActiveNote] = useState<{
    id?: string;
    title: string;
    subject: string;
    content_markdown: string;
  } | null>(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    apiFetch<SavedNote[]>('/learning/notes', { accessToken })
      .then(setNotes)
      .catch(() => {});
  }, [accessToken]);

  async function handleGenerate(e: FormEvent) {
    e.preventDefault();
    if (!topic.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const generated = await apiFetch<{
        title: string;
        subject: string;
        content_markdown: string;
      }>('/learning/notes/generate', {
        method: 'POST',
        accessToken,
        body: JSON.stringify({
          topic: topic.trim(),
          sourceMaterial: sourceMaterial.trim() || undefined,
        }),
      });
      setActiveNote(generated);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate notes.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    if (!activeNote || !accessToken) return;
    setError(null);
    try {
      if (activeNote.id) {
        const updated = await apiFetch<SavedNote>(`/learning/notes/${activeNote.id}`, {
          method: 'PATCH',
          accessToken,
          body: JSON.stringify({
            title: activeNote.title,
            content_markdown: activeNote.content_markdown,
          }),
        });
        setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
        setActiveNote(updated);
      } else {
        const created = await apiFetch<SavedNote>('/learning/notes', {
          method: 'POST',
          accessToken,
          body: JSON.stringify(activeNote),
        });
        setNotes((prev) => [created, ...prev]);
        setActiveNote(created);
      }
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save note.');
    }
  }

  async function handleDelete(id: string) {
    if (!accessToken) return;
    await apiFetch(`/learning/notes/${id}`, { method: 'DELETE', accessToken });
    setNotes((prev) => prev.filter((n) => n.id !== id));
    if (activeNote?.id === id) setActiveNote(null);
  }

  function handleExportMarkdown() {
    if (!activeNote) return;
    const blob = new Blob([activeNote.content_markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeNote.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-3">
      <div className="space-y-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <FileText className="h-6 w-6 text-indigo-500" />
            AI Notes & Summaries
          </h1>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Generate structured revision notes from any topic or pasted study material.
          </p>
        </div>

        <form
          onSubmit={handleGenerate}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70"
        >
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic (e.g. Human Heart, Thermodynamics)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <textarea
            rows={4}
            value={sourceMaterial}
            onChange={(e) => setSourceMaterial(e.target.value)}
            placeholder="Optional: paste lecture text or article excerpt to summarize..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="submit"
            disabled={loading || !topic.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'Generating...' : 'Generate Notes'}
          </button>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <h2 className="text-sm font-semibold">Saved Notes</h2>
          {!user ? (
            <p className="mt-2 text-xs text-slate-500">Sign in to save and manage notes.</p>
          ) : notes.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No saved notes yet.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {notes.map((n) => (
                <div
                  key={n.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNote(n);
                      setEditing(false);
                    }}
                    className="truncate text-left font-medium hover:text-indigo-500"
                  >
                    {n.title}
                  </button>
                  <button
                    type="button"
                    aria-label="Delete note"
                    onClick={() => void handleDelete(n.id)}
                    className="text-rose-500 hover:opacity-80"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="lg:col-span-2">
        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-600 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {activeNote ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
              <h2 className="text-lg font-bold">{activeNote.title}</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditing((v) => !v)}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {editing ? 'Preview' : 'Edit'}
                </button>
                {accessToken && (
                  <button
                    type="button"
                    onClick={() => void handleSave()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export .md
                </button>
              </div>
            </div>

            {editing ? (
              <textarea
                rows={18}
                value={activeNote.content_markdown}
                onChange={(e) =>
                  setActiveNote((prev) =>
                    prev ? { ...prev, content_markdown: e.target.value } : null,
                  )
                }
                className="mt-4 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            ) : (
              <div className="prose prose-sm mt-4 max-w-none dark:prose-invert">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {activeNote.content_markdown}
                </ReactMarkdown>
              </div>
            )}
          </div>
        ) : (
          <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-slate-300 text-sm text-slate-500 dark:border-slate-700">
            Generate new notes or select a saved note to view or edit.
          </div>
        )}
      </div>
    </div>
  );
}
