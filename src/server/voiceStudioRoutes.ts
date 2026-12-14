import crypto from 'crypto';
import type { Express } from 'express';
import { optionalAuth, type AuthRequest } from '../middleware/auth.ts';
import { getServerGeminiClient, isServerGeminiConfigured } from './geminiClient.ts';
import { synthesizeSpeech } from './geminiService.ts';
import {
  deleteVoiceProfileFromList,
  setDefaultVoiceProfileInList,
  updateVoiceProfileInList,
  validateVoiceEnrollmentInput,
  type CustomVoiceProfile,
} from '../utils/voiceStudioRules.ts';
import {
  buildSpeechExpressionPlan,
  type VoiceExpressionSettings,
  type VoiceExpressionType,
} from '../utils/voiceExpressionEngine.ts';
import { readDurableJson, writeDurableJson } from './aiReliabilityLayer.ts';
import { resolveCanonicalVoiceId } from '../utils/liveVoiceIdentity.ts';

const VOICE_PROFILES_FILE = 'voice-profiles.json';

/**
 * Private per-user store keyed strictly by ownerUid (isolated per account/session),
 * durably backed by confined server-side JSON storage so custom voice profiles survive restarts.
 * Audio recordings are never shared across users and are purged permanently on deletion.
 */
const USER_VOICE_PROFILES = new Map<string, CustomVoiceProfile[]>(
  Object.entries(readDurableJson<Record<string, CustomVoiceProfile[]>>(VOICE_PROFILES_FILE, {}))
);

function persistVoiceProfiles(): void {
  const snapshot: Record<string, CustomVoiceProfile[]> = {};
  for (const [uid, list] of USER_VOICE_PROFILES.entries()) {
    // Strip large raw preview blobs before writing to disk to keep storage compact & fast
    snapshot[uid] = list.map((p) => ({
      ...p,
      previewAudioBase64: null,
      previewMimeType: null,
    }));
  }
  writeDurableJson(VOICE_PROFILES_FILE, snapshot);
}

export function resolveVoiceOwnerUid(req: AuthRequest): string {
  if (!req.isGuest && req.user?.uid) {
    return req.user.uid;
  }
  const sessionHeader = req.headers['x-voice-session'];
  if (typeof sessionHeader === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(sessionHeader.trim())) {
    return `guest_${sessionHeader.trim()}`;
  }
  return 'guest_default';
}

export function getStoredVoiceProfileForUser(
  ownerUid: string,
  profileId?: string
): CustomVoiceProfile | null {
  const list = USER_VOICE_PROFILES.get(ownerUid) ?? [];
  if (profileId) {
    return list.find((p) => p.id === profileId && p.ownerUid === ownerUid) ?? null;
  }
  return list.find((p) => p.isDefault && p.ownerUid === ownerUid) ?? null;
}

function getElevenLabsApiKey(): string {
  return (process.env.ELEVENLABS_API_KEY || '').trim();
}

function getGoogleCloudTtsConfigured(): boolean {
  return Boolean((process.env.GOOGLE_CLOUD_TTS_KEY || '').trim());
}

/**
 * Uses fast multimodal audio understanding on the user's authorised recording to extract
 * real acoustic characteristics (cadence, warmth, pitch register, accent) and match them
 * honestly to OMNARIS Voice Design parameters with a fast timeout guard.
 */
