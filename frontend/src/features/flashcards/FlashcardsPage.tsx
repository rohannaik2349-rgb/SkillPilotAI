import { useEffect, useState, type FormEvent } from 'react';
import { Layers, Sparkles, Save, Trash2, RotateCw, AlertCircle } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';

interface Flashcard {
  front: string;
  back: string;
}

interface Deck {
  id?: string;
  title: string;
  subject: string;
  cards: Flashcard[];
}

export function FlashcardsPage() {
  const { accessToken, user } = useAuth();
  const [topic, setTopic] = useState('');
  const [decks, setDecks] = useState<Deck[]>([]);
  const [activeDeck, setActiveDeck] = useState<Deck | null>(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    apiFetch<Deck[]>('/modules/flashcards', { accessToken })
      .then(setDecks)
      .catch(() => {});
  }, [accessToken]);

  async function handleGenerate(e: FormEvent) {
    e.preventDefault();
    if (!topic.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const deck = await apiFetch<Deck>('/modules/flashcards/generate', {
        method: 'POST',
        accessToken,
        body: JSON.stringify({ topic: topic.trim(), count: 8 }),
      });
      setActiveDeck(deck);
      setCardIndex(0);
      setFlipped(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate flashcards.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveDeck() {
    if (!activeDeck || !accessToken) return;
    const saved = await apiFetch<Deck>('/modules/flashcards', {
      method: 'POST',
      accessToken,
      body: JSON.stringify(activeDeck),
    });
    setDecks((prev) => [saved, ...prev]);
    setActiveDeck(saved);
  }

  async function handleDeleteDeck(id: string) {
    if (!accessToken) return;
    await apiFetch(`/modules/flashcards/${id}`, { method: 'DELETE', accessToken });
    setDecks((prev) => prev.filter((d) => d.id !== id));
    if (activeDeck?.id === id) setActiveDeck(null);
  }

  const currentCard = activeDeck?.cards[cardIndex];

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-3">
      <div className="space-y-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Layers className="h-6 w-6 text-indigo-500" />
            Flashcards
          </h1>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Active-recall Q&A cards generated from any topic.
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
            placeholder="Topic (e.g. Organic Chemistry, Indian History)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="submit"
            disabled={loading || !topic.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'Generating...' : 'Generate Deck'}
          </button>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <h2 className="text-sm font-semibold">Saved Decks</h2>
          {!user ? (
            <p className="mt-2 text-xs text-slate-500">Sign in to save decks.</p>
          ) : decks.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No saved decks yet.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {decks.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDeck(d);
                      setCardIndex(0);
                      setFlipped(false);
                    }}
                    className="truncate text-left font-medium hover:text-indigo-500"
                  >
                    {d.title} ({d.cards.length})
                  </button>
                  {d.id && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteDeck(d.id!)}
                      className="text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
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

        {activeDeck && currentCard ? (
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold">{activeDeck.title}</h2>
                <p className="text-xs text-slate-500">
                  Card {cardIndex + 1} of {activeDeck.cards.length}
                </p>
              </div>
              {accessToken && !activeDeck.id && (
                <button
                  type="button"
                  onClick={() => void handleSaveDeck()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Deck
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setFlipped((v) => !v)}
              className="flex min-h-56 w-full flex-col items-center justify-center rounded-2xl border border-indigo-500/30 bg-slate-50 p-8 text-center transition hover:border-indigo-500 dark:bg-slate-950/70"
            >
              <span className="mb-3 text-[11px] font-bold uppercase tracking-wider text-indigo-500">
                {flipped ? 'Answer' : 'Question (Click to flip)'}
              </span>
              <p className="text-lg font-medium">{flipped ? currentCard.back : currentCard.front}</p>
            </button>

            <div className="flex items-center justify-between">
              <button
                type="button"
                disabled={cardIndex === 0}
                onClick={() => {
                  setCardIndex((i) => i - 1);
                  setFlipped(false);
                }}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-40 dark:border-slate-700"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() => setFlipped((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-500"
              >
                <RotateCw className="h-3.5 w-3.5" />
                Flip Card
              </button>
              <button
                type="button"
                disabled={cardIndex >= activeDeck.cards.length - 1}
                onClick={() => {
                  setCardIndex((i) => i + 1);
                  setFlipped(false);
                }}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        ) : (
          <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-slate-300 text-sm text-slate-500 dark:border-slate-700">
            Generate a flashcard deck or select a saved deck to start studying.
          </div>
        )}
      </div>
    </div>
  );
}
