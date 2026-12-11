import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';

describe('Protected routes without Supabase / auth token', () => {
  it('blocks unauthenticated requests to /api/profile', async () => {
    const app = createApp();
    const res = await request(app).get('/api/profile');
    expect([401, 503]).toContain(res.status);
    expect(res.body.ok).toBe(false);
  });

  it('blocks unauthenticated requests to /api/settings/providers', async () => {
    const app = createApp();
    const res = await request(app).get('/api/settings/providers');
    expect([401, 503]).toContain(res.status);
    expect(res.body.ok).toBe(false);
  });
});
