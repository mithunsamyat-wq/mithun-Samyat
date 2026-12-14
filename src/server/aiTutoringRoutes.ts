import type { Express } from 'express';
import { optionalAuth, type AuthRequest } from '../middleware/auth.ts';
import { classifyAiError } from '../utils/aiErrorClassifier.ts';
import {
  buildLiveImageSvgPrompts,
  buildTextMakingPrompts,
  buildTutorConversationPrompt,
  buildTutorSystemInstruction,
  getTutorSubjectById,
  normalizeTutorLevel,
  normalizeTutorStyle,
  sanitizeTutorSvg,
  type TextMakingFormat,
  type TextMakingLength,
  type TutorImageAspect,
  type TutorImageStyle,
} from '../utils/aiTutoringRules.ts';
import {
  generateParallelFast,
  streamParallelFastWithMeta,
} from './multiProviderEngine.ts';
import {
  FLASHCARD_LIMITS,
  buildFlashcardGenerationPrompts,
  clampFlashcardCount,
  parseGeneratedFlashcards,
  sanitizeFlashcardText,
  type FlashcardDeck,
  type FlashcardSourceType,
} from '../utils/flashcardRules.ts';

const VALID_IMAGE_STYLES = new Set<TutorImageStyle>([
  'scientific-diagram',
  'visual-infographic',
  'concept-mindmap',
  'labeled-illustration',
  'process-flowchart',
]);

const VALID_ASPECTS = new Set<TutorImageAspect>(['16:9', '4:3', '1:1']);

const VALID_TEXT_FORMATS = new Set<TextMakingFormat>([
  'study-notes',
  'flashcards',
  'practice-exam',
  'essay-draft',
  'eli5-guide',
  'code-walkthrough',
  'speech-script',
]);

const VALID_TEXT_LENGTHS = new Set<TextMakingLength>(['concise', 'balanced', 'comprehensive']);

