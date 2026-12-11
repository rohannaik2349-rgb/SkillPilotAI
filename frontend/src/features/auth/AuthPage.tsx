import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from './AuthContext';

type AuthMode = 'login' | 'signup' | 'reset';

export function AuthPage() {
  const { configured, signIn, signUp, sendPasswordReset, user } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!configured) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/70">
        <h1 className="text-lg font-bold">Authentication Not Configured</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in your
          environment to enable Supabase authentication.
        </p>
      </div>
    );
  }

  if (user) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900/70">
        <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
        <h1 className="mt-3 text-lg font-bold">Signed in as {user.email}</h1>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          Go to Dashboard
        </button>
      </div>
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await signIn(email, password);
        navigate('/');
      } else if (mode === 'signup') {
        await signUp(email, password, fullName);
        setSuccess('Account created. Check your email if confirmation is required.');
      } else {
        await sendPasswordReset(email);
        setSuccess('Password reset email sent. Check your inbox.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/70 sm:p-8">
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
          <Sparkles className="h-4 w-4" />
        </div>
        <div>
          <h1 className="text-lg font-bold">
            {mode === 'login'
              ? 'Sign in to SkillPilotAI'
              : mode === 'signup'
                ? 'Create your account'
                : 'Reset password'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Save your lessons, videos, practice progress, and API connections.
          </p>
        </div>
      </div>

      {error && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {mode === 'signup' && (
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Full Name
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Rohan Naik"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Email
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
          />
        </div>

        {mode !== 'reset' && (
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
        >
          {submitting
            ? 'Please wait...'
            : mode === 'login'
              ? 'Sign In'
              : mode === 'signup'
                ? 'Create Account'
                : 'Send Reset Link'}
        </button>
      </form>

      <div className="mt-4 flex flex-wrap justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        {mode !== 'login' && (
          <button type="button" onClick={() => setMode('login')} className="hover:text-indigo-500">
            Back to Sign In
          </button>
        )}
        {mode === 'login' && (
          <>
            <button
              type="button"
              onClick={() => setMode('signup')}
              className="hover:text-indigo-500"
            >
              Need an account? Sign up
            </button>
            <button
              type="button"
              onClick={() => setMode('reset')}
              className="hover:text-indigo-500"
            >
              Forgot password?
            </button>
          </>
        )}
      </div>
    </div>
  );
}
