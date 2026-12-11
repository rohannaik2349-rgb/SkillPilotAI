import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Plus, Trash2, CheckCircle2, Circle, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';

interface StudyTask {
  id: string;
  subject: string;
  title: string;
  target_date: string | null;
  duration_minutes: number;
  completed: boolean;
}

export function PlannerPage() {
  const { user, accessToken } = useAuth();
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [subject, setSubject] = useState('');
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState(30);
  const [targetDate, setTargetDate] = useState('');

  useEffect(() => {
    if (!accessToken) return;
    apiFetch<StudyTask[]>('/modules/planner', { accessToken })
      .then(setTasks)
      .catch(() => {});
  }, [accessToken]);

  if (!user || !accessToken) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900/70">
        <ShieldCheck className="mx-auto h-10 w-10 text-indigo-500" />
        <h1 className="mt-3 text-xl font-bold">Sign in to use Study Planner</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Your editable study goals, tasks, and completion progress are saved per account.
        </p>
        <Link
          to="/auth"
          className="mt-5 inline-flex rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          Sign In
        </Link>
      </div>
    );
  }

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !title.trim()) return;
    const created = await apiFetch<StudyTask>('/modules/planner', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({
        subject: subject.trim(),
        title: title.trim(),
        duration_minutes: duration,
        target_date: targetDate || null,
      }),
    });
    setTasks((prev) => [created, ...prev]);
    setTitle('');
  }

  async function handleToggle(task: StudyTask) {
    const updated = await apiFetch<StudyTask>(`/modules/planner/${task.id}`, {
      method: 'PATCH',
      accessToken,
      body: JSON.stringify({ completed: !task.completed }),
    });
    setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
  }

  async function handleDelete(id: string) {
    await apiFetch(`/modules/planner/${id}`, { method: 'DELETE', accessToken });
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }

  const completedCount = tasks.filter((t) => t.completed).length;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <CalendarDays className="h-6 w-6 text-indigo-500" />
            Study Planner & Progress
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Create editable study tasks and track your completed sessions.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900/70">
          Completed: {completedCount} / {tasks.length}
        </div>
      </div>

      <form
        onSubmit={handleAdd}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 sm:grid-cols-5"
      >
        <input
          type="text"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Subject"
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        />
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Study task..."
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 sm:col-span-2"
        />
        <input
          type="date"
          value={targetDate}
          onChange={(e) => setTargetDate(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        />
        <div className="flex gap-2">
          <input
            type="number"
            min={5}
            max={480}
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="w-20 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="submit"
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            Add
          </button>
        </div>
      </form>

      <div className="space-y-2">
        {tasks.map((task) => (
          <div
            key={task.id}
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/70"
          >
            <button
              type="button"
              onClick={() => void handleToggle(task)}
              className="flex items-center gap-3 text-left"
            >
              {task.completed ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-500" />
              ) : (
                <Circle className="h-5 w-5 text-slate-400" />
              )}
              <div>
                <div className={`text-sm font-medium ${task.completed ? 'line-through opacity-60' : ''}`}>
                  {task.title}
                </div>
                <div className="text-xs text-slate-500">
                  {task.subject} • {task.duration_minutes} mins
                  {task.target_date ? ` • Due ${task.target_date}` : ''}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => void handleDelete(task.id)}
              className="text-rose-500 hover:opacity-80"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
