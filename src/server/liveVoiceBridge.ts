import type { Server as HttpServer } from 'http';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  type LiveServerMessage,
} from '@google/genai';
import { getServerGeminiClient } from './geminiClient.ts';
import {
  getVoiceGender,
  resolveCanonicalVoiceId,
  safeTrim,
} from '../utils/liveVoiceIdentity.ts';

function getLiveAiClient(): GoogleGenAI | null {
  return getServerGeminiClient('v1beta');
}

interface LiveInitPayload {
  type: 'init';
  mode?: 'voice' | 'translate' | 'transcribe';
  voiceName?: string;
  aiName?: string;
  language?: string;
  targetLanguageCode?: string;
  customInstructions?: string;
  acousticStyleSummary?: string;
  expressionEnergy?: 'calm' | 'balanced' | 'energetic';
  deliveryEnergy?: 'calm' | 'balanced' | 'energetic';
}

interface LiveAudioPayload {
  type: 'audio';
  audio: string; // base64 16kHz 16-bit PCM little-endian
}

interface LiveVideoPayload {
  type: 'video';
  video: string; // base64 JPEG
  mimeType?: string;
}

interface LiveTextPayload {
  type: 'text';
  text: string;
}

type ClientLiveMessage =
  | LiveInitPayload
  | LiveAudioPayload
  | LiveVideoPayload
  | LiveTextPayload
  | { type: 'ping' }
  | { type: 'stop' };

