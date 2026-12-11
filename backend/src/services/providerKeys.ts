import type { ProviderConnectionStatus, ProviderName } from '@skillpilot/shared';
import { env } from '../config/env.js';
import { decryptSecret, encryptSecret } from './crypto.js';
import { createUserSupabaseClient } from './supabase.js';

export const SUPPORTED_PROVIDERS: ProviderName[] = ['gemini', 'tavily', 'veo', 'elevenlabs'];

function getServerEnvKey(provider: ProviderName): string | undefined {
  switch (provider) {
    case 'gemini':
      return env.GEMINI_API_KEY || undefined;
    case 'tavily':
      return env.TAVILY_API_KEY || undefined;
    case 'veo':
      return env.GEMINI_API_KEY || undefined;
    case 'elevenlabs':
      return env.ELEVENLABS_API_KEY || undefined;
  }
}

export async function testProviderCredential(
  provider: ProviderName,
  apiKey: string,
): Promise<{ status: ProviderConnectionStatus['status']; message: string }> {
  try {
    if (provider === 'gemini' || provider === 'veo') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        if (provider === 'veo') {
          const json = (await res.json()) as { models?: Array<{ name?: string }> };
          const hasVeo = (json.models ?? []).some((m) => m.name?.toLowerCase().includes('veo'));
          return hasVeo
            ? { status: 'connected', message: 'Veo model access verified.' }
            : {
                status: 'error',
                message:
                  'Gemini API key is valid, but no Veo video model was listed for this key/region.',
              };
        }
        return { status: 'connected', message: 'Gemini API key verified.' };
      }
      if (res.status === 429) {
        return { status: 'quota_exceeded', message: 'Gemini API quota exceeded.' };
      }
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        return { status: 'invalid', message: 'Invalid or unauthorized Gemini API key.' };
      }
      return { status: 'error', message: `Gemini returned HTTP ${res.status}.` };
    }

    if (provider === 'tavily') {
      const res = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: apiKey,
          query: 'test',
          max_results: 1,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return { status: 'connected', message: 'Tavily search key verified.' };
      if (res.status === 429) return { status: 'quota_exceeded', message: 'Tavily quota exceeded.' };
      if (res.status === 401 || res.status === 403) {
        return { status: 'invalid', message: 'Invalid Tavily API key.' };
      }
      return { status: 'error', message: `Tavily returned HTTP ${res.status}.` };
    }

    if (provider === 'elevenlabs') {
      const res = await fetch('https://api.elevenlabs.io/v1/user', {
        headers: { 'xi-api-key': apiKey },
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return { status: 'connected', message: 'ElevenLabs API key verified.' };
      if (res.status === 429) return { status: 'quota_exceeded', message: 'ElevenLabs quota exceeded.' };
      if (res.status === 401 || res.status === 403) {
        return { status: 'invalid', message: 'Invalid ElevenLabs API key.' };
      }
      return { status: 'error', message: `ElevenLabs returned HTTP ${res.status}.` };
    }

    return { status: 'error', message: 'Unsupported provider.' };
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Network error testing provider.',
    };
  }
}

export async function resolveProviderKey(
  provider: ProviderName,
  accessToken?: string,
  userId?: string,
): Promise<{ apiKey: string; source: 'user' | 'server_env' } | null> {
  if (accessToken && userId) {
    const supabase = createUserSupabaseClient(accessToken);
    if (supabase) {
      const { data } = await supabase
        .from('user_api_keys')
        .select('encrypted_key, iv, auth_tag')
        .eq('user_id', userId)
        .eq('provider', provider)
        .maybeSingle();

      if (data?.encrypted_key && data.iv && data.auth_tag) {
        const decrypted = decryptSecret({
          encryptedKey: data.encrypted_key,
          iv: data.iv,
          authTag: data.auth_tag,
        });
        return { apiKey: decrypted, source: 'user' };
      }
    }
  }

  const serverKey = getServerEnvKey(provider);
  if (serverKey) {
    return { apiKey: serverKey, source: 'server_env' };
  }

  return null;
}

export async function listProviderStatuses(
  accessToken: string,
  userId: string,
): Promise<ProviderConnectionStatus[]> {
  const supabase = createUserSupabaseClient(accessToken);
  const userKeysMap = new Map<
    ProviderName,
    { status: ProviderConnectionStatus['status']; lastCheckedAt?: string }
  >();

  if (supabase) {
    const { data } = await supabase
      .from('user_api_keys')
      .select('provider, status, last_checked_at')
      .eq('user_id', userId);

    for (const row of data ?? []) {
      userKeysMap.set(row.provider as ProviderName, {
        status: row.status as ProviderConnectionStatus['status'],
        lastCheckedAt: row.last_checked_at ?? undefined,
      });
    }
  }

  return SUPPORTED_PROVIDERS.map((provider) => {
    const userRow = userKeysMap.get(provider);
    if (userRow) {
      return {
        provider,
        configured: true,
        source: 'user',
        status: userRow.status,
        lastCheckedAt: userRow.lastCheckedAt,
      };
    }

    const serverKey = getServerEnvKey(provider);
    if (serverKey) {
      return {
        provider,
        configured: true,
        source: 'server_env',
        status: 'connected',
        message: 'Using server-configured credential.',
      };
    }

    return {
      provider,
      configured: false,
      source: 'none',
      status: 'missing',
      message: 'Not configured.',
    };
  });
}

export async function saveAndTestUserProviderKey(
  accessToken: string,
  userId: string,
  provider: ProviderName,
  rawApiKey: string,
): Promise<ProviderConnectionStatus> {
  const testResult = await testProviderCredential(provider, rawApiKey);
  const encrypted = encryptSecret(rawApiKey);
  const now = new Date().toISOString();

  const supabase = createUserSupabaseClient(accessToken);
  if (!supabase) {
    throw new Error('Supabase client unavailable.');
  }

  const dbStatus = testResult.status === 'missing' ? 'error' : testResult.status;

  const { error } = await supabase.from('user_api_keys').upsert(
    {
      user_id: userId,
      provider,
      encrypted_key: encrypted.encryptedKey,
      iv: encrypted.iv,
      auth_tag: encrypted.authTag,
      status: dbStatus,
      last_checked_at: now,
    },
    { onConflict: 'user_id,provider' },
  );

  if (error) {
    throw new Error(error.message);
  }

  return {
    provider,
    configured: true,
    source: 'user',
    status: testResult.status,
    lastCheckedAt: now,
    message: testResult.message,
  };
}

export async function deleteUserProviderKey(
  accessToken: string,
  userId: string,
  provider: ProviderName,
): Promise<void> {
  const supabase = createUserSupabaseClient(accessToken);
  if (!supabase) throw new Error('Supabase client unavailable.');

  const { error } = await supabase
    .from('user_api_keys')
    .delete()
    .eq('user_id', userId)
    .eq('provider', provider);

  if (error) throw new Error(error.message);
}