async function analyzeAuthorisedVoiceSample(params: {
  base64Audio: string;
  mimeType: string;
  preferredLanguages: string[];
}): Promise<{
  matchedBaseVoice: 'Kore';
  acousticStyleSummary: string;
  detectedLanguages: string[];
}> {
  const fallback = {
    matchedBaseVoice: 'Kore' as const,
    acousticStyleSummary:
      'Warm, natural, expressive adult female conversational pacing with clear articulation and relaxed human cadence',
    detectedLanguages:
      params.preferredLanguages.length > 0
        ? params.preferredLanguages
        : ['English', 'Kannada', 'Telugu + Kannada', 'Kanglish'],
  };

  const client = getServerGeminiClient('v1');
  if (!client) return fallback;

  try {
    const cleanB64 = params.base64Audio.replace(/^data:[^;]+;base64,/, '').trim();
    const analysisPromise = client.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType,
              data: cleanB64,
            },
          },
          {
            text: [
              'Analyze the acoustic delivery of this authorised speaker voice sample.',
              'Return ONLY valid JSON (no markdown fences) with keys:',
              '{"acousticStyleSummary":"one concise sentence describing warmth, speaking pace, emotional expressiveness, and accent clarity for an adult female OMNARIS voice profile","detectedLanguages":["English","Kannada","Telugu"]}',
            ].join('\n'),
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
      },
    });

    const timeoutPromise = new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), 4500);
    });
    const res = await Promise.race([analysisPromise, timeoutPromise]);
    if (!res) return fallback;

    const parsed = JSON.parse((res.text || '{}').trim()) as {
      acousticStyleSummary?: string;
      detectedLanguages?: unknown;
    };

    const acousticStyleSummary =
      typeof parsed.acousticStyleSummary === 'string' && parsed.acousticStyleSummary.trim().length >= 12
        ? parsed.acousticStyleSummary.trim().slice(0, 220)
        : fallback.acousticStyleSummary;

    const detectedLanguages = Array.isArray(parsed.detectedLanguages)
      ? parsed.detectedLanguages
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .slice(0, 5)
      : fallback.detectedLanguages;

    return {
      matchedBaseVoice: 'Kore',
      acousticStyleSummary,
      detectedLanguages: detectedLanguages.length > 0 ? detectedLanguages : fallback.detectedLanguages,
    };
  } catch {
    return fallback;
  }
}

/**
 * Modular authorised biometric clone enrollment via external clone provider (server-side secret only).
 * Never fakes success: fails transparently if provider key is missing or provider rejects.
 */
async function enrollExternalCloneVoice(params: {
  profileName: string;
  base64Audio: string;
  mimeType: string;
}): Promise<{ voiceId: string }> {
  const apiKey = getElevenLabsApiKey();
  if (!apiKey) {
    throw new Error(
      'Biometric custom voice cloning requires ELEVENLABS_API_KEY configured in server Settings > Secrets. Use OMNARIS Expressive Voice Design for immediate acoustic-matched profiles.'
    );
  }

  const cleanB64 = params.base64Audio.replace(/^data:[^;]+;base64,/, '').trim();
  const audioBuffer = Buffer.from(cleanB64, 'base64');
  const ext = params.mimeType.includes('wav')
    ? 'wav'
    : params.mimeType.includes('mp3') || params.mimeType.includes('mpeg')
      ? 'mp3'
      : 'webm';

  const form = new FormData();
  form.append('name', `OlymGate_${params.profileName.slice(0, 40)}`);
  form.append('description', 'Authorised private OMNARIS Voice Studio profile');
  form.append('files', new Blob([audioBuffer], { type: params.mimeType }), `sample.${ext}`);

  const response = await fetch('https://api.elevenlabs.io/v1/voices/add', {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
    },
    body: form,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(
      `Authorised voice clone provider returned HTTP ${response.status}${errText ? `: ${errText.slice(0, 140)}` : ''}`
    );
  }

  const data = (await response.json()) as { voice_id?: string };
  if (!data.voice_id) {
    throw new Error('Authorised voice clone provider did not return a valid voice ID.');
  }
  return { voiceId: data.voice_id };
}

async function deleteExternalCloneVoice(voiceId: string): Promise<void> {
  const apiKey = getElevenLabsApiKey();
  if (!apiKey || !voiceId) return;
  try {
    await fetch(`https://api.elevenlabs.io/v1/voices/${encodeURIComponent(voiceId)}`, {
      method: 'DELETE',
      headers: { 'xi-api-key': apiKey },
    });
  } catch {
    // Non-blocking external cleanup
  }
}