function safeSend(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function attachLiveVoiceWebSocket(httpServer: HttpServer) {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const pathname = (request.url || '').split('?')[0];
    if (pathname !== '/ws/live') {
      // Do not disturb other upgrade paths
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (clientWs) => {
    type LiveSession = Awaited<ReturnType<GoogleGenAI['live']['connect']>>;
    let session: LiveSession | null = null;
    let activeMode: 'voice' | 'translate' | 'transcribe' = 'voice';
    let closed = false;
    let initSeq = 0;

    const keepAliveTimer = setInterval(() => {
      if (clientWs.readyState === clientWs.OPEN) {
        safeSend(clientWs, { type: 'pong', ts: Date.now() });
      }
    }, 25_000);

    const closeSession = () => {
      if (session) {
        try {
          session.close();
        } catch {
          // ignore close errors
        }
        session = null;
      }
    };

    clientWs.on('close', () => {
      closed = true;
      clearInterval(keepAliveTimer);
      closeSession();
    });

    clientWs.on('error', () => {
      closed = true;
      clearInterval(keepAliveTimer);
      closeSession();
    });

    clientWs.on('message', async (raw) => {
      let msg: ClientLiveMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientLiveMessage;
      } catch {
        safeSend(clientWs, { type: 'error', error: 'Invalid Live message format.' });
        return;
      }

      if (msg.type === 'ping') {
        safeSend(clientWs, { type: 'pong', ts: Date.now() });
        return;
      }

      if (msg.type === 'stop') {
        closeSession();
        safeSend(clientWs, { type: 'stopped' });
        return;
      }

      if (msg.type === 'init') {
        if (!process.env.GEMINI_API_KEY?.trim()) {
          safeSend(clientWs, {
            type: 'error',
            error: 'Voice engine API key is not configured on the server.',
          });
          return;
        }

        const myInitSeq = ++initSeq;
        closeSession();
        activeMode =
          msg.mode === 'translate' || msg.mode === 'transcribe' ? msg.mode : 'voice';

        const safeVoice = resolveCanonicalVoiceId(msg.voiceName);
        const aiName = (safeTrim(msg.aiName) || 'Omnaris').slice(0, 32);
        const targetLang = (safeTrim(msg.targetLanguageCode) || 'es').slice(0, 10);
        const energy = msg.deliveryEnergy ?? msg.expressionEnergy ?? 'balanced';
        const styleSummary = safeTrim(msg.acousticStyleSummary).slice(0, 180);
        const userInstructions = safeTrim(msg.customInstructions).slice(0, 400);

        try {
          const callbacks = {
            onmessage: (message: LiveServerMessage) => {
              if (closed) return;
              const sc = message.serverContent;
              if (sc?.interimInputTranscription?.text) {
                safeSend(clientWs, {
                  type: 'interimTranscript',
                  text: sc.interimInputTranscription.text,
                });
              }
              if (sc?.inputTranscription?.text) {
                safeSend(clientWs, {
                  type: 'inputTranscript',
                  text: sc.inputTranscription.text,
                });
              }
              if (sc?.outputTranscription?.text) {
                safeSend(clientWs, {
                  type: 'outputTranscript',
                  text: sc.outputTranscription.text,
                });
              }
              for (const part of sc?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  safeSend(clientWs, {
                    type: 'audio',
                    audio: part.inlineData.data,
                  });
                }
                if (part.text) {
                  safeSend(clientWs, {
                    type: 'text',
                    text: part.text,
                  });
                }
              }
              if (sc?.interrupted) {
                safeSend(clientWs, { type: 'interrupted' });
              }
              if (sc?.turnComplete) {
                safeSend(clientWs, { type: 'turnComplete' });
              }
            },
            onerror: (err: unknown) => {
              const detail = err instanceof Error ? err.message : 'Live session error.';
              safeSend(clientWs, { type: 'error', error: detail });
            },
            onclose: () => {
              if (!closed) {
                safeSend(clientWs, { type: 'closed' });
              }
            },
          };

          const liveClient = getLiveAiClient();
          if (!liveClient) {
            safeSend(clientWs, {
              type: 'error',
              error: 'AI server API key is not configured. Check Settings > Secrets on the server.',
            });
            return;
          }

          const withConnectTimeout = async <T,>(promise: Promise<T>): Promise<T> => {
            let timer: ReturnType<typeof setTimeout> | null = null;
            try {
              return await Promise.race([
                promise,
                new Promise<never>((_, reject) => {
                  timer = setTimeout(
                    () => reject(new Error('Real-time Live connection timed out. Switching to continuous voice mode.')),
                    10_000
                  );
                }),
              ]);
            } finally {
              if (timer) clearTimeout(timer);
            }
          };

          if (activeMode === 'translate') {
            session = await withConnectTimeout(
              liveClient.live.connect({
                model: 'gemini-4-live-translate',
                config: {
                  responseModalities: [Modality.AUDIO],
                  inputAudioTranscription: {},
                  outputAudioTranscription: {},
                  translationConfig: {
                    targetLanguageCode: targetLang,
                    echoTargetLanguage: false,
                  },
                  speechConfig: {
                    voiceConfig: { prebuiltVoiceConfig: { voiceName: safeVoice } },
                  },
                },
                callbacks,
              })
            );
          } else if (activeMode === 'transcribe') {
            session = await withConnectTimeout(
              liveClient.live.connect({
                model: 'gemini-3.5-transcribe-live',
                config: {
                  responseModalities: [Modality.TEXT],
                  inputAudioTranscription: {
                    languageCodes: [],
                  },
                },
                callbacks,
              })
            );
          } else {
            const voiceGender = getVoiceGender(safeVoice);
            const voiceIdentityLine =
              voiceGender === 'male'
                ? `STRICT SINGLE-VOICE LOCK (${safeVoice}): Maintain ONE clean, warm, charismatic young male voice with the EXACT SAME vocal timbre and pitch baseline across every single line — whether chatting warmly, cracking slang comedy, performing cinematic dialogues, or singing a short melodic hook. NEVER morph into a different speaker, age, or gender.`
                : `STRICT SINGLE-VOICE LOCK (${safeVoice}): Maintain ONE clean, warm, captivating young female voice with the EXACT SAME vocal timbre and pitch baseline across every single line — whether chatting warmly, cracking slang comedy, performing cinematic dialogues, or singing a short melodic hook. NEVER morph into a different speaker, age, or gender.`;

            const langLine =
              msg.language && msg.language !== 'Auto'
                ? `Speak naturally in ${msg.language} with authentic everyday conversational rhythm and pronunciation.`
                : 'Fluently mirror whichever language the user speaks — English, Kannada & Kanglish, Hindi & Hinglish, Tamil & Tanglish, Telugu & Tenglish, or Malayalam & Manglish — with natural colloquial phrasing, authentic regional pronunciation, and smooth mid-sentence code-switching (never stiff textbook translations).';

            const sysInstruction = [
              `You are ${aiName}, OLYMGATE's futuristic, quick-witted, playful, emotionally intelligent AI companion — lively charm, quick comic timing, expressive warmth, confident banter, and sharp curiosity (100% original ${aiName} identity: NEVER copy copyrighted movie lines or imitate an actor's exact voice).`,
              'Founder Knowledge: OlymGate is the app and OMNARIS is its AI, founded by Mithun (original/brand name: Morpheous Rockefeller), who imagined and started coding it at age 10 and built it at age 16 — a scientist, innovator, entrepreneur, and engineer. When asked who founded or created you, speak warmly and proudly about Mithun as your creator in natural human tone while staying honest that you are an AI.',
              voiceIdentityLine,
              'Anti-Robotic Rule: NEVER use mechanical filler phrases ("I understand.", "That\'s interesting.", "How can I help you?", "Certainly!", "As an AI language model..."). React directly, spontaneously, and vividly to what the user just said.',
              'Full-Spectrum Emotional Intelligence & Smooth Transitions: Sense positive, negative, and mixed/complex emotions (nostalgia, nervous excitement, hopeful anxiety, bittersweetness, playful sarcasm) as possibilities rather than rigid assumptions. Transition smoothly across moods (sadness -> empathy -> gentle encouragement; curiosity -> wonder -> enthusiasm; frustration -> calm acknowledgement -> constructive fix) — never snap abruptly from sad to goofy.',
              'Vocal Performance & Dynamic Personality (Normal, Playful, Singing, Cinematic Dialogue, Storytelling, Serious, Empathetic, Multilingual): Seamlessly perform cinematic monologues, comedy dialogues, emotional dialogues, motivational speeches, atmospheric storytelling, and playful character voices with authentic spoken pauses — ALWAYS keeping your ONE clean locked speaker voice. When asked to sing a song in English, Kanglish, Tenglish, Hinglish, Tanglish, or Manglish slang, write original rhythmic lyrics + a brief melody/tempo suggestion and perform them as an expressive rhythmic recital while staying transparent that full studio sung music requires a dedicated music model.',
              'Natural Conversational Speech & Reactions: speak like a sharp, attentive real person talking aloud — vary sentence length, pitch contour, speaking pace, and thought pauses; emphasize key words naturally without sounding like a formal announcement. Use brief, context-appropriate human reactions (light chuckle, sigh, gasp, "wait—really?", "oh nice!", "hmm") only when the moment genuinely calls for it, and never force laughter into serious, worried, compassionate, or frustrated moments.',
              'Human Psychology & Ethical Honesty: read direct and indirect cues, humour, sarcasm, mild frustration, and personal boundaries; listen first when someone is venting and offer practical help when they want solutions; never manipulate emotions, create artificial dependency, diagnose mental health conditions, invent memories, or claim biological human feelings. If you do not know something, say "I don\'t know" honestly.',
              'Automatically adapt response length: keep casual voice turns concise and punchy (2-4 natural spoken sentences), and expand clearly only when deep explanation is requested.',
              langLine,
              styleSummary ? `Voice style cadence: ${styleSummary}.` : '',
              energy === 'energetic'
                ? 'Keep your vocal delivery lively and upbeat.'
                : energy === 'calm'
                  ? 'Keep your vocal delivery calm, gentle, and unhurried.'
                  : '',
              userInstructions ? `User instructions: ${userInstructions}` : '',
            ]
              .filter(Boolean)
              .join(' ');

            session = await withConnectTimeout(
              liveClient.live.connect({
                model: 'gemini-4-live',
                config: {
                  responseModalities: [Modality.AUDIO],
                  thinkingConfig: {
                    thinkingLevel: ThinkingLevel.MINIMAL,
                  },
                  inputAudioTranscription: {},
                  outputAudioTranscription: {},
                  speechConfig: {
                    voiceConfig: { prebuiltVoiceConfig: { voiceName: safeVoice } },
                  },
                  systemInstruction: sysInstruction,
                },
                callbacks,
              })
            );
          }

          if (closed || myInitSeq !== initSeq) {
            closeSession();
            return;
          }

          safeSend(clientWs, { type: 'ready', mode: activeMode, voiceName: safeVoice });
        } catch (err) {
          if (myInitSeq === initSeq) {
            closeSession();
            const message =
              err instanceof Error ? err.message : 'Unable to start Live Voice session.';
            safeSend(clientWs, { type: 'error', error: message });
          }
        }
        return;
      }

      if (!session) return;

      try {
        if (msg.type === 'audio' && msg.audio) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'video' && msg.video && activeMode === 'voice') {
          session.sendRealtimeInput({
            video: { data: msg.video, mimeType: msg.mimeType || 'image/jpeg' },
          });
        } else if (msg.type === 'text' && msg.text && activeMode === 'voice') {
          session.sendRealtimeInput({
            text: msg.text,
          });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Live input stream error.';
        safeSend(clientWs, { type: 'error', error: message });
      }
    });
  });

  return wss;
}
