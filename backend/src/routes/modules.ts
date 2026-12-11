import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { resolveProviderKey } from '../services/providerKeys.js';
import { createUserSupabaseClient } from '../services/supabase.js';
import { generateGeminiJson, generateGeminiText } from '../services/ai/gemini.js';

export const modulesRouter = Router();

// ----------------------------------------------------------------------------
// 1. Quiz Generator
// ----------------------------------------------------------------------------
const quizSchema = z.object({
  topic: z.string().trim().min(2).max(200),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']).default('beginner'),
  count: z.coerce.number().int().min(3).max(15).default(5),
});

modulesRouter.post('/quizzes/generate', optionalAuth, async (req, res, next) => {
  try {
    const { topic, difficulty, count } = quizSchema.parse(req.body);
    const geminiCred = await resolveProviderKey('gemini', req.accessToken, req.user?.id);
    if (!geminiCred) {
      throw new AppError(422, 'GEMINI_NOT_CONFIGURED', 'Gemini API key is required.');
    }

    const quiz = await generateGeminiJson<{
      title: string;
      questions: Array<{
        id: string;
        prompt: string;
        options: string[];
        correctIndex: number;
        explanation: string;
      }>;
    }>({
      apiKey: geminiCred.apiKey,
      temperature: 0.5,
      prompt: `Generate a ${count}-question multiple-choice quiz on "${topic}" at ${difficulty} level.
Return valid JSON:
{
  "title": string,
  "questions": [
    {
      "id": "q1",
      "prompt": string,
      "options": [string, string, string, string],
      "correctIndex": 0,
      "explanation": string
    }
  ]
}`,
    });

    res.json({ ok: true, data: quiz });
  } catch (err) {
    next(err);
  }
});

// ----------------------------------------------------------------------------
// 2. Flashcards
// ----------------------------------------------------------------------------
const flashcardGenSchema = z.object({
  topic: z.string().trim().min(2).max(200),
  count: z.coerce.number().int().min(3).max(20).default(8),
});

modulesRouter.post('/flashcards/generate', optionalAuth, async (req, res, next) => {
  try {
    const { topic, count } = flashcardGenSchema.parse(req.body);
    const geminiCred = await resolveProviderKey('gemini', req.accessToken, req.user?.id);
    if (!geminiCred) {
      throw new AppError(422, 'GEMINI_NOT_CONFIGURED', 'Gemini API key is required.');
    }

    const deck = await generateGeminiJson<{
      title: string;
      subject: string;
      cards: Array<{ front: string; back: string }>;
    }>({
      apiKey: geminiCred.apiKey,
      prompt: `Generate ${count} active-recall flashcards for "${topic}".
Return valid JSON:
{
  "title": string,
  "subject": string,
  "cards": [{ "front": string, "back": string }]
}`,
    });

    res.json({ ok: true, data: deck });
  } catch (err) {
    next(err);
  }
});

modulesRouter.get('/flashcards', requireAuth, async (req, res, next) => {
  try {
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');
    const { data, error } = await supabase
      .from('flashcard_decks')
      .select('id, title, subject, cards, updated_at')
      .eq('user_id', req.user!.id)
      .order('updated_at', { ascending: false });
    if (error) throw new AppError(500, 'FLASHCARDS_FETCH_ERROR', error.message);
    res.json({ ok: true, data: data ?? [] });
  } catch (err) {
    next(err);
  }
});

const saveDeckSchema = z.object({
  title: z.string().trim().min(1).max(200),
  subject: z.string().trim().min(1).max(100),
  cards: z.array(z.object({ front: z.string(), back: z.string() })).min(1).max(50),
});

