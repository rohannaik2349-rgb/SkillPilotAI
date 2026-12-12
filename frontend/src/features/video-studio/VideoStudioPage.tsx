import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import type {
  DifficultyLevel,
  VideoAspectRatio,
  VideoEnginePath,
  VideoJob,
  VideoPurpose,
  VideoScript,
} from '@skillpilot/shared';
import {
  Video,
  Sparkles,
  Play,
  Download,
  RefreshCw,
  XCircle,
  AlertCircle,
  ImagePlus,
  Film,
  Wand2,
} from 'lucide-react';
import { apiFetch, resolveApiUrl } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';

const EXAMPLE_PROMPTS = [
  'Explain photosynthesis in plants with sunlight, water, and glucose',
  'Teach Java inheritance with parent and child classes',
  "Explain Newton's three laws of motion with examples",
  'Create a cinematic documentary about deep space exploration',
  'Explain SQL normalization (1NF, 2NF, 3NF) with table transformations',
];

export function VideoStudioPage() {
  const { accessToken } = useAuth();
  const [searchParams] = useSearchParams();

  const [prompt, setPrompt] = useState(() => searchParams.get('prompt') ?? '');
  const [purpose, setPurpose] = useState<VideoPurpose>('educational');
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('16:9');
  const [durationSeconds, setDurationSeconds] = useState(24);
  const [audienceLevel, setAudienceLevel] = useState<DifficultyLevel>('beginner');
  const [enginePath, setEnginePath] = useState<VideoEnginePath>('remotion_explainer');
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [imageAttachment, setImageAttachment] = useState<{
    name: string;
    mimeType: string;
    base64Data: string;
  } | null>(null);

  const [script, setScript] = useState<VideoScript | null>(null);
  const [planning, setPlanning] = useState(false);
  const [activeJob, setActiveJob] = useState<VideoJob | null>(null);
  const [history, setHistory] = useState<VideoJob[]>([]);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    apiFetch<VideoJob[]>('/videos/jobs', { accessToken })
      .then(setHistory)
      .catch(() => {});
  }, [accessToken]);

  useEffect(() => {
    if (
      !activeJob ||
      activeJob.status === 'completed' ||
      activeJob.status === 'failed' ||
      activeJob.status === 'cancelled'
    ) {
      return;
    }

    const timer = setInterval(() => {
      apiFetch<VideoJob>(`/videos/jobs/${activeJob.id}`, { accessToken })
        .then((updated) => {
          setActiveJob(updated);
          setHistory((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
        })
        .catch(() => {});
    }, 2000);

    return () => clearInterval(timer);
  }, [activeJob, accessToken]);

  async function handlePlanScript(e: FormEvent) {
    e.preventDefault();
    if (!prompt.trim()) return;
    setPlanning(true);
    setError(null);
    try {
      const planned = await apiFetch<VideoScript>('/videos/plan', {
        method: 'POST',
        accessToken,
        body: JSON.stringify({
          prompt: prompt.trim(),
          purpose,
          durationSeconds,
          audienceLevel,
        }),
      });
      setScript(planned);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to plan script.');
    } finally {
      setPlanning(false);
    }
  }

  async function handleRegenerateScene(sceneNumber: number) {
    if (!script) return;
    setError(null);
    try {
      const updatedScene = await apiFetch<VideoScript['scenes'][number]>(
        '/videos/regenerate-scene',
        {
          method: 'POST',
          accessToken,
          body: JSON.stringify({ script, sceneNumber }),
        },
      );
      setScript((prev) =>
        prev
          ? {
              ...prev,
              scenes: prev.scenes.map((s) => (s.sceneNumber === sceneNumber ? updatedScene : s)),
            }
          : null,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate scene.');
    }
  }

  async function handleStartRender() {
    if (!prompt.trim()) return;
    setError(null);
    try {
      const idempotencyKey = `${prompt.trim()}-${enginePath}-${aspectRatio}-${Date.now()}`;
      const job = await apiFetch<VideoJob>('/videos/jobs', {
        method: 'POST',
        accessToken,
        body: JSON.stringify({
          idempotencyKey,
          prompt: prompt.trim(),
          purpose,
          aspectRatio,
          durationSeconds,
          audienceLevel,
          enginePath,
          showSubtitles,
          script: script ?? undefined,
          imageBase64: imageAttachment?.base64Data,
          imageMimeType: imageAttachment?.mimeType,
        }),
      });
      setActiveJob(job);
      setHistory((prev) => [job, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start video job.');
    }
  }

  async function handleCancelJob(jobId: string) {
    try {
      const updated = await apiFetch<VideoJob>(`/videos/jobs/${jobId}/cancel`, {
        method: 'POST',
        accessToken,
      });
      setActiveJob(updated);
      setHistory((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel job.');
    }
  }

  function handleImageSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      setImageAttachment({
        name: file.name,
        mimeType: file.type,
        base64Data: result.split(',')[1] ?? '',
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Video className="h-6 w-6 text-indigo-500" />
          Universal AI Video Studio
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Create subject-aware animated explainers with Remotion or native generative clips with
          Google Veo (when configured).
        </p>
      </div>

      {/* Prompt & Controls */}
      <form
        onSubmit={handlePlanScript}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
            Video Prompt (any subject or creative idea)
          </label>
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe what you want to teach or visualize..."
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {EXAMPLE_PROMPTS.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setPrompt(ex)}
                className="rounded-full border border-slate-200 px-2.5 py-1 text-[11px] text-slate-600 hover:border-indigo-500/50 hover:text-indigo-500 dark:border-slate-700 dark:text-slate-400"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="block text-[11px] font-medium text-slate-500">Purpose</label>
            <select
              value={purpose}
              onChange={(e) => setPurpose(e.target.value as VideoPurpose)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="educational">Educational</option>
              <option value="explainer">Explainer</option>
              <option value="documentary">Documentary</option>
              <option value="storytelling">Storytelling</option>
              <option value="cinematic">Cinematic</option>
              <option value="promotional">Promotional</option>
              <option value="social_media">Social Media</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500">Aspect Ratio</label>
            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as VideoAspectRatio)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="16:9">16:9 Landscape</option>
              <option value="9:16">9:16 Portrait</option>
              <option value="1:1">1:1 Square</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500">Duration</label>
            <select
              value={durationSeconds}
              onChange={(e) => setDurationSeconds(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value={15}>~15 seconds</option>
              <option value={24}>~24 seconds</option>
              <option value={36}>~36 seconds</option>
              <option value={48}>~48 seconds</option>
              <option value={60}>~60 seconds (max)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500">Audience Level</label>
            <select
              value={audienceLevel}
              onChange={(e) => setAudienceLevel(e.target.value as DifficultyLevel)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500">Video Engine</label>
            <select
              value={enginePath}
              onChange={(e) => setEnginePath(e.target.value as VideoEnginePath)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="remotion_explainer">Remotion Animated Explainer</option>
              <option value="native_veo">Google Veo (Native AI Video)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={showSubtitles}
                onChange={(e) => setShowSubtitles(e.target.checked)}
                className="accent-indigo-600"
              />
              Include Subtitles
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageSelect}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              {imageAttachment ? imageAttachment.name : 'Optional Reference Image'}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {enginePath === 'remotion_explainer' && (
              <button
                type="submit"
                disabled={planning || !prompt.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-4 py-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-500/20 disabled:opacity-50 dark:text-indigo-300"
              >
                <Wand2 className="h-3.5 w-3.5" />
                {planning ? 'Planning Script...' : 'Preview Script & Scenes'}
              </button>
            )}
            <button
              type="button"
              disabled={!prompt.trim()}
              onClick={() => void handleStartRender()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <Film className="h-3.5 w-3.5" />
              Generate Video
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-600 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Script Preview & Scene Editor */}
      {script && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold">{script.title}</h2>
              <p className="text-xs text-slate-500">
                Domain: {script.domain.replace('_', ' ')} • {script.scenes.length} scenes
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleStartRender()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <Play className="h-3.5 w-3.5" />
              Render Edited Script
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {script.scenes.map((scene) => (
              <div
                key={scene.sceneNumber}
                className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-indigo-500">
                    Scene {scene.sceneNumber} ({scene.visualType})
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRegenerateScene(scene.sceneNumber)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-indigo-500"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Regenerate
                  </button>
                </div>
                <input
                  type="text"
                  value={scene.title}
                  onChange={(e) =>
                    setScript((prev) =>
                      prev
                        ? {
                            ...prev,
                            scenes: prev.scenes.map((s) =>
                              s.sceneNumber === scene.sceneNumber
                                ? { ...s, title: e.target.value }
                                : s,
                            ),
                          }
                        : null,
                    )
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold dark:border-slate-800 dark:bg-slate-900"
                />
                <textarea
                  rows={2}
                  value={scene.narration}
                  onChange={(e) =>
                    setScript((prev) =>
                      prev
                        ? {
                            ...prev,
                            scenes: prev.scenes.map((s) =>
                              s.sceneNumber === scene.sceneNumber
                                ? { ...s, narration: e.target.value }
                                : s,
                            ),
                          }
                        : null,
                    )
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900"
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Active Job Status & Video Player */}
      {activeJob && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-500" />
                <h2 className="text-base font-bold">
                  Job Status: <span className="capitalize">{activeJob.status}</span>
                </h2>
              </div>
              <p className="text-xs text-slate-500">
                Engine: {activeJob.enginePath === 'native_veo' ? 'Google Veo (Native)' : 'Remotion Explainer'} •{' '}
                {activeJob.stageLabel}
                {typeof activeJob.progressPercent === 'number' ? ` (${activeJob.progressPercent}%)` : ''}
              </p>
            </div>

            {(activeJob.status === 'queued' ||
              activeJob.status === 'planning' ||
              activeJob.status === 'rendering') && (
              <button
                type="button"
                onClick={() => void handleCancelJob(activeJob.id)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 px-3 py-1.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/10"
              >
                <XCircle className="h-3.5 w-3.5" />
                Cancel Job
              </button>
            )}
          </div>

          {activeJob.status === 'failed' && activeJob.errorMessage && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
              {activeJob.errorMessage}
            </div>
          )}

          {activeJob.status === 'completed' && activeJob.videoUrl && (
            <div className="space-y-3">
              <video
                controls
                src={resolveApiUrl(activeJob.videoUrl)}
                className="max-h-[480px] w-full rounded-xl bg-black"
              />
              <a
                href={resolveApiUrl(activeJob.videoUrl)}
                download={`skillpilot-${activeJob.id}.mp4`}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <Download className="h-4 w-4" />
                Download MP4
              </a>
            </div>
          )}
        </section>
      )}

      {/* Generation History */}
      {history.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <h2 className="text-sm font-bold">Recent Video Jobs</h2>
          <div className="mt-3 space-y-2">
            {history.map((job) => (
              <div
                key={job.id}
                onClick={() => setActiveJob(job)}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs hover:border-indigo-500/50 dark:border-slate-800"
              >
                <span className="truncate font-medium">{job.prompt}</span>
                <span className="ml-3 shrink-0 capitalize text-slate-500">{job.status}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