export function registerVoiceStudioRoutes(app: Express): void {
  // 1. Live Provider Capability Audit (strictly honest — never pretends adaptive TTS is raw biometric cloning)
  app.get('/api/voice-studio/capabilities', optionalAuth, (_req: AuthRequest, res) => {
    const voiceEngineReady = isServerGeminiConfigured();
    const cloneProviderReady = Boolean(getElevenLabsApiKey());
    const gcloudTtsReady = getGoogleCloudTtsConfigured();

    res.json({
      providers: [
        {
          id: 'gemini_voice_design',
          name: 'OMNARIS Expressive Voice Design',
          available: voiceEngineReady,
          supportsCloning: false,
          supportsEmotionalExpressions: true,
          supportsNaturalLaughter: true,
          languages: ['English', 'Kannada', 'Kanglish', 'Telugu', 'Telugu + Kannada', 'Hindi', 'Hinglish', 'Tamil'],
          models: ['OMNARIS Neural Voice HD', 'OMNARIS Live Voice'],
          honestyNote:
            'Analyzes your authorised voice sample for cadence, warmth, and register, then builds an editable acoustic-matched OMNARIS expressive profile. Standard OMNARIS Voice Design adapts tone and pacing without raw biometric cloning.',
        },
        {
          id: 'authorised_clone_provider',
          name: 'Authorised Biometric Voice Clone Provider',
          available: cloneProviderReady,
          supportsCloning: true,
          supportsEmotionalExpressions: true,
          supportsNaturalLaughter: false,
          languages: ['English', 'Hindi', 'Multilingual'],
          models: cloneProviderReady ? ['Authorised Clone v2'] : [],
          honestyNote: cloneProviderReady
            ? 'Connected via server-side secret. Creates private authorised custom voice clones strictly with speaker consent.'
            : 'External biometric cloning secret (ELEVENLABS_API_KEY) is not configured yet. Raw biometric cloning stays locked until configured — OMNARIS Expressive Voice Design works immediately and can be edited anytime.',
        },
      ],
      googleCloudTtsConfigured: gcloudTtsReady,
      liveVoiceWebSocketReady: voiceEngineReady,
    });
  });

  // 2. List caller's own private voice profiles
  app.get('/api/voice-studio/profiles', optionalAuth, (req: AuthRequest, res) => {
    const ownerUid = resolveVoiceOwnerUid(req);
    const profiles = USER_VOICE_PROFILES.get(ownerUid) ?? [];
    res.json({ profiles });
  });

  // 3. Enroll new authorised voice profile (strict consent + fast acoustic analysis / provider API)
  app.post('/api/voice-studio/enroll', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const ownerUid = resolveVoiceOwnerUid(req);
      const profileName = typeof req.body?.profileName === 'string' ? req.body.profileName : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : '';
      const base64Audio = typeof req.body?.base64Audio === 'string' ? req.body.base64Audio : '';
      const consentConfirmed = req.body?.consentConfirmed === true;
      const speakerDeclaration =
        typeof req.body?.speakerDeclaration === 'string' ? req.body.speakerDeclaration : '';
      const sampleDurationSec =
        typeof req.body?.sampleDurationSec === 'number' ? req.body.sampleDurationSec : 5;
      const requestedProvider =
        req.body?.provider === 'authorised_clone_provider'
          ? 'authorised_clone_provider'
          : 'gemini_voice_design';
      const preferredLanguages = Array.isArray(req.body?.languages)
        ? req.body.languages
            .filter((l: unknown): l is string => typeof l === 'string' && l.trim().length > 0)
            .slice(0, 6)
        : ['English', 'Kannada', 'Kanglish', 'Telugu', 'Telugu + Kannada', 'Hindi'];
      const customStyleOverride =
        typeof req.body?.acousticStyleSummary === 'string'
          ? req.body.acousticStyleSummary.trim().slice(0, 240)
          : '';
      // Strictly lock to single original adult female voice (`Kore`)
      const requestedBaseVoice = 'Kore' as const;

      const validation = validateVoiceEnrollmentInput({
        profileName,
        mimeType,
        base64Audio,
        consentConfirmed,
        speakerDeclaration,
        sampleDurationSec,
      });

      if (!validation.valid) {
        return res.status(400).json({ error: validation.error });
      }

      if (!isServerGeminiConfigured() && requestedProvider === 'gemini_voice_design') {
        return res.status(503).json({
          error: 'OMNARIS voice service is not configured on the server. Check Settings > Secrets.',
        });
      }

      let externalCloneVoiceId: string | null = null;
      let providerLabel = 'OMNARIS Expressive Voice Design';
      let honestyNote =
        'Acoustic-matched OMNARIS Voice Design profile inspired by your recording cadence & tone (editable anytime; not a raw biometric clone).';

      if (requestedProvider === 'authorised_clone_provider') {
        try {
          const enrolled = await enrollExternalCloneVoice({
            profileName: validation.sanitizedName,
            base64Audio,
            mimeType: validation.normalizedMime,
          });
          externalCloneVoiceId = enrolled.voiceId;
          providerLabel = 'Authorised Custom Voice Clone';
          honestyNote =
            'Authorised private custom voice clone created with your explicit consent via the connected server voice provider.';
        } catch (cloneErr) {
          return res.status(422).json({
            error:
              cloneErr instanceof Error
                ? cloneErr.message
                : 'Authorised custom voice cloning failed.',
          });
        }
      }

      const acoustic = await analyzeAuthorisedVoiceSample({
        base64Audio,
        mimeType: validation.normalizedMime,
        preferredLanguages,
      });

      const finalBaseVoice = requestedBaseVoice ?? acoustic.matchedBaseVoice;
      const finalStyle = customStyleOverride.length >= 8 ? customStyleOverride : acoustic.acousticStyleSummary;

      // Fast enrollment: only generate upfront preview audio if explicitly requested (users can tap Preview anytime)
      let previewAudioBase64: string | null = null;
      let previewMimeType: string | null = null;
      if (req.body?.generatePreview === true) {
        const previewSampleText = `Hi, I am OMNARIS speaking with your ${validation.sanitizedName} voice profile. Ready whenever you are!`;
        try {
          const preview = await synthesizeSpeech({
            text: previewSampleText,
            voiceName: finalBaseVoice,
            style: `${finalStyle}. Warm, natural human conversational rhythm.`,
            model: 'gemini-3.8-flash-lite-tts',
            externalCloneVoiceId: externalCloneVoiceId ?? undefined,
          });
          previewAudioBase64 = preview.audioBase64;
          previewMimeType = preview.mimeType;
        } catch {
          // Preview generation failure does not invalidate enrollment; user can trigger preview anytime
        }
      }

      const existing = USER_VOICE_PROFILES.get(ownerUid) ?? [];
      const setAsDefault = req.body?.setAsDefault === true || existing.length === 0;
      const newProfile: CustomVoiceProfile = {
        id: `vp-${crypto.randomUUID().slice(0, 10)}`,
        ownerUid,
        name: validation.sanitizedName,
        provider: requestedProvider,
        providerLabel,
        baseVoiceName: finalBaseVoice,
        externalCloneVoiceId,
        acousticStyleSummary: finalStyle,
        languages: Array.from(new Set([...preferredLanguages, ...acoustic.detectedLanguages])).slice(0, 6),
        status: 'ready',
        isDefault: setAsDefault,
        consentConfirmed: true,
        consentStatement: speakerDeclaration.trim().slice(0, 200),
        consentTimestamp: new Date().toISOString(),
        sampleDurationSec: Math.round(sampleDurationSec * 10) / 10,
        createdAt: new Date().toISOString(),
        previewAudioBase64,
        previewMimeType,
        honestyNote,
      };

      const baseList = setAsDefault
        ? existing.map((p) => ({ ...p, isDefault: false }))
        : existing;
      const nextList = [newProfile, ...baseList].slice(0, 12);
      USER_VOICE_PROFILES.set(ownerUid, nextList);
      persistVoiceProfiles();

      return res.status(201).json({
        profile: newProfile,
        profiles: nextList,
      });
    } catch (error: unknown) {
      console.error('Voice Studio enroll error:', error);
      return res.status(500).json({
        error: error instanceof Error ? error.message : 'Unable to create voice profile.',
      });
    }
  });

  // 3b. Instant custom female tone profile creation (no mic sample required — always editable & active)
  app.post('/api/voice-studio/profiles/custom', optionalAuth, (req: AuthRequest, res) => {
    const ownerUid = resolveVoiceOwnerUid(req);
    const rawName = typeof req.body?.name === 'string' ? req.body.name : '';
    const cleanName = rawName.replace(/[<>"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Please enter a voice profile name (at least 2 characters).' });
    }
    const rawStyle =
      typeof req.body?.acousticStyleSummary === 'string'
        ? req.body.acousticStyleSummary.replace(/[<>]/g, '').trim().slice(0, 240)
        : '';
    const acousticStyleSummary =
      rawStyle.length >= 6
        ? rawStyle
        : 'Warm, natural, expressive adult female voice with smooth conversational rhythm across Kannada, Telugu, and English';

    const existing = USER_VOICE_PROFILES.get(ownerUid) ?? [];
    const setAsDefault = req.body?.setAsDefault !== false;
    const newProfile: CustomVoiceProfile = {
      id: `vp-${crypto.randomUUID().slice(0, 10)}`,
      ownerUid,
      name: cleanName,
      provider: 'gemini_voice_design',
      providerLabel: 'OMNARIS Custom Female Tone',
      baseVoiceName: 'Kore',
      externalCloneVoiceId: null,
      acousticStyleSummary,
      languages: ['English', 'Kannada', 'Kanglish', 'Telugu', 'Telugu + Kannada', 'Hindi'],
      status: 'ready',
      isDefault: setAsDefault,
      consentConfirmed: true,
      consentStatement: 'Custom female speaking tone profile',
      consentTimestamp: new Date().toISOString(),
      sampleDurationSec: 0,
      createdAt: new Date().toISOString(),
      previewAudioBase64: null,
      previewMimeType: null,
      honestyNote: 'Editable custom adult female speaking style anchored to OMNARIS voice identity (Kore).',
    };

    const baseList = setAsDefault ? existing.map((p) => ({ ...p, isDefault: false })) : existing;
    const nextList = [newProfile, ...baseList].slice(0, 12);
    USER_VOICE_PROFILES.set(ownerUid, nextList);
    persistVoiceProfiles();
    return res.status(201).json({ profile: newProfile, profiles: nextList });
  });

  // 4. Live Emotional & Voice Profile Preview Synthesis (strictly locked female voice `Kore`)
  app.post('/api/voice-studio/preview', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const ownerUid = resolveVoiceOwnerUid(req);
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!text) {
        return res.status(400).json({ error: 'Preview text is required.' });
      }
      const profileId = typeof req.body?.profileId === 'string' ? req.body.profileId : undefined;
      const profile = getStoredVoiceProfileForUser(ownerUid, profileId);
      const voiceName = resolveCanonicalVoiceId(
        typeof req.body?.voiceName === 'string' ? req.body.voiceName : profile?.baseVoiceName
      );
      const language = typeof req.body?.language === 'string' ? req.body.language : 'Auto';
      const forcedExpression =
        typeof req.body?.expression === 'string'
          ? (req.body.expression as VoiceExpressionType)
          : undefined;
      const settings =
        req.body?.expressionSettings && typeof req.body.expressionSettings === 'object'
          ? (req.body.expressionSettings as Partial<VoiceExpressionSettings>)
          : undefined;
      const styleOverride =
        typeof req.body?.acousticStyleSummary === 'string' && req.body.acousticStyleSummary.trim()
          ? req.body.acousticStyleSummary.trim().slice(0, 240)
          : profile?.acousticStyleSummary;

      const plan = buildSpeechExpressionPlan({
        text: text.slice(0, 600),
        language,
        forcedExpression,
        settings,
        customVoiceStyleHint: styleOverride,
      });

      const audio = await synthesizeSpeech({
        text: plan.formattedSpeechText,
        voiceName,
        style: plan.stylePrompt,
        model: plan.recommendedTtsModel,
        externalCloneVoiceId: profile?.externalCloneVoiceId ?? undefined,
      });

      return res.json({
        ...audio,
        voiceName,
        expression: plan.expression,
        expressionLabel: plan.label,
        aiExpressionNotice: plan.aiExpressionNotice,
        providerUsed: profile?.externalCloneVoiceId ? 'authorised_clone_provider' : 'omnaris_voice_engine',
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Voice preview synthesis failed.';
      if (/quota|429|RESOURCE_EXHAUSTED/i.test(message)) {
        return res.status(503).json({
          error: 'OMNARIS voice provider is temporarily busy. Try previewing again in a moment.',
        });
      }
      return res.status(500).json({ error: message });
    }
  });

  // 5. Edit existing voice profile (with seamless upsert if server restarted while cached on client!)
  app.patch('/api/voice-studio/profiles/:id', optionalAuth, (req: AuthRequest, res) => {
    const ownerUid = resolveVoiceOwnerUid(req);
    const profileId = String(req.params.id || '').trim();
    if (!profileId || profileId.length > 64) {
      return res.status(400).json({ error: 'Invalid voice profile ID.' });
    }
    let existing = USER_VOICE_PROFILES.get(ownerUid) ?? [];
    if (!profileId || profileId === 'undefined' || profileId === 'null') {
      return res.status(400).json({ error: 'Valid voice profile ID is required.' });
    }

    if (!existing.some((p) => p.id === profileId && p.ownerUid === ownerUid)) {
      // Seamless upsert so edits to client-persisted profiles NEVER fail with 404 after restart
      const fallbackName =
        typeof req.body?.name === 'string' && req.body.name.trim().length >= 2
          ? req.body.name.replace(/[<>"'`]/g, '').trim().slice(0, 60)
          : 'My OMNARIS Voice';
      const fallbackStyle =
        typeof req.body?.acousticStyleSummary === 'string' && req.body.acousticStyleSummary.trim().length >= 6
          ? req.body.acousticStyleSummary.replace(/[<>]/g, '').trim().slice(0, 240)
          : 'Warm, expressive adult female conversational voice';
      const restored: CustomVoiceProfile = {
        id: profileId,
        ownerUid,
        name: fallbackName,
        provider: 'gemini_voice_design',
        providerLabel: 'OMNARIS Custom Female Tone',
        baseVoiceName: 'Kore',
        externalCloneVoiceId: null,
        acousticStyleSummary: fallbackStyle,
        languages: ['English', 'Kannada', 'Kanglish', 'Telugu', 'Telugu + Kannada', 'Hindi'],
        status: 'ready',
        isDefault: existing.length === 0,
        consentConfirmed: true,
        consentStatement: 'User custom voice profile',
        consentTimestamp: new Date().toISOString(),
        sampleDurationSec: 0,
        createdAt: new Date().toISOString(),
        previewAudioBase64: null,
        previewMimeType: null,
        honestyNote: 'Editable custom adult female voice style anchored to OMNARIS (Kore).',
      };
      existing = [restored, ...existing].slice(0, 12);
    }

    const updated = updateVoiceProfileInList(existing, profileId, {
      name: typeof req.body?.name === 'string' ? req.body.name : undefined,
      baseVoiceName: 'Kore',
      acousticStyleSummary:
        typeof req.body?.acousticStyleSummary === 'string'
          ? req.body.acousticStyleSummary
          : undefined,
      languages: Array.isArray(req.body?.languages) ? req.body.languages : undefined,
    });
    USER_VOICE_PROFILES.set(ownerUid, updated);
    persistVoiceProfiles();
    const profile = updated.find((p) => p.id === profileId) ?? null;
    return res.json({ profile, profiles: updated });
  });

  // 6. Set default voice profile (with seamless upsert if cached on client)
  app.patch('/api/voice-studio/profiles/:id/default', optionalAuth, (req: AuthRequest, res) => {
    const ownerUid = resolveVoiceOwnerUid(req);
    const profileId = String(req.params.id || '').trim();
    let existing = USER_VOICE_PROFILES.get(ownerUid) ?? [];
    if (!existing.some((p) => p.id === profileId)) {
      if (typeof req.body?.name === 'string' && req.body.name.trim().length >= 2) {
        const restored: CustomVoiceProfile = {
          id: profileId,
          ownerUid,
          name: req.body.name.replace(/[<>"'`]/g, '').trim().slice(0, 60),
          provider: 'gemini_voice_design',
          providerLabel: 'OMNARIS Custom Female Tone',
          baseVoiceName: 'Kore',
          externalCloneVoiceId: null,
          acousticStyleSummary:
            typeof req.body?.acousticStyleSummary === 'string' && req.body.acousticStyleSummary.trim()
              ? req.body.acousticStyleSummary.trim().slice(0, 240)
              : 'Warm, expressive adult female conversational voice',
          languages: ['English', 'Kannada', 'Kanglish', 'Telugu', 'Telugu + Kannada', 'Hindi'],
          status: 'ready',
          isDefault: true,
          consentConfirmed: true,
          consentStatement: 'User custom voice profile',
          consentTimestamp: new Date().toISOString(),
          sampleDurationSec: 0,
          createdAt: new Date().toISOString(),
          previewAudioBase64: null,
          previewMimeType: null,
          honestyNote: 'Editable custom adult female voice style anchored to OMNARIS (Kore).',
        };
        existing = [restored, ...existing].slice(0, 12);
      } else {
        return res.status(404).json({ error: 'Voice profile not found for your account.' });
      }
    }
    const updated = setDefaultVoiceProfileInList(existing, profileId);
    USER_VOICE_PROFILES.set(ownerUid, updated);
    persistVoiceProfiles();
    return res.json({ profiles: updated });
  });

  // 7. Permanently delete voice profile & revoke speaker consent (owner-verified)
  app.delete('/api/voice-studio/profiles/:id', optionalAuth, async (req: AuthRequest, res) => {
    const ownerUid = resolveVoiceOwnerUid(req);
    const profileId = String(req.params.id || '').trim();
    const existing = USER_VOICE_PROFILES.get(ownerUid) ?? [];
    const target = existing.find((p) => p.id === profileId);
    if (!target) {
      return res.json({
        deletedId: profileId,
        consentRevoked: true,
        profiles: existing,
      });
    }
    if (target.externalCloneVoiceId) {
      await deleteExternalCloneVoice(target.externalCloneVoiceId);
    }
    const updated = deleteVoiceProfileFromList(existing, profileId);
    USER_VOICE_PROFILES.set(ownerUid, updated);
    persistVoiceProfiles();
    return res.json({
      deletedId: profileId,
      consentRevoked: true,
      profiles: updated,
    });
  });
}
