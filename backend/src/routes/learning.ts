import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { resolveProviderKey } from '../services/providerKeys.js';
import { createUserSupabaseClient } from '../services/supabase.js';
import { heuristicClassifyTopic } from '../services/ai/topicClassifier.js';
import { generateGeminiJson, generateGeminiText } from '../services/ai/gemini.js';
import { searchWebWithTavily } from '../services/search/tavily.js';

export const learningRouter = Router();

const lessonRequestSchema = z.object({
  topic: z.string().trim().min(2).max(200),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']).default('beginner'),
});

interface StructuredLesson {
  title: string;
  subject: string;
  domain: string;
  overview: string;
  analogy: string;
  sections: Array<{
    heading: string;
    explanation: string;
    keyPoint: string;
    codeExample?: string;
    formula?: string;
  }>;
  recapBullets: string[];
  checkQuestion: string;
}

learningRouter.post('/lesson', optionalAuth, async (req, res, next) => {
  try {
    const { topic, difficulty } = lessonRequestSchema.parse(req.body);
    const geminiCred = await resolveProviderKey('gemini', req.accessToken, req.user?.id);
    if (!geminiCred) {
      throw new AppError(
        422,
        'GEMINI_NOT_CONFIGURED',
        'Gemini API key is required. Configure GEMINI_API_KEY on the server or in Settings.',
      );
    }

    const classification = heuristicClassifyTopic(topic, difficulty);
    const codeRule = classification.requiresCode
      ? 'Include concise codeExample in relevant sections.'
      : 'Omit codeExample completely; do NOT include programming code.';

    const lesson = await generateGeminiJson<StructuredLesson>({
      apiKey: geminiCred.apiKey,
      prompt: `Create a structured ${difficulty}-level lesson on "${topic}" (domain: ${classification.domain}).
${codeRule}
Return valid JSON matching:
{
  "title": string,
  "subject": string,
  "domain": "${classification.domain}",
  "overview": string,
  "analogy": string,
  "sections": [{ "heading": string, "explanation": string, "keyPoint": string, "codeExample"?: string, "formula"?: string }],
  "recapBullets": [string, string, string],
  "checkQuestion": string
}`,
    });

    res.json({ ok: true, data: lesson });
  } catch (err) {
    next(err);
  }
});

const researchRequestSchema = z.object({
  query: z.string().trim().min(2).max(300),
});

learningRouter.post('/research', optionalAuth, async (req, res, next) => {
  try {
    const { query } = researchRequestSchema.parse(req.body);

    const tavilyCred = await resolveProviderKey('tavily', req.accessToken, req.user?.id);
    if (!tavilyCred) {
      throw new AppError(
        422,
        'TAVILY_NOT_CONFIGURED',
        'Tavily Search API key is required for web research. Add TAVILY_API_KEY on the server or in Settings.',
      );
    }

    const sources = await searchWebWithTavily({ apiKey: tavilyCred.apiKey, query, maxResults: 5 });

    const geminiCred = await resolveProviderKey('gemini', req.accessToken, req.user?.id);
    let summaryMarkdown = '';
    if (geminiCred && sources.length > 0) {
      const sourceContext = sources
        .map((s, idx) => `[${idx + 1}] ${s.title} (${s.url})\n${s.snippet ?? ''}`)
        .join('\n\n');

      summaryMarkdown = await generateGeminiText({
        apiKey: geminiCred.apiKey,
        prompt: `Research query: "${query}"

Sources:
${sourceContext}

Write a clear, objective research brief using ONLY the sources above.
- Cite sources inline like [1], [2].
- Clearly separate "Sourced Facts" from "Synthesis & Open Questions".
- Never invent URLs or facts not present in the sources.`,
      });
    }

    res.json({
      ok: true,
      data: {
        query,
        sources,
        summaryMarkdown,
      },
    });
  } catch (err) {
    next(err);
  }
});

const generateNotesSchema = z.object({
  topic: z.string().trim().min(2).max(200),
  sourceMaterial: z.string().max(25000).optional(),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']).default('beginner'),
});

learningRouter.post('/notes/generate', optionalAuth, async (req, res, next) => {
  try {
    const { topic, sourceMaterial, difficulty } = generateNotesSchema.parse(req.body);
    const geminiCred = await resolveProviderKey('gemini', req.accessToken, req.user?.id);
    if (!geminiCred) {
      throw new AppError(422, 'GEMINI_NOT_CONFIGURED', 'Gemini API key is required.');
    }

    const classification = heuristicClassifyTopic(topic, difficulty);
    const contentMarkdown = await generateGeminiText({
      apiKey: geminiCred.apiKey,
      prompt: `Generate clean, structured study notes in Markdown for "${topic}" (domain: ${classification.domain}, level: ${difficulty}).
${sourceMaterial ? `Base the notes primarily on this material:\n${sourceMaterial}\n` : ''}
Include:
1. Key Definitions
2. Core Concepts & Explanation
3. Real-World Examples
4. Quick Revision Summary
${classification.requiresCode ? '5. Key Syntax / Code Patterns' : 'Do NOT include programming code.'}`,
    });

    res.json({
      ok: true,
      data: {
        title: topic,
        subject: classification.domain,
        content_markdown: contentMarkdown,
      },
    });
  } catch (err) {
    next(err);
  }
});

learningRouter.get('/notes', requireAuth, async (req, res, next) => {
  try {
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');

    const { data, error } = await supabase
      .from('learning_notes')
      .select('id, title, subject, content_markdown, tags, created_at, updated_at')
      .eq('user_id', req.user!.id)
      .order('updated_at', { ascending: false });

    if (error) throw new AppError(500, 'NOTES_FETCH_ERROR', error.message);
    res.json({ ok: true, data: data ?? [] });
  } catch (err) {
    next(err);
  }
});

const saveNoteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  subject: z.string().trim().min(1).max(120),
  content_markdown: z.string().min(1).max(100000),
  tags: z.array(z.string().max(40)).max(10).default([]),
});

learningRouter.post('/notes', requireAuth, async (req, res, next) => {
  try {
    const body = saveNoteSchema.parse(req.body);
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');

    const { data, error } = await supabase
      .from('learning_notes')
      .insert({
        user_id: req.user!.id,
        ...body,
      })
      .select('id, title, subject, content_markdown, tags, created_at, updated_at')
      .single();

    if (error) throw new AppError(500, 'NOTE_SAVE_ERROR', error.message);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

learningRouter.patch('/notes/:id', requireAuth, async (req, res, next) => {
  try {
    const body = saveNoteSchema.partial().parse(req.body);
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');

    const { data, error } = await supabase
      .from('learning_notes')
      .update(body)
      .eq('id', req.params.id)
      .eq('user_id', req.user!.id)
      .select('id, title, subject, content_markdown, tags, created_at, updated_at')
      .single();

    if (error) throw new AppError(404, 'NOTE_NOT_FOUND', error.message);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

learningRouter.delete('/notes/:id', requireAuth, async (req, res, next) => {
  try {
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');

    const { error } = await supabase
      .from('learning_notes')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', req.user!.id);

    if (error) throw new AppError(500, 'NOTE_DELETE_ERROR', error.message);
    res.json({ ok: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});
