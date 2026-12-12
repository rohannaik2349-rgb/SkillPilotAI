import type { ApiResponse, HealthStatus } from '@skillpilot/shared';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export function resolveApiUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  if (pathOrUrl.startsWith('/api/') && API_BASE.endsWith('/api')) {
    return `${API_BASE}${pathOrUrl.slice(4)}`;
  }
  if (pathOrUrl.startsWith('/api') && API_BASE.endsWith('/api')) {
    return `${API_BASE}${pathOrUrl.slice(4)}`;
  }
  return `${API_BASE}${pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`}`;
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit & { accessToken?: string | null },
): Promise<T> {
  const { accessToken, ...fetchInit } = init ?? {};
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((fetchInit.headers as Record<string, string> | undefined) ?? {}),
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...fetchInit,
    headers,
  });

  const json = (await response.json()) as ApiResponse<T>;
  if (!response.ok || !json.ok) {
    const message = !json.ok ? json.error.message : `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  return json.data;
}

export function fetchHealth(): Promise<HealthStatus> {
  return apiFetch<HealthStatus>('/health');
}
