import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { otpChallenges } from '../db/schema.ts';
import { normalizeOtpIdentifier, type OtpChannel } from '../utils/ecosystemRules.ts';

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const SESSION_TTL_SEC = 24 * 60 * 60; // 24 hours
const MAX_REQUESTS_PER_WINDOW = 5;
const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

// Server-side signing key; falls back to an ephemeral cryptographic secret if env var is unset
const SESSION_SIGNING_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const requestTimestamps = new Map<string, number[]>();
const revokedTokenIds = new Map<string, number>();

function pruneRevokedTokens() {
  const nowSec = Math.floor(Date.now() / 1000);
  for (const [jti, exp] of revokedTokenIds.entries()) {
    if (exp <= nowSec) revokedTokenIds.delete(jti);
  }
}

export interface OtpSessionPayload {
  jti?: string;
  uid: string;
  email: string;
  phoneNumber?: string;
  name?: string;
  authMethod: 'otp';
  iat: number;
  exp: number;
}

function hashOtpCode(code: string, salt: string): string {
  return crypto.scryptSync(code, salt, 32).toString('hex');
}

function verifyOtpCodeHash(code: string, salt: string, expectedHashHex: string): boolean {
  const actualBuf = Buffer.from(hashOtpCode(code, salt), 'hex');
  const expectedBuf = Buffer.from(expectedHashHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function deriveOtpUserUid(channel: OtpChannel, normalizedIdentifier: string): string {
  const digest = crypto
    .createHash('sha256')
    .update(`olymgate-otp-v1:${channel}:${normalizedIdentifier}`)
    .digest('hex')
    .slice(0, 20);
  return `otp_${digest}`;
}

export function createOtpSessionToken(params: {
  uid: string;
  email: string;
  phoneNumber?: string | null;
  name?: string;
}): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: OtpSessionPayload = {
    jti: crypto.randomBytes(12).toString('hex'),
    uid: params.uid,
    email: params.email,
    ...(params.phoneNumber ? { phoneNumber: params.phoneNumber } : {}),
    ...(params.name ? { name: params.name } : {}),
    authMethod: 'otp',
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SEC,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(encoded)
    .digest('base64url');
  return `og.${encoded}.${signature}`;
}

export function verifyOtpSessionToken(token: string): OtpSessionPayload | null {
  if (!token || !token.startsWith('og.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(encoded)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as OtpSessionPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed?.uid || parsed.authMethod !== 'otp' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp <= nowSec) return null;
    if (parsed.jti && revokedTokenIds.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function revokeOtpSessionToken(token: string): boolean {
  pruneRevokedTokens();
  const payload = verifyOtpSessionToken(token);
  if (!payload || !payload.jti) return false;
  revokedTokenIds.set(payload.jti, payload.exp);
  return true;
}

function checkRateLimit(identifierKey: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const recent = (requestTimestamps.get(identifierKey) ?? []).filter(
    (ts) => now - ts < RATE_WINDOW_MS
  );
  if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
    const oldest = recent[0] ?? now;
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000)),
    };
  }
  recent.push(now);
  requestTimestamps.set(identifierKey, recent);
  return { allowed: true };
}

export async function issueOtpChallenge(params: {
  identifier: string;
  channel: OtpChannel;
}): Promise<{
  challengeId: string;
  normalizedIdentifier: string;
  channel: OtpChannel;
  expiresInSeconds: number;
  deliveryMode: 'preview_direct';
  previewCode: string;
}> {
  const check = normalizeOtpIdentifier(params.identifier, params.channel);
  if (!check.valid || !check.normalized) {
    throw new Error(check.error || 'Invalid phone number or email.');
  }

  const rateKey = `${params.channel}:${check.normalized}`;
  const rate = checkRateLimit(rateKey);
  if (!rate.allowed) {
    throw new Error(
      `Too many OTP requests. Please wait ${rate.retryAfterSec ?? 60} seconds before trying again.`
    );
  }

  const code = crypto.randomInt(100000, 1000000).toString();
  const salt = crypto.randomBytes(16).toString('hex');
  const codeHash = hashOtpCode(code, salt);
  const challengeId = `chl_${crypto.randomBytes(12).toString('hex')}`;
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  await db.insert(otpChallenges).values({
    id: challengeId,
    identifier: check.normalized,
    channel: params.channel,
    codeHash,
    salt,
    attempts: 0,
    maxAttempts: 5,
    expiresAt,
    consumed: false,
  });

  // Note: No external SMS/SMTP provider is connected in this preview environment.
  // Return previewCode explicitly labeled as preview_direct so users can test end-to-end verification honestly.
  return {
    challengeId,
    normalizedIdentifier: check.normalized,
    channel: params.channel,
    expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
    deliveryMode: 'preview_direct',
    previewCode: code,
  };
}

export async function verifyOtpChallenge(params: {
  challengeId: string;
  code: string;
}): Promise<{
  uid: string;
  identifier: string;
  channel: OtpChannel;
  email: string;
  phoneNumber: string | null;
}> {
  const challengeId = params.challengeId.trim();
  const code = params.code.trim();

  if (!challengeId || !/^\d{6}$/.test(code)) {
    throw new Error('Enter the 6-digit verification code.');
  }

  const rows = await db
    .select()
    .from(otpChallenges)
    .where(eq(otpChallenges.id, challengeId))
    .limit(1);

  if (rows.length === 0) {
    throw new Error('Verification session not found. Request a new code.');
  }

  const challenge = rows[0];
  if (challenge.consumed) {
    throw new Error('This OTP code has already been used. Request a new code.');
  }
  if (challenge.expiresAt.getTime() < Date.now()) {
    throw new Error('This OTP code has expired. Please request a fresh code.');
  }
  if (challenge.attempts >= challenge.maxAttempts) {
    throw new Error('Maximum verification attempts exceeded. Request a new OTP code.');
  }

  const matches = verifyOtpCodeHash(code, challenge.salt, challenge.codeHash);
  if (!matches) {
    await db
      .update(otpChallenges)
      .set({ attempts: challenge.attempts + 1 })
      .where(eq(otpChallenges.id, challenge.id));
    const remaining = Math.max(0, challenge.maxAttempts - (challenge.attempts + 1));
    throw new Error(
      remaining > 0
        ? `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
        : 'Maximum verification attempts exceeded. Request a new OTP code.'
    );
  }

  await db
    .update(otpChallenges)
    .set({ consumed: true })
    .where(eq(otpChallenges.id, challenge.id));

  const channel: OtpChannel = challenge.channel === 'email' ? 'email' : 'phone';
  const uid = deriveOtpUserUid(channel, challenge.identifier);
  const email =
    channel === 'email'
      ? challenge.identifier
      : `member.${challenge.identifier.replace(/\D/g, '').slice(-6)}@phone.olymgate.org`;
  const phoneNumber = channel === 'phone' ? challenge.identifier : null;

  return {
    uid,
    identifier: challenge.identifier,
    channel,
    email,
    phoneNumber,
  };
}
