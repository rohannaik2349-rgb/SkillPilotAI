import { useState, type FormEvent } from 'react';
import type { DifficultyLevel } from '@skillpilot/shared';
import { HelpCircle, Sparkles, CheckCircle2, XCircle, AlertCircle } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';

interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface QuizData {
  title: string;
  questions: QuizQuestion[];
}

export function QuizzesPage() {
  const { accessToken } = useAuth();
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('beginner');
  const [count, setCount] = useState(5);
  const [quiz, setQuiz] = useState<QuizData | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerate(e: FormEvent) {
    e.preventDefault();
    if (!topic.trim()) return;
    setLoading(true);
    setError(null);
    setSubmitted(false);
    setAnswers({});
    try {
      const data = await apiFetch<QuizData>('/modules/quizzes/generate', {
        method: 'POST',
        accessToken,
        body: JSON.stringify({ topic: topic.trim(), difficulty, count }),
      });
      setQuiz(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate quiz.');
    } finally {
      setLoading(false);
    }
  }

  const score = quiz
    ? quiz.questions.filter((q) => answers[q.id] === q.correctIndex).length
    : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <HelpCircle className="h-6 w-6 text-indigo-500" />
          Quiz Generator
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Generate configurable topic quizzes with instant scoring and explanations.
        </p>
      </div>

      <form
        onSubmit={handleGenerate}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 sm:grid-cols-4"
      >
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Quiz topic (e.g. Cell Biology, SQL Joins, World War II)"
          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 sm:col-span-2"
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
        <select
          value={count}
          onChange={(e) => setCount(Number(e.target.value))}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
          <option value={3}>3 Questions</option>
          <option value={5}>5 Questions</option>
          <option value={10}>10 Questions</option>
        </select>
        <button
          type="submit"
          disabled={loading || !topic.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 sm:col-span-4"
        >
          <Sparkles className="h-4 w-4" />
          {loading ? 'Generating Quiz...' : 'Generate Quiz'}
        </button>
      </form>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-600 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {quiz && (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <h2 className="text-lg font-bold">{quiz.title}</h2>
            {submitted && (
              <span className="rounded-full bg-indigo-500/15 px-3 py-1 text-sm font-bold text-indigo-500">
                Score: {score} / {quiz.questions.length}
              </span>
            )}
          </div>

          {quiz.questions.map((q, idx) => {
            const selected = answers[q.id];
            const isCorrect = selected === q.correctIndex;
            return (
              <div
                key={q.id}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70"
              >
                <p className="text-sm font-semibold">
                  {idx + 1}. {q.prompt}
                </p>
                <div className="grid gap-2">
                  {q.options.map((opt, optIdx) => (
                    <label
                      key={optIdx}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${
                        selected === optIdx
                          ? 'border-indigo-500 bg-indigo-500/10'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <input
                        type="radio"
                        name={q.id}
                        disabled={submitted}
                        checked={selected === optIdx}
                        onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                        className="accent-indigo-600"
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
                {submitted && (
                  <div
                    className={`flex items-start gap-2 rounded-xl p-3 text-xs ${
                      isCorrect
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {isCorrect ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0" />
                    )}
                    <div>
                      <strong>
                        {isCorrect ? 'Correct!' : `Correct answer: ${q.options[q.correctIndex]}`}
                      </strong>
                      <p className="mt-1">{q.explanation}</p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {!submitted && (
            <button
              type="button"
              onClick={() => setSubmitted(true)}
              className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
            >
              Submit Quiz
            </button>
          )}
        </div>
      )}
    </div>
  );
}
