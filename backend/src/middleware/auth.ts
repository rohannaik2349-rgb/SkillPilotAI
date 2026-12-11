import type { NextFunction, Request, Response } from 'express';
import { AppError } from './errorHandler.js';
import { createAnonSupabaseClient, isSupabaseConfigured } from '../services/supabase.js';

export interface AuthenticatedUser {
  id: string;
  email?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      accessToken?: string;
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  if (!isSupabaseConfigured()) {
    next(
      new AppError(
        503,
        'SUPABASE_NOT_CONFIGURED',
        'Authentication is unavailable because Supabase is not configured on the server.',
      ),
    );
    return;
  }

  const token = extractBearerToken(req);
  if (!token) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is required.'));
    return;
  }

  const supabase = createAnonSupabaseClient();
  if (!supabase) {
    next(new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase client unavailable.'));
    return;
  }

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    next(new AppError(401, 'INVALID_TOKEN', 'Your session is invalid or has expired.'));
    return;
  }

  req.user = {
    id: data.user.id,
    email: data.user.email,
  };
  req.accessToken = token;
  next();
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = extractBearerToken(req);
  if (!token || !isSupabaseConfigured()) {
    next();
    return;
  }

  const supabase = createAnonSupabaseClient();
  if (!supabase) {
    next();
    return;
  }

  const { data } = await supabase.auth.getUser(token);
  if (data.user) {
    req.user = {
      id: data.user.id,
      email: data.user.email,
    };
    req.accessToken = token;
  }
  next();
}
