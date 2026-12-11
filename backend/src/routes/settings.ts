import { Router } from 'express';
import { z } from 'zod';
import type { ProviderName } from '@skillpilot/shared';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  deleteUserProviderKey,
  listProviderStatuses,
  resolveProviderKey,
  saveAndTestUserProviderKey,
  SUPPORTED_PROVIDERS,
  testProviderCredential,
} from '../services/providerKeys.js';

export const settingsRouter = Router();

settingsRouter.use(requireAuth);

const providerParamSchema = z.enum(['gemini', 'tavily', 'veo', 'elevenlabs']);

settingsRouter.get('/providers', async (req, res, next) => {
  try {
    const statuses = await listProviderStatuses(req.accessToken!, req.user!.id);
    res.json({ ok: true, data: statuses });
  } catch (err) {
    next(err);
  }
});

const saveKeySchema = z.object({
  apiKey: z.string().trim().min(8, 'API key appears too short').max(512),
});

settingsRouter.put('/providers/:provider', async (req, res, next) => {
  try {
    const provider = providerParamSchema.parse(req.params.provider) as ProviderName;
    if (!SUPPORTED_PROVIDERS.includes(provider)) {
      throw new AppError(400, 'UNSUPPORTED_PROVIDER', 'Unsupported provider.');
    }
    const { apiKey } = saveKeySchema.parse(req.body);

    const status = await saveAndTestUserProviderKey(
      req.accessToken!,
      req.user!.id,
      provider,
      apiKey,
    );

    res.json({ ok: true, data: status });
  } catch (err) {
    next(err);
  }
});

settingsRouter.post('/providers/:provider/test', async (req, res, next) => {
  try {
    const provider = providerParamSchema.parse(req.params.provider) as ProviderName;
    const resolved = await resolveProviderKey(provider, req.accessToken!, req.user!.id);

    if (!resolved) {
      res.json({
        ok: true,
        data: {
          provider,
          configured: false,
          source: 'none',
          status: 'missing',
          message: 'No credential configured for this provider.',
        },
      });
      return;
    }

    const result = await testProviderCredential(provider, resolved.apiKey);
    res.json({
      ok: true,
      data: {
        provider,
        configured: true,
        source: resolved.source,
        status: result.status,
        lastCheckedAt: new Date().toISOString(),
        message: result.message,
      },
    });
  } catch (err) {
    next(err);
  }
});

settingsRouter.delete('/providers/:provider', async (req, res, next) => {
  try {
    const provider = providerParamSchema.parse(req.params.provider) as ProviderName;
    await deleteUserProviderKey(req.accessToken!, req.user!.id, provider);
    res.json({ ok: true, data: { deleted: true, provider } });
  } catch (err) {
    next(err);
  }
});
