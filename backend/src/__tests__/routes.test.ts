import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';

describe('Learning, Practice, and Modules API validation', () => {
  beforeEach(() => {
    env.GEMINI_API_KEY = '';
    env.TAVILY_API_KEY = '';
  });

  it('rejects empty practice question topic with 400 validation error', async () => {
    const app = createApp();
    const res = await request(app).post('/api/practice/question').send({ topic: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 422 instead of fake questions when Gemini is not configured', async () => {
    const app = createApp();
    const res = await request(app).post('/api/practice/question').send({
      topic: "Newton's laws of motion",
      difficulty: 'beginner',
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('GEMINI_NOT_CONFIGURED');
  });

  it('returns 422 instead of fake citations when Tavily is not configured', async () => {
    const app = createApp();
    const res = await request(app).post('/api/learning/research').send({
      query: 'History of the Indian Constitution',
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('TAVILY_NOT_CONFIGURED');
  });

  it('blocks unauthenticated access to user-owned planner and notes routes', async () => {
    const app = createApp();
    const notesRes = await request(app).get('/api/learning/notes');
    const plannerRes = await request(app).get('/api/modules/planner');
    expect([401, 503]).toContain(notesRes.status);
    expect([401, 503]).toContain(plannerRes.status);
  });
});
