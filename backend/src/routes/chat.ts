import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { resolveProviderKey } from '../services/providerKeys.js';
import { createUserSupabaseClient } from '../services/supabase.js';
import { heuristicClassifyTopic } from '../services/ai/topicClassifier.js';
import {
  buildZaraSystemInstruction,
  streamGeminiChat,
  type GeminiHistoryTurn,
  type GeminiMessagePart,
} from '../services/ai/gemini.js';

export const chatRouter = Router();

chatRouter.get('/conversations', requireAuth, async (req, res, next) => {
  try {
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');

    const { data, error } = await supabase
      .from('conversations')
      .select('id, user_id, title, subject, created_at, updated_at')
      .eq('user_id', req.user!.id)
      .order('updated_at', { ascending: false });

    if (error) throw new AppError(500, 'CHAT_HISTORY_ERROR', error.message);
    res.json({ ok: true, data: data ?? [] });
  } catch (err) {
    next(err);
  }
});

const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(120).default('New Conversation'),
  subject: z.string().trim().max(120).optional(),
});

chatRouter.post('/conversations', requireAuth, async (req, res, next) => {
  try {
    const body = createConversationSchema.parse(req.body ?? {});
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');

    const { data, error } = await supabase
      .from('conversations')
      .insert({
        user_id: req.user!.id,
        title: body.title,
        subject: body.subject ?? null,
      })
      .select('id, user_id, title, subject, created_at, updated_at')
      .single();

    if (error) throw new AppError(500, 'CONVERSATION_CREATE_ERROR', error.message);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

const renameSchema = z.object({
  title: z.string().trim().min(1).max(120),
});

chatRouter.patch('/conversations/:id', requireAuth, async (req, res, next) => {
  try {
    const { title } = renameSchema.parse(req.body);
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');

    const { data, error } = await supabase
      .from('conversations')
      .update({ title })
      .eq('id', req.params.id)
      .eq('user_id', req.user!.id)
      .select('id, user_id, title, subject, created_at, updated_at')
      .single();

    if (error) throw new AppError(404, 'CONVERSATION_NOT_FOUND', error.message);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

chatRouter.delete('/conversations/:id', requireAuth, async (req, res, next) => {
  try {
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');

    const { error } = await supabase
      .from('conversations')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', req.user!.id);

    if (error) throw new AppError(500, 'CONVERSATION_DELETE_ERROR', error.message);
    res.json({ ok: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

chatRouter.get('/conversations/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const supabase = createUserSupabaseClient(req.accessToken!);
    if (!supabase) throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase not configured.');

    const { data, error } = await supabase
      .from('messages')
      .select('id, conversation_id, role, content, sources, classification, created_at')
      .eq('conversation_id', req.params.id)
      .eq('user_id', req.user!.id)
      .order('created_at', { ascending: true });

    if (error) throw new AppError(500, 'MESSAGES_FETCH_ERROR', error.message);
    res.json({ ok: true, data: data ?? [] });
  } catch (err) {
    next(err);
  }
});

const streamChatSchema = z.object({
  conversationId: z.string().uuid().optional(),
  message: z.string().trim().min(1).max(8000),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']).default('beginner'),
  conceptMode: z.boolean().default(true),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(8000),
      }),
    )
    .max(20)
    .default([]),
  attachment: z
    .object({
      name: z.string().max(200),
      mimeType: z.string().max(100),
      base64Data: z.string().max(5_000_000).optional(),
      textContent: z.string().max(30_000).optional(),
    })
    .optional(),
});

chatRouter.post('/stream', optionalAuth, async (req, res) => {
  const parsed = streamChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid chat request.', details: parsed.error.flatten() },
    });
    return;
  }

  const { conversationId, message, difficulty, conceptMode, history, attachment } = parsed.data;

  const geminiCred = await resolveProviderKey('gemini', req.accessToken, req.user?.id);
  if (!geminiCred) {
    res.status(422).json({
      ok: false,
      error: {
        code: 'GEMINI_NOT_CONFIGURED',
        message:
          'Gemini API key is not configured. Add GEMINI_API_KEY on the server or connect your key in Settings.',
      },
    });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (event: string, payload: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  const abortController = new AbortController();
  req.on('close', () => abortController.abort());

  try {
    const classification = heuristicClassifyTopic(message, difficulty);
    sendEvent('classification', classification);

    let activeConversationId = conversationId;
    const supabase =
      req.user && req.accessToken ? createUserSupabaseClient(req.accessToken) : null;

    if (supabase && req.user) {
      if (!activeConversationId) {
        const { data: conv } = await supabase
          .from('conversations')
          .insert({
            user_id: req.user.id,
            title: message.slice(0, 60),
            subject: classification.subject,
          })
          .select('id')
          .single();
        activeConversationId = conv?.id;
      }

      if (activeConversationId) {
        await supabase.from('messages').insert({
          conversation_id: activeConversationId,
          user_id: req.user.id,
          role: 'user',
          content: message,
          classification,
        });
      }
    }

    const geminiHistory: GeminiHistoryTurn[] = history.map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    }));

    const userParts: GeminiMessagePart[] = [{ text: message }];
    if (attachment?.textContent) {
      userParts.push({
        text: `\n\n[Attached document: ${attachment.name}]\n${attachment.textContent}`,
      });
    } else if (attachment?.base64Data && attachment.mimeType.startsWith('image/')) {
      userParts.push({
        inlineData: {
          mimeType: attachment.mimeType,
          data: attachment.base64Data,
        },
      });
    }

    const systemInstruction = buildZaraSystemInstruction(classification, conceptMode, difficulty);

    const fullResponse = await streamGeminiChat({
      apiKey: geminiCred.apiKey,
      systemInstruction,
      history: geminiHistory,
      userParts,
      signal: abortController.signal,
      onChunk: (text) => sendEvent('chunk', { text }),
    });

    if (supabase && req.user && activeConversationId && fullResponse) {
      await supabase.from('messages').insert({
        conversation_id: activeConversationId,
        user_id: req.user.id,
        role: 'assistant',
        content: fullResponse,
        classification,
      });
    }

    sendEvent('done', {
      conversationId: activeConversationId ?? null,
      classification,
    });
    res.end();
  } catch (err) {
    if (abortController.signal.aborted) {
      res.end();
      return;
    }
    const messageText = err instanceof Error ? err.message : 'Zara AI failed to generate a response.';
    sendEvent('error', { message: messageText });
    res.end();
  }
});
