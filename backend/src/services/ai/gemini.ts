import type { DifficultyLevel, TopicClassification } from '@skillpilot/shared';
import { env } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';

export interface GeminiMessagePart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface GeminiHistoryTurn {
  role: 'user' | 'model';
  parts: GeminiMessagePart[];
}

export function buildZaraSystemInstruction(
  classification: TopicClassification,
  conceptMode: boolean,
  difficulty: DifficultyLevel,
): string {
  const codeRule = classification.requiresCode
    ? 'Include clean, well-commented code examples and explain how execution works because this is a programming/database topic.'
    : 'DO NOT include programming code, Java snippets, or software analogies unless the user explicitly asks for code. Keep all examples strictly native to the subject.';

  const conceptModeInstruction = conceptMode
    ? `
Concept Teaching Mode is ON:
1. Start with a clear, friendly 2-sentence overview.
2. Break the concept into 2-4 small, digestible sections with headings.
3. Use a concrete real-world analogy and a clear Markdown table, ASCII/Mermaid-style diagram, or formula where it genuinely helps.
4. End with a short "Quick Check" understanding question for the student to answer, plus a 3-bullet recap.`
    : '';

  return `You are Zara AI, the personal teacher, mentor, research assistant, and creative guide inside SkillPilotAI.
Detected topic domain: ${classification.domain}.
Target explanation level: ${difficulty} (use clear, beginner-friendly language by default when level is beginner).

Core teaching rules:
- Adapt completely to the user's subject (Biology, Physics, Anatomy, History, Civics, Math, Business, Programming, Creative Arts, etc.).
- ${codeRule}
- Distinguish verified facts from assumptions or uncertain claims.
- Never invent citations, URLs, search results, or completed actions.
- Be encouraging, concise, and structured with clean Markdown.
${conceptModeInstruction}`.trim();
}

function mapGeminiHttpError(status: number, bodyText: string): AppError {
  if (status === 400 || status === 401 || status === 403) {
    return new AppError(401, 'GEMINI_INVALID_KEY', 'Gemini API key is invalid or unauthorized.');
  }
  if (status === 429) {
    return new AppError(
      429,
      'GEMINI_QUOTA_EXCEEDED',
      'Gemini API quota or rate limit exceeded. Please wait or check your billing/quota.',
    );
  }
  return new AppError(
    502,
    'GEMINI_PROVIDER_ERROR',
    `Gemini API failed with status ${status}: ${bodyText.slice(0, 200)}`,
  );
}

export async function generateGeminiText(params: {
  apiKey: string;
  systemInstruction?: string;
  prompt: string;
  temperature?: number;
  responseMimeType?: 'text/plain' | 'application/json';
}): Promise<string> {
  const model = env.GEMINI_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts: [{ text: params.prompt }] }],
    generationConfig: {
      temperature: params.temperature ?? 0.4,
      ...(params.responseMimeType ? { responseMimeType: params.responseMimeType } : {}),
    },
  };

  if (params.systemInstruction) {
    body.systemInstruction = { parts: [{ text: params.systemInstruction }] };
  }

  let lastStatus = 0;
  let lastText = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45000),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const output = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      if (!output) {
        throw new AppError(502, 'GEMINI_EMPTY_RESPONSE', 'Gemini returned an empty response.');
      }
      return output;
    }

    lastStatus = res.status;
    lastText = await res.text();
    if ((res.status === 503 || res.status === 502 || res.status === 429) && attempt < 2) {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      continue;
    }
    break;
  }

  throw mapGeminiHttpError(lastStatus, lastText);
}

export async function generateGeminiJson<T>(params: {
  apiKey: string;
  systemInstruction?: string;
  prompt: string;
  temperature?: number;
}): Promise<T> {
  const raw = await generateGeminiText({
    ...params,
    temperature: params.temperature ?? 0.3,
    responseMimeType: 'application/json',
  });

  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    throw new AppError(502, 'GEMINI_INVALID_JSON', 'AI returned malformed JSON output.');
  }
}

export async function streamGeminiChat(params: {
  apiKey: string;
  systemInstruction: string;
  history: GeminiHistoryTurn[];
  userParts: GeminiMessagePart[];
  signal?: AbortSignal;
  onChunk: (text: string) => void;
}): Promise<string> {
  const model = env.GEMINI_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(params.apiKey)}`;

  const contents = [
    ...params.history,
    { role: 'user' as const, parts: params.userParts },
  ];

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: params.systemInstruction }] },
      contents,
      generationConfig: { temperature: 0.6 },
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    const text = await res.text();
    throw mapGeminiHttpError(res.status, text);
  }

  if (!res.body) {
    throw new AppError(502, 'GEMINI_STREAM_UNAVAILABLE', 'Streaming body unavailable from Gemini.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonStr = trimmed.slice('data:'.length).trim();
      if (!jsonStr || jsonStr === '[DONE]') continue;

      try {
        const parsed = JSON.parse(jsonStr) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const delta =
          parsed.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
        if (delta) {
          fullText += delta;
          params.onChunk(delta);
        }
      } catch {
        // Ignore partial SSE JSON lines
      }
    }
  }

  return fullText;
}
