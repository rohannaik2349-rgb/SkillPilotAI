import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import type { PracticeEvaluation, PracticeQuestion, QuestionType } from '@skillpilot/shared';
import { optionalAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { resolveProviderKey } from '../services/providerKeys.js';
import { createUserSupabaseClient } from '../services/supabase.js';
import { heuristicClassifyTopic } from '../services/ai/topicClassifier.js';
import { generateGeminiJson } from '../services/ai/gemini.js';

export const practiceRouter = Router();

const generateQuestionSchema = z.object({
  topic: z.string().trim().min(2).max(200),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']).default('beginner'),
  questionType: z
    .enum([
      'auto',
      'multiple_choice',
      'true_false',
      'fill_in_blank',
      'short_answer',
      'long_answer',
      'coding',
      'numerical',
      'scenario',
    ])
    .default('auto'),
  previousPrompts: z.array(z.string().max(500)).max(30).default([]),
  sessionId: z.string().uuid().optional(),
});

practiceRouter.post('/question', optionalAuth, async (req, res, next) => {
  try {
    const body = generateQuestionSchema.parse(req.body);
    const geminiCred = await resolveProviderKey('gemini', req.accessToken, req.user?.id);
    if (!geminiCred) {
      throw new AppError(
        422,
        'GEMINI_NOT_CONFIGURED',
        'Gemini API key is required to generate dynamic practice questions.',
      );
    }

    const classification = heuristicClassifyTopic(body.topic, body.difficulty);

    let chosenType: QuestionType | 'auto' = body.questionType;
    if (chosenType === 'coding' && !classification.requiresCode) {
      chosenType = 'scenario';
    }

    const typeInstruction =
      chosenType === 'auto'
        ? classification.requiresCode
          ? 'Choose an appropriate type from: multiple_choice, short_answer, coding, scenario.'
          : 'Choose an appropriate type from: multiple_choice, true_false, fill_in_blank, short_answer, numerical, scenario. Do NOT choose coding.'
        : `Use question type "${chosenType}".`;

    const avoidList =
      body.previousPrompts.length > 0
        ? `\nDo NOT repeat or closely paraphrase any of these already-asked questions:\n- ${body.previousPrompts.join('\n- ')}`
        : '';

    const generated = await generateGeminiJson<{
      type: QuestionType;
      prompt: string;
      options?: string[];
      starterCode?: string;
      language?: string;
      hint: string;
    }>({
      apiKey: geminiCred.apiKey,
      temperature: 0.7,
      prompt: `Generate ONE fresh practice question on "${body.topic}" (domain: ${classification.domain}, difficulty: ${body.difficulty}).
${typeInstruction}
${avoidList}

Rules:
- For multiple_choice, include 4 distinct options in "options".
- For true_false, include ["True", "False"] in "options".
- For coding, include optional "starterCode" and "language".
- Include a helpful "hint" that guides the student WITHOUT giving away the answer.
- Return valid JSON:
{
  "type": "multiple_choice" | "true_false" | "fill_in_blank" | "short_answer" | "long_answer" | "coding" | "numerical" | "scenario",
  "prompt": string,
  "options"?: string[],
  "starterCode"?: string,
  "language"?: string,
  "hint": string
}`,
    });

    let activeSessionId = body.sessionId;
    if (!activeSessionId && req.user && req.accessToken) {
      const supabase = createUserSupabaseClient(req.accessToken);
      if (supabase) {
        const { data } = await supabase
          .from('practice_sessions')
          .insert({
            user_id: req.user.id,
            topic: body.topic,
            subject: classification.domain,
            difficulty: body.difficulty,
          })
          .select('id')
          .single();
        activeSessionId = data?.id;
      }
    }

    const question: PracticeQuestion = {
      id: crypto.randomUUID(),
      topic: body.topic,
      subject: classification.domain,
      difficulty: body.difficulty,
      type: generated.type,
      prompt: generated.prompt,
      options: generated.options,
      starterCode: generated.starterCode,
      language: generated.language,
      hint: generated.hint,
    };

    res.json({
      ok: true,
      data: {
        sessionId: activeSessionId ?? null,
        question,
      },
    });
  } catch (err) {
    next(err);
  }
});

const evaluateSchema = z.object({
  sessionId: z.string().uuid().optional().nullable(),
  questionId: z.string(),
  topic: z.string().trim().min(1).max(200),
  questionType: z.string().min(1).max(50),
  questionPrompt: z.string().min(1).max(2000),
  userAnswer: z.string().trim().min(1).max(8000),
});

practiceRouter.post('/evaluate', optionalAuth, async (req, res, next) => {
  try {
    const body = evaluateSchema.parse(req.body);
    const geminiCred = await resolveProviderKey('gemini', req.accessToken, req.user?.id);
    if (!geminiCred) {
      throw new AppError(422, 'GEMINI_NOT_CONFIGURED', 'Gemini API key is required.');
    }

    const evaluation = await generateGeminiJson<Omit<PracticeEvaluation, 'questionId'>>({
      apiKey: geminiCred.apiKey,
      temperature: 0.2,
      prompt: `Evaluate the student's answer semantically (accept correct reasoning even if wording differs from a textbook).
Topic: ${body.topic}
Question (${body.questionType}): ${body.questionPrompt}
Student Answer: ${body.userAnswer}

Return valid JSON:
{
  "isCorrect": boolean,
  "score": number (0 to 100),
  "feedback": string (constructive feedback on the student's specific answer),
  "correctExplanation": string (clear explanation of the right concept/solution),
  "weakAreaTag": string (short 2-4 word sub-topic tag)
}`,
    });

    const result: PracticeEvaluation = {
      questionId: body.questionId,
      isCorrect: Boolean(evaluation.isCorrect),
      score: Math.max(0, Math.min(100, Math.round(evaluation.score))),
      feedback: evaluation.feedback,
      correctExplanation: evaluation.correctExplanation,
      weakAreaTag: evaluation.weakAreaTag,
    };

    if (body.sessionId && req.user && req.accessToken) {
      const supabase = createUserSupabaseClient(req.accessToken);
      if (supabase) {
        await supabase.from('practice_attempts').insert({
          session_id: body.sessionId,
          user_id: req.user.id,
          question_type: body.questionType,
          question_prompt: body.questionPrompt,
          user_answer: body.userAnswer,
          is_correct: result.isCorrect,
          score: result.score,
          feedback: result.feedback,
          weak_area_tag: result.weakAreaTag ?? null,
        });
      }
    }

    res.json({ ok: true, data: result });
  } catch (err) {
    next(err);
  }
});
