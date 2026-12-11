import { useState, type FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { Code2, Sparkles, AlertCircle } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';

export function CodeMentorPage() {
  const { accessToken } = useAuth();
  const [language, setLanguage] = useState('Java');
  const [action, setAction] = useState<'explain' | 'debug' | 'improve' | 'exercise'>('explain');
  const [codeOrTopic, setCodeOrTopic] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAnalyze(e: FormEvent) {
    e.preventDefault();
    if (!codeOrTopic.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ markdown: string }>('/modules/code-mentor/analyze', {
        method: 'POST',
        accessToken,
        body: JSON.stringify({
          language,
          action,
          codeOrTopic: codeOrTopic.trim(),
          errorMessage: errorMessage.trim() || undefined,
        }),
      });
      setOutput(data.markdown);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code Mentor failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Code2 className="h-6 w-6 text-indigo-500" />
          Code Mentor
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Explain, debug, refactor, or generate exercises for Java, Python, JavaScript, SQL, and
          more.
        </p>
      </div>

      <form
        onSubmit={handleAnalyze}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="Java">Java</option>
            <option value="Python">Python</option>
            <option value="JavaScript">JavaScript</option>
            <option value="TypeScript">TypeScript</option>
            <option value="SQL">SQL</option>
            <option value="C++">C++</option>
          </select>

          <select
            value={action}
            onChange={(e) => setAction(e.target.value as typeof action)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="explain">Explain Code</option>
            <option value="debug">Debug Error</option>
            <option value="improve">Suggest Improvements</option>
            <option value="exercise">Generate Coding Exercise</option>
          </select>
        </div>

        <textarea
          rows={8}
          value={codeOrTopic}
          onChange={(e) => setCodeOrTopic(e.target.value)}
          placeholder={
            action === 'exercise'
              ? 'Enter a programming topic (e.g. Recursion, SQL Joins)...'
              : 'Paste your code snippet here...'
          }
          className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
        />

        {action === 'debug' && (
          <input
            type="text"
            value={errorMessage}
            onChange={(e) => setErrorMessage(e.target.value)}
            placeholder="Optional: paste stack trace or compiler/runtime error..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
          />
        )}

        <button
          type="submit"
          disabled={loading || !codeOrTopic.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          {loading ? 'Analyzing...' : 'Run Code Mentor'}
        </button>
      </form>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-600 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {output && (
        <div className="prose prose-sm max-w-none rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/70 dark:prose-invert">
          <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
            {output}
          </ReactMarkdown>
        </div>
      )}
    </div>
  );
}
