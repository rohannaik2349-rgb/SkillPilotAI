import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs/promises';
import type {
  DifficultyLevel,
  VideoAspectRatio,
  VideoEnginePath,
  VideoJob,
  VideoPurpose,
  VideoScript,
} from '@skillpilot/shared';
import { renderExplainerVideo } from '@skillpilot/video-renderer';
import { env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';
import { createUserSupabaseClient } from '../supabase.js';
import { planVideoScript } from './scriptPlanner.js';
import { generateVeoVideo } from './veoProvider.js';

interface InternalJobRecord {
  job: VideoJob;
  filePath?: string;
  abortController: AbortController;
}

const jobsStore = new Map<string, InternalJobRecord>();
const idempotencyMap = new Map<string, string>();

async function syncJobToSupabase(accessToken: string | undefined, job: VideoJob, storagePath?: string) {
  if (!accessToken || job.userId === 'anonymous') return;
  const supabase = createUserSupabaseClient(accessToken);
  if (!supabase) return;

  await supabase.from('video_jobs').upsert(
    {
      id: job.id,
      user_id: job.userId,
      prompt: job.prompt,
      purpose: job.purpose,
      aspect_ratio: job.aspectRatio,
      requested_duration_seconds: job.requestedDurationSeconds,
      engine_path: job.enginePath,
      status: job.status,
      stage_label: job.stageLabel,
      progress_percent: job.progressPercent ?? null,
      script: job.script ?? null,
      storage_path: storagePath ?? null,
      error_message: job.errorMessage ?? null,
    },
    { onConflict: 'id' },
  );
}

export function getVideoJob(jobId: string): InternalJobRecord | undefined {
  return jobsStore.get(jobId);
}

export function listUserVideoJobs(userId: string): VideoJob[] {
  return [...jobsStore.values()]
    .map((r) => r.job)
    .filter((j) => j.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function cancelVideoJob(jobId: string, userId: string): VideoJob | null {
  const rec = jobsStore.get(jobId);
  if (!rec || rec.job.userId !== userId) return null;
  if (rec.job.status === 'completed' || rec.job.status === 'failed') {
    return rec.job;
  }
  rec.abortController.abort();
  rec.job.status = 'cancelled';
  rec.job.stageLabel = 'Cancelled by user';
  rec.job.updatedAt = new Date().toISOString();
  return rec.job;
}

export async function createAndStartVideoJob(params: {
  userId: string;
  accessToken?: string;
  idempotencyKey?: string;
  geminiApiKey?: string;
  veoApiKey?: string;
  prompt: string;
  purpose: VideoPurpose;
  aspectRatio: VideoAspectRatio;
  durationSeconds: number;
  audienceLevel: DifficultyLevel;
  enginePath: VideoEnginePath;
  showSubtitles: boolean;
  precomputedScript?: VideoScript;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<VideoJob> {
  if (params.idempotencyKey) {
    const dedupeKey = `${params.userId}:${params.idempotencyKey}`;
    const existingId = idempotencyMap.get(dedupeKey);
    if (existingId && jobsStore.has(existingId)) {
      return jobsStore.get(existingId)!.job;
    }
  }

  const now = new Date().toISOString();
  const jobId = crypto.randomUUID();
  const job: VideoJob = {
    id: jobId,
    userId: params.userId,
    prompt: params.prompt,
    purpose: params.purpose,
    aspectRatio: params.aspectRatio,
    requestedDurationSeconds: Math.min(params.durationSeconds, env.MAX_VIDEO_DURATION_SECONDS),
    enginePath: params.enginePath,
    status: 'queued',
    stageLabel: 'Queued for processing',
    script: params.precomputedScript,
    createdAt: now,
    updatedAt: now,
  };

  const abortController = new AbortController();
  jobsStore.set(jobId, { job, abortController });

  if (params.idempotencyKey) {
    idempotencyMap.set(`${params.userId}:${params.idempotencyKey}`, jobId);
  }

  void syncJobToSupabase(params.accessToken, job);

  // Run asynchronously in background
  void (async () => {
    const outputDir = path.resolve(env.VIDEO_OUTPUT_DIR);
    const outputPath = path.join(outputDir, `${jobId}.mp4`);

    try {
      let script = params.precomputedScript;

      if (params.enginePath === 'remotion_explainer' && !script) {
        if (!params.geminiApiKey) {
          throw new Error('Gemini API key is required to plan the video script.');
        }
        job.status = 'planning';
        job.stageLabel = 'Planning subject-aware scenes';
        job.updatedAt = new Date().toISOString();
        script = await planVideoScript({
          apiKey: params.geminiApiKey,
          prompt: params.prompt,
          purpose: params.purpose,
          durationSeconds: job.requestedDurationSeconds,
          audienceLevel: params.audienceLevel,
        });
        job.script = script;
      }

      if (abortController.signal.aborted) return;

      job.status = 'rendering';
      job.stageLabel =
        params.enginePath === 'native_veo'
          ? 'Generating native video with Veo'
          : 'Rendering MP4 with Remotion';
      job.progressPercent = 0;
      job.updatedAt = new Date().toISOString();

      if (params.enginePath === 'native_veo') {
        if (!params.veoApiKey) {
          throw new Error('Veo API key is not configured.');
        }
        await generateVeoVideo({
          apiKey: params.veoApiKey,
          prompt: params.prompt,
          aspectRatio: params.aspectRatio,
          outputPath,
          imageBase64: params.imageBase64,
          imageMimeType: params.imageMimeType,
          cancelSignal: abortController.signal,
        });
      } else {
        await renderExplainerVideo({
          script: script!,
          aspectRatio: params.aspectRatio,
          showSubtitles: params.showSubtitles,
          outputPath,
          cancelSignal: abortController.signal,
          onProgress: (percent) => {
            job.progressPercent = percent;
            job.updatedAt = new Date().toISOString();
          },
        });
      }

      await fs.access(outputPath);

      const rec = jobsStore.get(jobId);
      if (rec) rec.filePath = outputPath;

      job.status = 'completed';
      job.stageLabel = 'Completed';
      job.progressPercent = 100;
      job.videoUrl = `/api/videos/jobs/${jobId}/file`;
      job.updatedAt = new Date().toISOString();
      await syncJobToSupabase(params.accessToken, job, outputPath);
    } catch (err) {
      if (abortController.signal.aborted) return;
      const errMsg = err instanceof Error ? err.message : 'Video generation failed.';
      logger.error({ jobId, err: errMsg }, 'Video job failed');
      job.status = 'failed';
      job.stageLabel = 'Failed';
      job.errorMessage = errMsg;
      job.updatedAt = new Date().toISOString();
      await syncJobToSupabase(params.accessToken, job);
    }
  })();

  return job;
}
