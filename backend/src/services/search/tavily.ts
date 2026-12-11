import type { CitationSource } from '@skillpilot/shared';
import { AppError } from '../../middleware/errorHandler.js';

export async function searchWebWithTavily(params: {
  apiKey: string;
  query: string;
  maxResults?: number;
}): Promise<CitationSource[]> {
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: params.apiKey,
      query: params.query,
      max_results: params.maxResults ?? 5,
      include_answer: false,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new AppError(401, 'TAVILY_INVALID_KEY', 'Tavily API key is invalid.');
    }
    if (res.status === 429) {
      throw new AppError(429, 'TAVILY_QUOTA_EXCEEDED', 'Tavily search quota exceeded.');
    }
    throw new AppError(502, 'TAVILY_ERROR', `Tavily search failed with HTTP ${res.status}.`);
  }

  const json = (await res.json()) as {
    results?: Array<{ title?: string; url?: string; content?: string }>;
  };

  return (json.results ?? [])
    .filter((r) => Boolean(r.url && r.title))
    .map((r) => ({
      title: r.title!.trim(),
      url: r.url!.trim(),
      snippet: r.content?.trim(),
    }));
}
