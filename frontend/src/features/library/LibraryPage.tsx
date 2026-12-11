import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Conversation, VideoJob } from '@skillpilot/shared';
import { FolderHeart, FileText, MessageSquare, Video, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';

interface NoteItem {
  id: string;
  title: string;
  subject: string;
  updated_at: string;
}

export function LibraryPage() {
  const { user, accessToken } = useAuth();
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [videos, setVideos] = useState<VideoJob[]>([]);

  useEffect(() => {
    if (!accessToken) return;
    apiFetch<NoteItem[]>('/learning/notes', { accessToken }).then(setNotes).catch(() => {});
    apiFetch<Conversation[]>('/chat/conversations', { accessToken })
      .then(setConversations)
      .catch(() => {});
    apiFetch<VideoJob[]>('/videos/jobs', { accessToken }).then(setVideos).catch(() => {});
  }, [accessToken]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900/70">
        <ShieldCheck className="mx-auto h-10 w-10 text-indigo-500" />
        <h1 className="mt-3 text-xl font-bold">Sign in to view My Library</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Your saved notes, Zara chats, and rendered videos are stored privately per account.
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

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <FolderHeart className="h-6 w-6 text-indigo-500" />
          My Library
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Quick access to your saved AI notes, Zara AI conversations, and generated videos.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <FileText className="h-4 w-4 text-indigo-500" />
              Saved Notes ({notes.length})
            </h2>
            <Link to="/notes" className="text-xs text-indigo-500 hover:underline">
              Open
            </Link>
          </div>
          <ul className="mt-3 space-y-2 text-xs">
            {notes.slice(0, 6).map((n) => (
              <li
                key={n.id}
                className="truncate rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/60"
              >
                {n.title}
              </li>
            ))}
            {notes.length === 0 && <li className="text-slate-500">No notes saved yet.</li>}
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <MessageSquare className="h-4 w-4 text-indigo-500" />
              Zara Chats ({conversations.length})
            </h2>
            <Link to="/zara" className="text-xs text-indigo-500 hover:underline">
              Open
            </Link>
          </div>
          <ul className="mt-3 space-y-2 text-xs">
            {conversations.slice(0, 6).map((c) => (
              <li
                key={c.id}
                className="truncate rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/60"
              >
                {c.title}
              </li>
            ))}
            {conversations.length === 0 && <li className="text-slate-500">No chats yet.</li>}
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Video className="h-4 w-4 text-indigo-500" />
              Videos ({videos.length})
            </h2>
            <Link to="/video-studio" className="text-xs text-indigo-500 hover:underline">
              Open
            </Link>
          </div>
          <ul className="mt-3 space-y-2 text-xs">
            {videos.slice(0, 6).map((v) => (
              <li
                key={v.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/60"
              >
                <span className="truncate">{v.prompt}</span>
                <span className="shrink-0 capitalize text-slate-400">{v.status}</span>
              </li>
            ))}
            {videos.length === 0 && <li className="text-slate-500">No videos yet.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
