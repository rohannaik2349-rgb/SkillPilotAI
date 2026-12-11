import { Router } from 'express';
import type { ApiSuccessPayload, HealthStatus } from '@skillpilot/shared';
import { env } from '../config/env.js';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  const status: HealthStatus = {
    status: 'ok',
    service: 'skillpilot-backend',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    providers: {
      supabaseConfigured: Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
      geminiConfigured: Boolean(env.GEMINI_API_KEY),
      searchConfigured: Boolean(env.TAVILY_API_KEY),
      veoConfigured: Boolean(env.GEMINI_API_KEY && env.VEO_MODEL),
    },
  };

  const payload: ApiSuccessPayload<HealthStatus> = {
    ok: true,
    data: status,
  };

  res.json(payload);
});
