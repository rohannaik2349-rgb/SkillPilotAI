import pino from 'pino';
import { env } from '../config/env.js';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.NODE_ENV === 'production' ? 'info' : 'debug',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers["x-api-key"]',
      '*.apiKey',
      '*.GEMINI_API_KEY',
      '*.SUPABASE_SERVICE_ROLE_KEY',
      '*.TAVILY_API_KEY',
      '*.ELEVENLABS_API_KEY',
      '*.token',
      '*.password',
    ],
    censor: '[REDACTED]',
  },
});
