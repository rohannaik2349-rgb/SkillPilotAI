import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { createUserSupabaseClient } from '../services/supabase.js';

export const profileRouter = Router();

profileRouter.use(requireAuth);

profileRouter.get('/', async (req, res, next) => {
  try {
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) {
      throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase is not configured.');
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, avatar_url, preferred_difficulty, preferred_theme, created_at, updated_at')
      .eq('id', req.user!.id)
      .maybeSingle();

    if (error) {
      throw new AppError(500, 'PROFILE_FETCH_FAILED', error.message);
    }

    res.json({
      ok: true,
      data: data ?? {
        id: req.user!.id,
        full_name: null,
        avatar_url: null,
        preferred_difficulty: 'beginner',
        preferred_theme: 'dark',
      },
    });
  } catch (err) {
    next(err);
  }
});

const updateProfileSchema = z.object({
  full_name: z.string().trim().min(1).max(120).optional(),
  preferred_difficulty: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  preferred_theme: z.enum(['dark', 'light']).optional(),
});

profileRouter.patch('/', async (req, res, next) => {
  try {
    const body = updateProfileSchema.parse(req.body);
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) {
      throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase is not configured.');
    }

    const { data, error } = await supabase
      .from('profiles')
      .upsert(
        {
          id: req.user!.id,
          ...body,
        },
        { onConflict: 'id' },
      )
      .select('id, full_name, avatar_url, preferred_difficulty, preferred_theme, created_at, updated_at')
      .single();

    if (error) {
      throw new AppError(500, 'PROFILE_UPDATE_FAILED', error.message);
    }

    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});
