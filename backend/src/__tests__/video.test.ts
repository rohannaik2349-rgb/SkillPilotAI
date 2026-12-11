import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';

describe('Video Studio API validation and honest error handling', () => {
  beforeEach(() => {
    env.GEMINI_API_KEY = '';
  });

  it('returns 422 when planning a video without a configured Gemini key', async () => {
    const app = createApp();
    const res = await request(app).post('/api/videos/plan').send({
      prompt: 'Explain photosynthesis in plants',
      purpose: 'educational',
      durationSeconds: 24,
    });

    expect(res.status).toBe(422);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('GEMINI_NOT_CONFIGURED');
  });

  it('returns 422 when starting a native Veo job without Veo credentials', async () => {
    const app = createApp();
    const res = await request(app).post('/api/videos/jobs').send({
      prompt: 'Cinematic deep space nebula',
      purpose: 'cinematic',
      enginePath: 'native_veo',
    });

    expect(res.status).toBe(422);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('VEO_NOT_CONFIGURED');
  });

  it('returns 404 when polling a non-existent video job', async () => {
    const app = createApp();
    const res = await request(app).get('/api/videos/jobs/non-existent-id');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('VIDEO_JOB_NOT_FOUND');
  });

  it('prevents duplicate jobs via idempotencyKey when precomputed script is provided', async () => {
    const app = createApp();
    const script = {
      title: 'Photosynthesis',
      subject: 'Photosynthesis',
      domain: 'science',
      purpose: 'educational',
      audienceLevel: 'beginner',
      totalDurationSeconds: 10,
      scenes: [
        {
          sceneNumber: 1,
          title: 'Sunlight & Chlorophyll',
          narration: 'Plants capture sunlight using chlorophyll.',
          onScreenText: 'Sunlight + Water + CO2 -> Glucose + O2',
          visualDirection: 'Plant leaf diagram',
          visualType: 'diagram',
          diagramNodes: ['Sunlight', 'Chloroplast', 'Glucose'],
          durationSeconds: 5,
        },
      ],
    };

    const payload = {
      idempotencyKey: 'test-idem-key-123',
      prompt: 'Explain photosynthesis',
      purpose: 'educational',
      enginePath: 'remotion_explainer',
      script,
    };

    const res1 = await request(app).post('/api/videos/jobs').send(payload);
    const res2 = await request(app).post('/api/videos/jobs').send(payload);

    expect(res1.status).toBe(202);
    expect(res2.status).toBe(202);
    expect(res1.body.data.id).toBe(res2.body.data.id);

    // Clean up by cancelling the background render job
    await request(app).post(`/api/videos/jobs/${res1.body.data.id}/cancel`);
  });
});
