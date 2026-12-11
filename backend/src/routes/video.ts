import fs from 'node:fs/promises';
import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { resolveProviderKey } from '../services/providerKeys.js';
import { planVideoScript, regenerateSingleScene } from '../services/video/scriptPlanner.js';
import {
  cancelVideoJob,
  createAndStartVideoJob,
  getVideoJob,
  listUserVideoJobs,
} from '../services/video/jobManager.js';

export const videoRouter = Router();

const planSchema = z.object({
  prompt: z.string().trim().min(3).max(2000),
  purpose: z
    .enum([
      'educational',
      'explainer',
      'documentary',
      'storytelling',
      'cinematic',
      'promotional',
      'social_media',
      'other',
    ])
    .default('educational'),
  durationSeconds: z.coerce.number().int().min(10).max(60).default(24),
  audienceLevel: z.enum(['beginner', 'intermediate', 'advanced']).default('beginner'),
  language: z.string().max(40).default('English'),
});

videoRouter.post('/plan', optionalAuth, async (req, res, next) => {
  try {
    const body = planSchema.parse(req.body);
    const geminiCred = await resolveProviderKey('gemini', req.accessToken, req.user?.id);
    if (!geminiCred) {
      throw new AppError(422, 'GEMINI_NOT_CONFIGURED', 'Gemini API key is required to plan scenes.');
    }

    const script = await planVideoScript({
      apiKey: geminiCred.apiKey,
      ...body,
    });

    res.json({ ok: true, data: script });
  } catch (err) {
    next(err);
  }
});

const regenerateSceneSchema = z.object({
  script: z.any(),
  sceneNumber: z.coerce.number().int().positive(),
  instruction: z.string().max(400).optional(),
});

videoRouter.post('/regenerate-scene', optionalAuth, async (req, res, next) => {
  try {
    const body = regenerateSceneSchema.parse(req.body);
    const geminiCred = await resolveProviderKey('gemini', req.accessToken, req.user?.id);
    if (!geminiCred) {
      throw new AppError(422, 'GEMINI_NOT_CONFIGURED', 'Gemini API key is required.');
    }

    const scene = await regenerateSingleScene({
      apiKey: geminiCred.apiKey,
      script: body.script,
      sceneNumber: body.sceneNumber,
      instruction: body.instruction,
    });

    res.json({ ok: true, data: scene });
  } catch (err) {
    next(err);
  }
});

const createJobSchema = z.object({
  idempotencyKey: z.string().max(100).optional(),
  prompt: z.string().trim().min(3).max(2000),
  purpose: z
    .enum([
      'educational',
      'explainer',
      'documentary',
      'storytelling',
      'cinematic',
      'promotional',
      'social_media',
      'other',
    ])
    .default('educational'),
  aspectRatio: z.enum(['16:9', '9:16', '1:1']).default('16:9'),
  durationSeconds: z.coerce.number().int().min(10).max(60).default(24),
  audienceLevel: z.enum(['beginner', 'intermediate', 'advanced']).default('beginner'),
  enginePath: z.enum(['native_veo', 'remotion_explainer']).default('remotion_explainer'),
  showSubtitles: z.boolean().default(true),
  script: z.any().optional(),
  imageBase64: z.string().max(5_000_000).optional(),
  imageMimeType: z.string().max(100).optional(),
});

videoRouter.post('/jobs', optionalAuth, async (req, res, next) => {
  try {
    const body = createJobSchema.parse(req.body);
    const userId = req.user?.id ?? 'anonymous';

    const geminiCred = await resolveProviderKey('gemini', req.accessToken, req.user?.id);
    const veoCred =
      body.enginePath === 'native_veo'
        ? await resolveProviderKey('veo', req.accessToken, req.user?.id)
        : null;

    if (body.enginePath === 'remotion_explainer' && !body.script && !geminiCred) {
      throw new AppError(
        422,
        'GEMINI_NOT_CONFIGURED',
        'Gemini API key is required to plan the video script.',
      );
    }

    if (body.enginePath === 'native_veo' && !veoCred) {
      throw new AppError(
        422,
        'VEO_NOT_CONFIGURED',
        'Native Veo is not configured. Connect a Veo-enabled key in Settings or choose Remotion Explainer.',
      );
    }

    const job = await createAndStartVideoJob({
      userId,
      accessToken: req.accessToken,
      idempotencyKey: body.idempotencyKey,
      geminiApiKey: geminiCred?.apiKey,
      veoApiKey: veoCred?.apiKey,
      prompt: body.prompt,
      purpose: body.purpose,
      aspectRatio: body.aspectRatio,
      durationSeconds: body.durationSeconds,
      audienceLevel: body.audienceLevel,
      enginePath: body.enginePath,
      showSubtitles: body.showSubtitles,
      precomputedScript: body.script,
      imageBase64: body.imageBase64,
      imageMimeType: body.imageMimeType,
    });

    res.status(202).json({ ok: true, data: job });
  } catch (err) {
    next(err);
  }
});

videoRouter.get('/jobs', optionalAuth, (req, res) => {
  const userId = req.user?.id ?? 'anonymous';
  res.json({ ok: true, data: listUserVideoJobs(userId) });
});

videoRouter.get('/jobs/:id', optionalAuth, (req, res, next) => {
  const rec = getVideoJob(String(req.params.id));
  const userId = req.user?.id ?? 'anonymous';
  if (!rec || rec.job.userId !== userId) {
    next(new AppError(404, 'VIDEO_JOB_NOT_FOUND', 'Video job not found.'));
    return;
  }
  res.json({ ok: true, data: rec.job });
});

videoRouter.post('/jobs/:id/cancel', optionalAuth, (req, res, next) => {
  const userId = req.user?.id ?? 'anonymous';
  const updated = cancelVideoJob(String(req.params.id), userId);
  if (!updated) {
    next(new AppError(404, 'VIDEO_JOB_NOT_FOUND', 'Video job not found.'));
    return;
  }
  res.json({ ok: true, data: updated });
});

videoRouter.get('/jobs/:id/file', optionalAuth, async (req, res, next) => {
  try {
    const rec = getVideoJob(String(req.params.id));
    if (!rec || rec.job.status !== 'completed' || !rec.filePath) {
      throw new AppError(404, 'VIDEO_FILE_NOT_FOUND', 'Rendered video file is not available.');
    }

    await fs.access(rec.filePath);
    res.setHeader('Content-Type', 'video/mp4');
    res.sendFile(rec.filePath);
  } catch (err) {
    next(err);
  }
});
