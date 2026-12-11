import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { DifficultyLevel } from '@skillpilot/shared';
import { BookOpen, Sparkles, AlertCircle, Target, Video, BookmarkPlus, Check } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';

interface LessonData {
  title: string;
  subject: string;
  domain: string;
  overview: string;
  analogy: string;
  sections: Array<{
    heading: string;
    explanation: string;
    keyPoint: string;
    codeExample?: string;
    formula?: string;
  }>;
  recapBullets: string[];
  checkQuestion: string;
}

export function LearnAnythingPage() {
  const { accessToken } = useAuth();
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('beginner');
  const [lesson, setLesson] = useState<LessonData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState(false);

  async function handleGenerate(e: FormEvent) {
    e.preventDefault();
    if (!topic.trim()) return;
    setLoading(true);
    setError(null);
    setSavedNote(false);
    try {
      const data = await apiFetch<LessonData>('/learning/lesson', {
        method: 'POST',
        accessToken,
        body: JSON.stringify({ topic: topic.trim(), difficulty }),
      });
      setLesson(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate lesson.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveAsNote() {
    if (!lesson || !accessToken) return;
    const markdown = [
      `# ${lesson.title}`,
      '',
      lesson.overview,
      '',
      `> **Analogy:** ${lesson.analogy}`,
      '',
      ...lesson.sections.flatMap((s) => [
        `## ${s.heading}`,
        s.explanation,
        `**Key Point:** ${s.keyPoint}`,
        s.formula ? `Formula: \`${s.formula}\`` : '',
        s.codeExample ? `\`\`\`\n${s.codeExample}\n\`\`\`` : '',
        '',
      ]),
      '## Recap',
      ...lesson.recapBullets.map((b) => `- ${b}`),
    ]
      .filter(Boolean)
      .join('\n');

    await apiFetch('/learning/notes', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({
        title: lesson.title,
        subject: lesson.domain,
        content_markdown: markdown,
        tags: [lesson.domain, difficulty],
      }),
    });
    setSavedNote(true);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <BookOpen className="h-6 w-6 text-indigo-500" />
          Learn Anything
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Enter any subject or concept for a structured, step-by-step guided lesson.
        </p>
      </div>

      <form
        onSubmit={handleGenerate}
        className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 sm:flex-row"
      >
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="e.g. Photosynthesis, SQL Normalization, Newton's Laws, Indian Constitution..."
          className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
        />
        <select
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="beginner">Beginner</option>
          <option value="intermediate">Intermediate</option>
          <option value="advanced">Advanced</option>
        </select>
        <button
          type="submit"
          disabled={loading || !topic.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          {loading ? 'Generating...' : 'Teach Me'}
        </button>
      </form>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-600 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {lesson && (
        <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <span className="rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-xs font-semibold capitalize text-indigo-600 dark:text-indigo-300">
                {lesson.domain.replace('_', ' ')}
              </span>
              <h2 className="mt-2 text-xl font-bold">{lesson.title}</h2>
            </div>

            <div className="flex flex-wrap gap-2">
              {accessToken && (
                <button
                  type="button"
                  onClick={() => void handleSaveAsNote()}
                  disabled={savedNote}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {savedNote ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                      Saved to Notes
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      Save as Note
                    </>
                  )}
                </button>
              )}
              <Link
                to={`/practice?topic=${encodeURIComponent(lesson.title)}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                <Target className="h-3.5 w-3.5" />
                Practice This
              </Link>
              <Link
                to={`/video-studio?prompt=${encodeURIComponent(`Explain ${lesson.title}`)}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <Video className="h-3.5 w-3.5" />
                Create Video
              </Link>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {lesson.overview}
          </p>

          <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-4 text-sm">
            <span className="font-semibold text-indigo-600 dark:text-indigo-300">
              Real-World Analogy:{' '}
            </span>
            {lesson.analogy}
          </div>

          <div className="space-y-4">
            {lesson.sections.map((sec, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60"
              >
                <h3 className="text-base font-semibold">
                  {idx + 1}. {sec.heading}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {sec.explanation}
                </p>
                {sec.formula && (
                  <div className="mt-2 rounded-lg bg-slate-200/70 px-3 py-2 font-mono text-xs dark:bg-slate-900">
                    {sec.formula}
                  </div>
                )}
                {sec.codeExample && (
                  <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
                    <code>{sec.codeExample}</code>
                  </pre>
                )}
                <p className="mt-2 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                  Key Takeaway: {sec.keyPoint}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <h3 className="text-sm font-semibold">Quick Recap</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
              {lesson.recapBullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
            <p className="mt-3 text-sm font-medium text-emerald-600 dark:text-emerald-400">
              Check your understanding: {lesson.checkQuestion}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