modulesRouter.post('/flashcards', requireAuth, async (req, res, next) => {
  try {
    const body = saveDeckSchema.parse(req.body);
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');
    const { data, error } = await supabase
      .from('flashcard_decks')
      .insert({ user_id: req.user!.id, ...body })
      .select('id, title, subject, cards, updated_at')
      .single();
    if (error) throw new AppError(500, 'FLASHCARDS_SAVE_ERROR', error.message);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

modulesRouter.delete('/flashcards/:id', requireAuth, async (req, res, next) => {
  try {
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');
    const { error } = await supabase
      .from('flashcard_decks')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', req.user!.id);
    if (error) throw new AppError(500, 'FLASHCARDS_DELETE_ERROR', error.message);
    res.json({ ok: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

// ----------------------------------------------------------------------------
// 3. Code Mentor
// ----------------------------------------------------------------------------
const codeMentorSchema = z.object({
  language: z.string().trim().min(1).max(40),
  action: z.enum(['explain', 'debug', 'improve', 'exercise']),
  codeOrTopic: z.string().trim().min(2).max(15000),
  errorMessage: z.string().max(2000).optional(),
});

modulesRouter.post('/code-mentor/analyze', optionalAuth, async (req, res, next) => {
  try {
    const body = codeMentorSchema.parse(req.body);
    const geminiCred = await resolveProviderKey('gemini', req.accessToken, req.user?.id);
    if (!geminiCred) {
      throw new AppError(422, 'GEMINI_NOT_CONFIGURED', 'Gemini API key is required.');
    }

    const actionPrompts: Record<typeof body.action, string> = {
      explain: `Explain this ${body.language} code step-by-step in clear terms:\n\`\`\`${body.language}\n${body.codeOrTopic}\n\`\`\``,
      debug: `Find and fix bugs in this ${body.language} code.${body.errorMessage ? `\nError message:\n${body.errorMessage}` : ''}\n\`\`\`${body.language}\n${body.codeOrTopic}\n\`\`\``,
      improve: `Review and suggest cleaner, more idiomatic improvements for this ${body.language} code:\n\`\`\`${body.language}\n${body.codeOrTopic}\n\`\`\``,
      exercise: `Create a practical ${body.language} coding exercise on "${body.codeOrTopic}" with problem statement, sample input/output, and hints (do not give the full solution immediately).`,
    };

    const markdown = await generateGeminiText({
      apiKey: geminiCred.apiKey,
      prompt: actionPrompts[body.action],
    });

    res.json({ ok: true, data: { markdown } });
  } catch (err) {
    next(err);
  }
});

// ----------------------------------------------------------------------------
// 4. Study Planner
// ----------------------------------------------------------------------------
modulesRouter.get('/planner', requireAuth, async (req, res, next) => {
  try {
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');
    const { data, error } = await supabase
      .from('study_tasks')
      .select('id, subject, title, target_date, duration_minutes, completed, created_at')
      .eq('user_id', req.user!.id)
      .order('created_at', { ascending: false });
    if (error) throw new AppError(500, 'PLANNER_FETCH_ERROR', error.message);
    res.json({ ok: true, data: data ?? [] });
  } catch (err) {
    next(err);
  }
});

const taskSchema = z.object({
  subject: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1).max(200),
  target_date: z.string().optional().nullable(),
  duration_minutes: z.coerce.number().int().min(5).max(480).default(30),
  completed: z.boolean().default(false),
});

modulesRouter.post('/planner', requireAuth, async (req, res, next) => {
  try {
    const body = taskSchema.parse(req.body);
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');
    const { data, error } = await supabase
      .from('study_tasks')
      .insert({ user_id: req.user!.id, ...body })
      .select('id, subject, title, target_date, duration_minutes, completed, created_at')
      .single();
    if (error) throw new AppError(500, 'PLANNER_CREATE_ERROR', error.message);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

modulesRouter.patch('/planner/:id', requireAuth, async (req, res, next) => {
  try {
    const body = taskSchema.partial().parse(req.body);
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');
    const { data, error } = await supabase
      .from('study_tasks')
      .update(body)
      .eq('id', req.params.id)
      .eq('user_id', req.user!.id)
      .select('id, subject, title, target_date, duration_minutes, completed, created_at')
      .single();
    if (error) throw new AppError(404, 'TASK_NOT_FOUND', error.message);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

modulesRouter.delete('/planner/:id', requireAuth, async (req, res, next) => {
  try {
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');
    const { error } = await supabase
      .from('study_tasks')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', req.user!.id);
    if (error) throw new AppError(500, 'TASK_DELETE_ERROR', error.message);
    res.json({ ok: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

// ----------------------------------------------------------------------------
// 5. Career & Placement Preparation
// ----------------------------------------------------------------------------
const careerRoadmapSchema = z.object({
  targetRole: z.string().trim().min(2).max(150),
  focusArea: z.enum(['roadmap', 'interview_prep', 'resume_tips', 'aptitude']).default('roadmap'),
});

modulesRouter.post('/career/guidance', optionalAuth, async (req, res, next) => {
  try {
    const { targetRole, focusArea } = careerRoadmapSchema.parse(req.body);
    const geminiCred = await resolveProviderKey('gemini', req.accessToken, req.user?.id);
    if (!geminiCred) {
      throw new AppError(422, 'GEMINI_NOT_CONFIGURED', 'Gemini API key is required.');
    }

    const markdown = await generateGeminiText({
      apiKey: geminiCred.apiKey,
      prompt: `Provide practical, structured career & placement guidance for target role: "${targetRole}".
Focus area: ${focusArea}.
Include concrete milestones, core skills, interview preparation tips, and sample practice questions.`,
    });

    res.json({ ok: true, data: { markdown } });
  } catch (err) {
    next(err);
  }
});

modulesRouter.get('/career/applications', requireAuth, async (req, res, next) => {
  try {
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');
    const { data, error } = await supabase
      .from('placement_applications')
      .select('id, company_name, role_title, status, deadline, notes, created_at')
      .eq('user_id', req.user!.id)
      .order('created_at', { ascending: false });
    if (error) throw new AppError(500, 'APPLICATIONS_FETCH_ERROR', error.message);
    res.json({ ok: true, data: data ?? [] });
  } catch (err) {
    next(err);
  }
});

const applicationSchema = z.object({
  company_name: z.string().trim().min(1).max(120),
  role_title: z.string().trim().min(1).max(120),
  status: z.enum(['planned', 'applied', 'interviewing', 'offer', 'rejected']).default('planned'),
  deadline: z.string().optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
});

modulesRouter.post('/career/applications', requireAuth, async (req, res, next) => {
  try {
    const body = applicationSchema.parse(req.body);
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');
    const { data, error } = await supabase
      .from('placement_applications')
      .insert({ user_id: req.user!.id, ...body })
      .select('id, company_name, role_title, status, deadline, notes, created_at')
      .single();
    if (error) throw new AppError(500, 'APPLICATION_CREATE_ERROR', error.message);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

modulesRouter.patch('/career/applications/:id', requireAuth, async (req, res, next) => {
  try {
    const body = applicationSchema.partial().parse(req.body);
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');
    const { data, error } = await supabase
      .from('placement_applications')
      .update(body)
      .eq('id', req.params.id)
      .eq('user_id', req.user!.id)
      .select('id, company_name, role_title, status, deadline, notes, created_at')
      .single();
    if (error) throw new AppError(404, 'APPLICATION_NOT_FOUND', error.message);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

modulesRouter.delete('/career/applications/:id', requireAuth, async (req, res, next) => {
  try {
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');
    const { error } = await supabase
      .from('placement_applications')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', req.user!.id);
    if (error) throw new AppError(500, 'APPLICATION_DELETE_ERROR', error.message);
    res.json({ ok: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});
