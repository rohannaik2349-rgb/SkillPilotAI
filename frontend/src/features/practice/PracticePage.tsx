import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import type {
  DifficultyLevel,
  PracticeEvaluation,
  PracticeQuestion,
  QuestionType,
} from '@skillpilot/shared';
import {
  Target,
  Sparkles,
  Lightbulb,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Send,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';

export function PracticePage() {
  const { accessToken } = useAuth();
  const [searchParams] = useSearchParams();

  const [topic, setTopic] = useState(() => searchParams.get('topic') ?? '');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('beginner');
  const [questionType, setQuestionType] = useState<QuestionType | 'auto'>('auto');

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [question, setQuestion] = useState<PracticeQuestion | null>(null);
  const [previousPrompts, setPreviousPrompts] = useState<string[]>([]);
  const [answer, setAnswer] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [showExplanation, setShowExplanation] = useState(false);
  const [evaluation, setEvaluation] = useState<PracticeEvaluation | null>(null);

  const [stats, setStats] = useState({ attempted: 0, correct: 0 });
  const [loadingQuestion, setLoadingQuestion] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fetchQuestion(resetSession = false) {
    if (!topic.trim()) return;
    setLoadingQuestion(true);
    setError(null);
    setEvaluation(null);
    setShowHint(false);
    setShowExplanation(false);
    setAnswer('');

    try {
      const data = await apiFetch<{ sessionId: string | null; question: PracticeQuestion }>(
        '/practice/question',
        {
          method: 'POST',
          accessToken,
          body: JSON.stringify({
            topic: topic.trim(),
            difficulty,
            questionType,
            previousPrompts: resetSession ? [] : previousPrompts,
            sessionId: resetSession ? undefined : sessionId ?? undefined,
          }),
        },
      );

      setSessionId(data.sessionId);
      setQuestion(data.question);
      setAnswer(data.question.starterCode ?? '');
      setPreviousPrompts((prev) =>
        resetSession ? [data.question.prompt] : [...prev, data.question.prompt],
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate question.');
    } finally {
      setLoadingQuestion(false);
    }
  }

  function handleStart(e: FormEvent) {
    e.preventDefault();
    void fetchQuestion(true);
  }

  async function handleSubmitAnswer(e: FormEvent) {
    e.preventDefault();
    if (!question || !answer.trim()) return;
    setEvaluating(true);
    setError(null);

    try {
      const res = await apiFetch<PracticeEvaluation>('/practice/evaluate', {
        method: 'POST',
        accessToken,
        body: JSON.stringify({
          sessionId,
          questionId: question.id,
          topic: question.topic,
          questionType: question.type,
          questionPrompt: question.prompt,
          userAnswer: answer.trim(),
        }),
      });
      setEvaluation(res);
      setShowExplanation(true);
      setStats((prev) => ({
        attempted: prev.attempted + 1,
        correct: prev.correct + (res.isCorrect ? 1 : 0),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to evaluate answer.');
    } finally {
      setEvaluating(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Target className="h-6 w-6 text-indigo-500" />
            Dynamic Interactive Practice
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Fresh AI-generated questions tailored to any subject, with semantic answer evaluation.
          </p>
        </div>

        {stats.attempted > 0 && (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900/70">
            Session Score: {stats.correct} / {stats.attempted} (
            {Math.round((stats.correct / stats.attempted) * 100)}%)
          </div>
        )}
      </div>

      {/* Topic & Session Config */}
      <form
        onSubmit={handleStart}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 sm:grid-cols-4"
      >
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Topic (e.g. Photosynthesis, Java Inheritance, Newton's Laws)"
          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 sm:col-span-2"
        />
        <select
          aria-label="Difficulty"
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="beginner">Beginner</option>
          <option value="intermediate">Intermediate</option>
          <option value="advanced">Advanced</option>
        </select>
        <select
          aria-label="Question type"
          value={questionType}
          onChange={(e) => setQuestionType(e.target.value as QuestionType | 'auto')}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="auto">Auto Type</option>
          <option value="multiple_choice">Multiple Choice</option>
          <option value="true_false">True / False</option>
          <option value="fill_in_blank">Fill in Blank</option>
          <option value="short_answer">Short Answer</option>
          <option value="long_answer">Long Answer</option>
          <option value="coding">Coding</option>
          <option value="numerical">Numerical</option>
          <option value="scenario">Scenario</option>
        </select>

        <button
          type="submit"
          disabled={loadingQuestion || !topic.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 sm:col-span-4"
        >
          <Sparkles className="h-4 w-4" />
          {loadingQuestion ? 'Generating Question...' : 'Start Practice Session'}
        </button>
      </form>

      {error && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-600 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchQuestion(false)}
            className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-500"
          >
            Retry
          </button>
        </div>
      )}

      {question && (
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-full bg-indigo-500/10 px-2.5 py-0.5 font-semibold capitalize text-indigo-600 dark:text-indigo-300">
                {question.type.replace(/_/g, ' ')}
              </span>
              <span className="capitalize text-slate-500">{question.difficulty}</span>
            </div>

            <div className="flex items-center gap-2">
              {question.hint && (
                <button
                  type="button"
                  onClick={() => setShowHint((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300"
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  {showHint ? 'Hide Hint' : 'Get Hint'}
                </button>
              )}
              <button
                type="button"
                disabled={loadingQuestion}
                onClick={() => void fetchQuestion(false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Change Question
              </button>
            </div>
          </div>

          <p className="text-base font-medium leading-relaxed">{question.prompt}</p>

          {showHint && question.hint && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
              <strong>Hint:</strong> {question.hint}
            </div>
          )}

          <form onSubmit={handleSubmitAnswer} className="space-y-4">
            {question.options && question.options.length > 0 ? (
              <div className="grid gap-2">
                {question.options.map((opt) => (
                  <label
                    key={opt}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm transition ${
                      answer === opt
                        ? 'border-indigo-500 bg-indigo-500/10'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="practice-option"
                      value={opt}
                      checked={answer === opt}
                      onChange={() => setAnswer(opt)}
                      className="accent-indigo-600"
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            ) : (
              <textarea
                rows={question.type === 'coding' || question.type === 'long_answer' ? 6 : 3}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Type your answer here..."
                className={`w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 ${
                  question.type === 'coding' ? 'font-mono text-xs' : ''
                }`}
              />
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={evaluating || !answer.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {evaluating ? 'Evaluating...' : 'Submit Answer'}
              </button>

              {evaluation && (
                <button
                  type="button"
                  onClick={() => void fetchQuestion(false)}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <Sparkles className="h-4 w-4" />
                  Generate Another Question
                </button>
              )}
            </div>
          </form>

          {evaluation && (
            <div
              className={`space-y-3 rounded-xl border p-4 text-sm ${
                evaluation.isCorrect
                  ? 'border-emerald-500/30 bg-emerald-500/10'
                  : 'border-amber-500/30 bg-amber-500/10'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold">
                  {evaluation.isCorrect ? (
                    <>
                      <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                      <span>Correct! ({evaluation.score}/100)</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-5 w-5 text-amber-500" />
                      <span>Needs Review ({evaluation.score}/100)</span>
                    </>
                  )}
                </div>
                {evaluation.weakAreaTag && (
                  <span className="rounded-full bg-slate-900/10 px-2.5 py-0.5 text-xs font-medium dark:bg-white/10">
                    Focus: {evaluation.weakAreaTag}
                  </span>
                )}
              </div>

              <p>{evaluation.feedback}</p>

              <button
                type="button"
                onClick={() => setShowExplanation((v) => !v)}
                className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                {showExplanation ? 'Hide Explanation' : 'Explain Answer'}
              </button>

              {showExplanation && (
                <div className="rounded-lg bg-white/70 p-3 text-xs leading-relaxed text-slate-800 dark:bg-slate-950/60 dark:text-slate-200">
                  {evaluation.correctExplanation}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