function setupSseStream(res: import('express').Response) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, no-transform, private');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.socket?.setNoDelay?.(true);
  res.flushHeaders?.();

  let streamClosed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      streamClosed = true;
    }
  });

  const writeEvent = (event: string, payload: unknown) => {
    if (streamClosed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  const heartbeat = setInterval(() => {
    if (!streamClosed && !res.writableEnded) {
      res.write(': keepalive\n\n');
    }
  }, 15_000);

  return {
    isClosed: () => streamClosed || res.writableEnded,
    writeEvent,
    stopHeartbeat: () => clearInterval(heartbeat),
  };
}

export function registerAiTutoringRoutes(app: Express): void {
  /**
   * POST /api/ai/tutor/stream
   * Live streaming subject-specific tutoring chat powered by Gemini API.
   */
  app.post('/api/ai/tutor/stream', optionalAuth, async (req: AuthRequest, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt) {
      return res.status(400).json({ error: 'Please enter a question or topic for your tutor.' });
    }

    const subjectId = typeof req.body?.subjectId === 'string' ? req.body.subjectId : 'mathematics';
    const subject = getTutorSubjectById(subjectId);
    const level = normalizeTutorLevel(req.body?.level);
    const style = normalizeTutorStyle(req.body?.style);
    const studentName =
      typeof req.body?.studentName === 'string'
        ? req.body.studentName.trim().slice(0, 60)
        : undefined;
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const history = rawHistory
      .filter(
        (m: unknown): m is { role: 'user' | 'assistant'; text: string } =>
          Boolean(
            m &&
              typeof m === 'object' &&
              ((m as { role?: unknown }).role === 'user' ||
                (m as { role?: unknown }).role === 'assistant') &&
              typeof (m as { text?: unknown }).text === 'string'
          )
      )
      .slice(-8);

    const imageBase64 =
      typeof req.body?.imageBase64 === 'string' && req.body.imageBase64.length < 8_000_000
        ? req.body.imageBase64
        : undefined;
    const imageMimeType =
      typeof req.body?.imageMimeType === 'string' && req.body.imageMimeType.startsWith('image/')
        ? req.body.imageMimeType
        : undefined;

    const sse = setupSseStream(res);
    try {
      const systemInstruction = buildTutorSystemInstruction({
        subjectId: subject.id,
        level,
        style,
        studentName,
      });
      const userPrompt = buildTutorConversationPrompt(prompt, history);

      sse.writeEvent('meta', {
        subjectId: subject.id,
        subjectName: subject.name,
        level,
        style,
      });

      const result = await streamParallelFastWithMeta(
        {
          systemInstruction,
          userPrompt,
          imageBase64,
          imageMimeType,
          preferredModel: 'gemini-3.5-flash-lite',
          thinkingLevel: level === 'advanced' ? 'LOW' : 'MINIMAL',
          maxTokens: 2200,
          fastRace: true,
        },
        (delta) => sse.writeEvent('chunk', { delta }),
        () => sse.isClosed()
      );

      if (!sse.isClosed()) {
        sse.writeEvent('done', {
          answer: result.text,
          modelUsed: result.modelUsed ?? 'gemini-3.5-flash-lite',
          subjectId: subject.id,
          subjectName: subject.name,
        });
        res.end();
      }
    } catch (err) {
      if (!sse.isClosed()) {
        const classified = classifyAiError(err, 'Unable to reach AI Tutor right now. Tap Retry.');
        sse.writeEvent('error', {
          error: classified.message,
          errorCode: classified.code,
          statusCode: classified.httpStatus ?? 500,
          retryable: classified.retryable,
        });
        res.end();
      }
    } finally {
      sse.stopHeartbeat();
    }
  });

  /**
   * POST /api/ai/tutor/image
   * Generates a live, custom, sanitized educational SVG illustration / scientific diagram via Gemini.
   */
  app.post('/api/ai/tutor/image', optionalAuth, async (req: AuthRequest, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt) {
      return res.status(400).json({ error: 'Describe the diagram or visual you want to generate.' });
    }

    const subjectId = typeof req.body?.subjectId === 'string' ? req.body.subjectId : 'mathematics';
    const subject = getTutorSubjectById(subjectId);
    const rawStyle = typeof req.body?.style === 'string' ? (req.body.style as TutorImageStyle) : 'scientific-diagram';
    const style: TutorImageStyle = VALID_IMAGE_STYLES.has(rawStyle) ? rawStyle : 'scientific-diagram';
    const rawAspect = typeof req.body?.aspect === 'string' ? (req.body.aspect as TutorImageAspect) : '16:9';
    const aspect: TutorImageAspect = VALID_ASPECTS.has(rawAspect) ? rawAspect : '16:9';

    try {
      const { systemInstruction, userPrompt, width, height } = buildLiveImageSvgPrompts({
        prompt,
        subjectId: subject.id,
        style,
        aspect,
      });

      let rawOutput = await generateParallelFast({
        systemInstruction,
        userPrompt,
        preferredModel: 'gemini-3.5-flash-lite',
        thinkingLevel: 'MINIMAL',
        maxTokens: 6144,
        fastRace: true,
      });

      let svg = sanitizeTutorSvg(rawOutput);
      if (!svg) {
        rawOutput = await generateParallelFast({
          systemInstruction: `${systemInstruction}\nCRITICAL: Keep SVG under 80 lines so the closing </svg> tag is guaranteed.`,
          userPrompt,
          preferredModel: 'gemini-flash-lite-latest',
          thinkingLevel: 'MINIMAL',
          maxTokens: 4096,
          fastRace: false,
        });
        svg = sanitizeTutorSvg(rawOutput);
      }

      if (!svg) {
        return res.status(502).json({
          error: 'Visual generator returned an incomplete diagram. Please try again with a clearer description.',
        });
      }

      return res.json({
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: prompt.slice(0, 84),
        subjectId: subject.id,
        subjectName: subject.name,
        style,
        aspect,
        width,
        height,
        svg,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      const classified = classifyAiError(err, 'Unable to generate live visual right now. Please retry.');
      return res.status(classified.httpStatus ?? 500).json({
        error: classified.message,
        errorCode: classified.code,
        retryable: classified.retryable,
      });
    }
  });

  /**
   * POST /api/ai/tutor/text-studio
   * Streaming AI Text Making studio (Study Notes, Flashcards, Practice Quiz, Essay, Code, Speech Script).
   */
  app.post('/api/ai/tutor/text-studio', optionalAuth, async (req: AuthRequest, res) => {
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    if (!topic) {
      return res.status(400).json({ error: 'Enter a topic or prompt to generate study text.' });
    }

    const subjectId = typeof req.body?.subjectId === 'string' ? req.body.subjectId : 'mathematics';
    const subject = getTutorSubjectById(subjectId);
    const level = normalizeTutorLevel(req.body?.level);
    const rawFormat = typeof req.body?.format === 'string' ? (req.body.format as TextMakingFormat) : 'study-notes';
    const format: TextMakingFormat = VALID_TEXT_FORMATS.has(rawFormat) ? rawFormat : 'study-notes';
    const rawLength = typeof req.body?.length === 'string' ? (req.body.length as TextMakingLength) : 'balanced';
    const length: TextMakingLength = VALID_TEXT_LENGTHS.has(rawLength) ? rawLength : 'balanced';
    const extraInstructions =
      typeof req.body?.extraInstructions === 'string'
        ? req.body.extraInstructions.trim().slice(0, 400)
        : undefined;

    const sse = setupSseStream(res);
    try {
      const { systemInstruction, userPrompt } = buildTextMakingPrompts({
        topic,
        subjectId: subject.id,
        format,
        length,
        level,
        extraInstructions,
      });

      sse.writeEvent('meta', {
        subjectId: subject.id,
        subjectName: subject.name,
        format,
        length,
      });

      const result = await streamParallelFastWithMeta(
        {
          systemInstruction,
          userPrompt,
          preferredModel: 'gemini-3.5-flash-lite',
          thinkingLevel: 'MINIMAL',
          maxTokens: length === 'comprehensive' ? 2800 : length === 'balanced' ? 1800 : 1000,
          fastRace: true,
        },
        (delta) => sse.writeEvent('chunk', { delta }),
        () => sse.isClosed()
      );

      if (!sse.isClosed()) {
        sse.writeEvent('done', {
          content: result.text,
          modelUsed: result.modelUsed ?? 'gemini-3.5-flash-lite',
          subjectId: subject.id,
          subjectName: subject.name,
          format,
        });
        res.end();
      }
    } catch (err) {
      if (!sse.isClosed()) {
        const classified = classifyAiError(err, 'Unable to generate study content right now. Tap Retry.');
        sse.writeEvent('error', {
          error: classified.message,
          errorCode: classified.code,
          statusCode: classified.httpStatus ?? 500,
          retryable: classified.retryable,
        });
        res.end();
      }
    } finally {
      sse.stopHeartbeat();
    }
  });

  /**
   * POST /api/ai/tutor/flashcards
   * Automatically generates structured active-recall study flashcards from the current
   * AI tutoring session transcript, pasted/uploaded text notes, or an uploaded photo of notes.
   */
  app.post('/api/ai/tutor/flashcards', optionalAuth, async (req: AuthRequest, res) => {
    const subjectId = typeof req.body?.subjectId === 'string' ? req.body.subjectId : 'mathematics';
    const subject = getTutorSubjectById(subjectId);
    const level = normalizeTutorLevel(req.body?.level);
    const cardCount = clampFlashcardCount(req.body?.cardCount);

    const rawSourceType = req.body?.sourceType;
    const sourceType: FlashcardSourceType =
      rawSourceType === 'tutor-session' ||
      rawSourceType === 'uploaded-notes' ||
      rawSourceType === 'pasted-notes'
        ? rawSourceType
        : 'tutor-session';

    const sourceLabel =
      sanitizeFlashcardText(req.body?.sourceLabel, FLASHCARD_LIMITS.sourceLabelMax) ||
      (sourceType === 'tutor-session'
        ? `${subject.name} Tutoring Session`
        : sourceType === 'uploaded-notes'
          ? 'Uploaded Study Notes'
          : 'Pasted Study Notes');

    const rawSessionMessages = Array.isArray(req.body?.sessionMessages)
      ? req.body.sessionMessages
      : [];
    const sessionMessages = rawSessionMessages
      .filter(
        (m: unknown): m is { role: 'user' | 'assistant'; text: string } =>
          Boolean(
            m &&
              typeof m === 'object' &&
              ((m as { role?: unknown }).role === 'user' ||
                (m as { role?: unknown }).role === 'assistant') &&
              typeof (m as { text?: unknown }).text === 'string' &&
              (m as { text: string }).text.trim().length > 0
          )
      )
      .slice(-14);

    const notesText =
      typeof req.body?.notesText === 'string'
        ? req.body.notesText.trim().slice(0, FLASHCARD_LIMITS.notesTextMax)
        : '';

    const imageBase64 =
      typeof req.body?.imageBase64 === 'string' && req.body.imageBase64.length < 8_000_000
        ? req.body.imageBase64
        : undefined;
    const imageMimeType =
      typeof req.body?.imageMimeType === 'string' && req.body.imageMimeType.startsWith('image/')
        ? req.body.imageMimeType
        : undefined;

    if (sessionMessages.length === 0 && !notesText && !imageBase64) {
      return res.status(400).json({
        error:
          'Provide either an active AI tutoring session, pasted/uploaded study notes, or a photo of notes to generate flashcards.',
      });
    }

    try {
      const { systemInstruction, userPrompt } = buildFlashcardGenerationPrompts({
        subjectId: subject.id,
        level,
        sourceType,
        sourceLabel,
        cardCount,
        sessionMessages: sessionMessages.length > 0 ? sessionMessages : undefined,
        notesText: notesText || undefined,
        hasImageAttachment: Boolean(imageBase64),
      });

      let rawOutput = await generateParallelFast({
        systemInstruction,
        userPrompt,
        imageBase64,
        imageMimeType,
        preferredModel: 'gemini-3.5-flash-lite',
        thinkingLevel: 'MINIMAL',
        maxTokens: 3200,
        fastRace: !imageBase64,
      });

      let parsed = parseGeneratedFlashcards(rawOutput, `${subject.name} Study Deck`);

      if (!parsed) {
        rawOutput = await generateParallelFast({
          systemInstruction: `${systemInstruction}\nCRITICAL: Output ONLY valid strict JSON with no markdown fences or trailing text.`,
          userPrompt,
          imageBase64,
          imageMimeType,
          preferredModel: 'gemini-flash-lite-latest',
          thinkingLevel: 'MINIMAL',
          maxTokens: 2800,
          fastRace: false,
        });
        parsed = parseGeneratedFlashcards(rawOutput, `${subject.name} Study Deck`);
      }

      if (!parsed || parsed.cards.length === 0) {
        return res.status(502).json({
          error:
            'Flashcard generator returned an unexpected format. Please retry or shorten your notes slightly.',
        });
      }

      const now = new Date().toISOString();
      const deck: FlashcardDeck = {
        id: `deck-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        title: parsed.deckTitle,
        subjectId: subject.id,
        subjectName: subject.name,
        sourceType,
        sourceLabel,
        cards: parsed.cards,
        createdAt: now,
        updatedAt: now,
      };

      return res.status(201).json({ deck });
    } catch (err) {
      const classified = classifyAiError(
        err,
        'Unable to generate study flashcards right now. Please tap Retry.'
      );
      return res.status(classified.httpStatus ?? 500).json({
        error: classified.message,
        errorCode: classified.code,
        retryable: classified.retryable,
      });
    }
  });
}
