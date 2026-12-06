import { Request, Response, NextFunction } from 'express';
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

async function resolveBearerPrincipal(token: string): Promise<AuthRequest['user'] | null> {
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

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    const principal = await resolveBearerPrincipal(token);
    if (principal) {
      req.user = principal;
      req.effectiveUid = principal.uid;
      req.isGuest = false;
      return next();
    }
  }
  req.effectiveUid = GUEST_WORKSPACE_UID;
  req.isGuest = true;
  next();
};

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Sign in with Gmail or OTP to perform this action.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const principal = await resolveBearerPrincipal(token);
  if (!principal) {
    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }

  req.user = principal;
  req.effectiveUid = principal.uid;
  req.isGuest = false;
  next();
};
