import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import type { Conversation, DifficultyLevel, TopicClassification } from '@skillpilot/shared';
import {
  Sparkles,
  Send,
  Square,
  RotateCcw,
  Copy,
  Check,
  Plus,
  Trash2,
  Pencil,
  Paperclip,
  Mic,
  MicOff,
  Volume2,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';

interface LocalMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  classification?: TopicClassification;
}

interface AttachmentDraft {
  name: string;
  mimeType: string;
  base64Data?: string;
  textContent?: string;
}

const EXAMPLE_PROMPTS = [
  'Explain photosynthesis in plants',
  "Explain Newton's laws of motion",
  'How does the human heart work?',
  'Explain SQL normalization with tables',
  'Teach Java inheritance',
  'Explain the history of the Indian Constitution',
];

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export function ZaraChatPage() {
  const { accessToken, user } = useAuth();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<LocalMessage[]>([]);
  const [input, setInput] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('beginner');
  const [conceptMode, setConceptMode] = useState(true);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [attachment, setAttachment] = useState<AttachmentDraft | null>(null);
  const [listening, setListening] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  useEffect(() => {
    if (!accessToken) {
      setConversations([]);
      return;
    }
    apiFetch<Conversation[]>('/chat/conversations', { accessToken })
      .then(setConversations)
      .catch(() => {
        // Non-blocking if backend/supabase is not configured
      });
  }, [accessToken]);

  async function loadConversation(id: string) {
    if (!accessToken) return;
    setActiveConversationId(id);
    setError(null);
    try {
      const rows = await apiFetch<
        Array<{ id: string; role: 'user' | 'assistant'; content: string; classification?: TopicClassification }>
      >(`/chat/conversations/${id}/messages`, { accessToken });
      setMessages(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load messages.');
    }
  }

  function handleNewChat() {
    abortRef.current?.abort();
    setActiveConversationId(null);
    setMessages([]);
    setError(null);
  }

  async function handleRenameConversation(conv: Conversation) {
    if (!accessToken) return;
    const nextTitle = window.prompt('Rename conversation:', conv.title);
    if (!nextTitle || !nextTitle.trim()) return;
    try {
      const updated = await apiFetch<Conversation>(`/chat/conversations/${conv.id}`, {
        method: 'PATCH',
        accessToken,
        body: JSON.stringify({ title: nextTitle.trim() }),
      });
      setConversations((prev) => prev.map((c) => (c.id === conv.id ? updated : c)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename conversation.');
    }
  }

  async function handleDeleteConversation(id: string) {
    if (!accessToken) return;
    try {
      await apiFetch(`/chat/conversations/${id}`, {
        method: 'DELETE',
        accessToken,
      });
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        handleNewChat();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete conversation.');
    }
  }

  async function sendMessage(promptText: string, baseHistory = messages) {
    const trimmed = promptText.trim();
    if (!trimmed || streaming) return;

    setError(null);
    const userMsg: LocalMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    const assistantId = `assistant-${Date.now()}`;
    const assistantMsg: LocalMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
    };

    setMessages([...baseHistory, userMsg, assistantMsg]);
    setInput('');
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

      const response = await fetch(`${API_BASE}/chat/stream`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          conversationId: activeConversationId ?? undefined,
          message: trimmed,
          difficulty,
          conceptMode,
          history: baseHistory.slice(-16).map((m) => ({ role: m.role, content: m.content })),
          attachment: attachment ?? undefined,
        }),
      });

      setAttachment(null);

      if (!response.ok) {
        const errJson = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(errJson?.error?.message ?? `Request failed with HTTP ${response.status}`);
      }

      if (!response.body) {
        throw new Error('Streaming response body is unavailable.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEvent = 'message';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmedLine = line.trim();
          if (trimmedLine.startsWith('event:')) {
            currentEvent = trimmedLine.slice('event:'.length).trim();
          } else if (trimmedLine.startsWith('data:')) {
            const dataStr = trimmedLine.slice('data:'.length).trim();
            if (!dataStr) continue;
            const payload = JSON.parse(dataStr) as Record<string, unknown>;

            if (currentEvent === 'classification') {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? { ...m, classification: payload as unknown as TopicClassification }
                    : m,
                ),
              );
            } else if (currentEvent === 'chunk') {
              const chunkText = String(payload.text ?? '');
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: m.content + chunkText } : m,
                ),
              );
            } else if (currentEvent === 'error') {
              throw new Error(String(payload.message ?? 'Zara AI stream failed.'));
            } else if (currentEvent === 'done') {
              const nextConvId = payload.conversationId as string | null;
              if (nextConvId && nextConvId !== activeConversationId) {
                setActiveConversationId(nextConvId);
                if (accessToken) {
                  apiFetch<Conversation[]>('/chat/conversations', { accessToken })
                    .then(setConversations)
                    .catch(() => {});
                }
              }
            }
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Failed to communicate with Zara AI.');
        setMessages((prev) => prev.filter((m) => !(m.id === assistantId && !m.content)));
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage(input);
  }

  function handleStop() {
    abortRef.current?.abort();
    setStreaming(false);
  }

  function handleRegenerate() {
    const lastUserIdx = [...messages].reverse().findIndex((m) => m.role === 'user');
    if (lastUserIdx === -1) return;
    const actualIdx = messages.length - 1 - lastUserIdx;
    const lastUserPrompt = messages[actualIdx].content;
    const priorHistory = messages.slice(0, actualIdx);
    void sendMessage(lastUserPrompt, priorHistory);
  }

  async function handleCopy(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  function handleSpeak(text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setError('Spoken playback is not supported in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.replace(/[#`*]/g, ''));
    window.speechSynthesis.speak(utterance);
  }

  function handleVoiceInput() {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setError('Voice input is not supported in this browser. Type your question instead.');
      return;
    }

    const recognition = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
    };
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? '';
      setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  }

  function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result ?? '');
        const base64Data = result.split(',')[1] ?? '';
        setAttachment({ name: file.name, mimeType: file.type, base64Data });
      };
      reader.readAsDataURL(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        setAttachment({
          name: file.name,
          mimeType: file.type || 'text/plain',
          textContent: String(reader.result ?? '').slice(0, 25000),
        });
      };
      reader.readAsText(file);
    }
    e.target.value = '';
  }

  return (
    <div className="mx-auto flex h-[calc(100vh-8rem)] max-w-6xl gap-4">
      {/* Conversation History Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70 md:flex">
        <button
          type="button"
          onClick={handleNewChat}
          className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" />
          New Chat
        </button>

        <div className="mt-3 flex-1 space-y-1 overflow-y-auto">
          {!user ? (
            <p className="p-2 text-xs text-slate-500 dark:text-slate-400">
              Sign in to save and revisit your conversation history.
            </p>
          ) : conversations.length === 0 ? (
            <p className="p-2 text-xs text-slate-500 dark:text-slate-400">
              No saved conversations yet.
            </p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                className={`group flex items-center justify-between rounded-lg px-2.5 py-2 text-xs ${
                  activeConversationId === conv.id
                    ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void loadConversation(conv.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{conv.title}</span>
                </button>
                <div className="flex shrink-0 items-center gap-1 opacity-0 transition group-hover:opacity-100">
                  <button
                    type="button"
                    aria-label="Rename conversation"
                    onClick={() => void handleRenameConversation(conv)}
                    className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete conversation"
                    onClick={() => void handleDeleteConversation(conv.id)}
                    className="rounded p-1 text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Chat Panel */}
      <div className="flex min-w-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
        {/* Top Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-500" />
            <h1 className="text-sm font-bold">Zara AI — Universal Mentor</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Explanation difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950">
              <input
                type="checkbox"
                checked={conceptMode}
                onChange={(e) => setConceptMode(e.target.checked)}
                className="accent-indigo-600"
              />
              Concept Mode
            </label>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <div className="mx-auto max-w-xl py-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-500">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-lg font-bold">Ask Zara about any subject</h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Science, history, math, anatomy, databases, programming, or creative topics.
                Examples below are optional suggestions:
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {EXAMPLE_PROMPTS.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => void sendMessage(example)}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 transition hover:border-indigo-500/50 hover:text-indigo-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300"
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-100'
                  }`}
                >
                  {msg.role === 'assistant' && msg.classification && (
                    <div className="mb-2 flex items-center gap-2 text-[11px] text-indigo-500 dark:text-indigo-300">
                      <span className="rounded bg-indigo-500/10 px-2 py-0.5 font-medium capitalize">
                        {msg.classification.domain.replace('_', ' ')}
                      </span>
                      <span>•</span>
                      <span className="capitalize">{msg.classification.difficulty}</span>
                    </div>
                  )}

                  {msg.role === 'user' ? (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <div className="prose prose-sm max-w-none dark:prose-invert prose-pre:rounded-xl prose-pre:bg-slate-900 prose-pre:p-3">
                      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
                        {msg.content || (streaming ? 'Thinking...' : '')}
                      </ReactMarkdown>
                    </div>
                  )}

                  {msg.role === 'assistant' && msg.content && !streaming && (
                    <div className="mt-3 flex items-center gap-2 border-t border-slate-200/70 pt-2 text-xs text-slate-500 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg.id, msg.content)}
                        className="inline-flex items-center gap-1 hover:text-indigo-500"
                      >
                        {copiedId === msg.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        Copy
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSpeak(msg.content)}
                        className="inline-flex items-center gap-1 hover:text-indigo-500"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        Listen
                      </button>
                      <button
                        type="button"
                        onClick={handleRegenerate}
                        className="inline-flex items-center gap-1 hover:text-indigo-500"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Regenerate
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        {/* Error Banner */}
        {error && (
          <div className="mx-4 mb-2 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Attachment Preview */}
        {attachment && (
          <div className="mx-4 mb-2 flex items-center justify-between rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs text-indigo-700 dark:text-indigo-300">
            <span>Attached: {attachment.name}</span>
            <button
              type="button"
              onClick={() => setAttachment(null)}
              className="font-semibold hover:underline"
            >
              Remove
            </button>
          </div>
        )}

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="flex items-end gap-2 border-t border-slate-200 p-3 dark:border-slate-800"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.txt,.md,.csv,.json,.java,.py,.js,.ts,.sql"
            onChange={handleFileSelect}
            className="hidden"
          />
          <button
            type="button"
            aria-label="Attach image or document"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Paperclip className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Voice input"
            onClick={handleVoiceInput}
            className={`rounded-xl border p-2.5 ${
              listening
                ? 'border-rose-500 bg-rose-500/10 text-rose-500'
                : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>

          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(input);
              }
            }}
            placeholder="Ask Zara anything (e.g. photosynthesis, Newton's laws, SQL normalization)..."
            className="max-h-36 flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
          />

          {streaming ? (
            <button
              type="button"
              onClick={handleStop}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-500"
            >
              <Square className="h-3.5 w-3.5" />
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
