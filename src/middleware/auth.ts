import type { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { verifyOtpSessionToken } from '../server/otpAuthService.ts';

export const ADMIN_EMAIL = 'mithunsamyat@gmail.com';
export const GUEST_WORKSPACE_UID = 'olymgate-explorer-guest';

export interface AuthenticatedPrincipal {
  uid: string;
  email?: string;
  name?: string;
  phoneNumber?: string;
  authMethod: 'firebase' | 'otp';
}

export interface AuthRequest extends Request {
  user?: Partial<DecodedIdToken> & AuthenticatedPrincipal;
  effectiveUid?: string;
  isGuest?: boolean;
}

export async function resolveBearerPrincipal(token: string): Promise<AuthRequest['user'] | null> {
  if (token.startsWith('og.')) {
    const otpPayload = verifyOtpSessionToken(token);
    if (!otpPayload) return null;
    return {
      uid: otpPayload.uid,
      email: otpPayload.email,
      name: otpPayload.name,
      phoneNumber: otpPayload.phoneNumber,
      authMethod: 'otp',
    };
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return {
      ...decoded,
      uid: decoded.uid,
      email: decoded.email,
      name: decoded.name,
      authMethod: 'firebase',
    };
  } catch {
    return null;
  }
}

export const OTP_SESSION_COOKIE_NAME = 'og_session';

export function extractSessionCookieToken(req: Request): string | null {
  const raw = req.headers.cookie;
  if (!raw || typeof raw !== 'string') return null;
  const parts = raw.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === OTP_SESSION_COOKIE_NAME) {
      const value = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return null;
}

function isSafeCookieRequest(req: Request): boolean {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  const requestedWith = req.headers['x-requested-with'];
  if (typeof requestedWith === 'string' && requestedWith === 'OlymGate-App') {
    return true;
  }
  const origin = req.headers.origin;
  const expectedHost = (
    (typeof req.headers['x-forwarded-host'] === 'string' ? req.headers['x-forwarded-host'] : '') ||
    (typeof req.headers.host === 'string' ? req.headers.host : '')
  )
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (typeof origin === 'string' && expectedHost) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return originHost === expectedHost;
    } catch {
      return false;
    }
  }
  return false;
}

export async function resolveRequestPrincipal(req: Request): Promise<AuthRequest['user'] | null> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    const principal = await resolveBearerPrincipal(token);
    if (principal) return principal;
  }
  const cookieToken = extractSessionCookieToken(req);
  if (cookieToken && isSafeCookieRequest(req)) {
    return resolveBearerPrincipal(cookieToken);
  }
  return null;
}

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
) => {
  const principal = await resolveRequestPrincipal(req);
  if (principal) {
    req.user = principal;
    req.effectiveUid = principal.uid;
    req.isGuest = false;
    return next();
  }
  req.effectiveUid = undefined;
  req.isGuest = true;
  next();
};

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const principal = await resolveRequestPrincipal(req);
  if (!principal) {
    return res.status(401).json({ error: 'Sign in with Gmail or OTP to perform this action.' });
  }

  req.user = principal;
  req.effectiveUid = principal.uid;
  req.isGuest = false;
  next();
};
