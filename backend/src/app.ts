import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { healthRouter } from './routes/health.js';
import { profileRouter } from './routes/profile.js';
import { settingsRouter } from './routes/settings.js';
import { chatRouter } from './routes/chat.js';
import { learningRouter } from './routes/learning.js';
import { practiceRouter } from './routes/practice.js';
import { videoRouter } from './routes/video.js';
import { modulesRouter } from './routes/modules.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

export function createApp(): express.Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(
    cors({
      origin: env.FRONTEND_URL.split(',').map((origin) => origin.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '2mb' }));

  app.use(
    '/api',
    rateLimit({
      windowMs: 60 * 1000,
      max: 120,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        ok: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests. Please wait a moment and try again.',
        },
      },
    }),
  );

  app.use('/api/health', healthRouter);
  app.use('/api/profile', profileRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/learning', learningRouter);
  app.use('/api/practice', practiceRouter);
  app.use('/api/videos', videoRouter);
  app.use('/api/modules', modulesRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
