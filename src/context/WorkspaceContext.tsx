import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as fbSignOut, User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import type { UserProfile, WorkspaceBootstrapData } from '../types/olymgate';
import type { OtpChannel } from '../utils/ecosystemRules';

export interface OtpRequestResponse {
  challengeId: string;
  normalizedIdentifier: string;
  channel: OtpChannel;
  expiresInSeconds: number;
  deliveryMode: 'preview_direct';
  previewCode: string;
}

interface WorkspaceContextValue {
  data: WorkspaceBootstrapData | null;
  loading: boolean;
  error: string | null;
  firebaseUser: User | null;
  authBusy: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<UserProfile | null>;
  requestOtp: (identifier: string, channel: OtpChannel) => Promise<OtpRequestResponse>;
  verifyOtp: (challengeId: string, code: string) => Promise<UserProfile>;
  signOut: () => Promise<void>;
  refreshWorkspace: () => Promise<WorkspaceBootstrapData | null>;
  apiFetch: <T = unknown>(url: string, init?: RequestInit) => Promise<T>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [data, setData] = useState<WorkspaceBootstrapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Store session tokens strictly in memory (never localStorage or sessionStorage)
  const idTokenRef = useRef<string | null>(null);
  const otpTokenRef = useRef<string | null>(null);

  const apiFetch = useCallback(async <T = unknown>(url: string, init?: RequestInit): Promise<T> => {
    const headers = new Headers(init?.headers ?? {});
    if (!headers.has('Content-Type') && init?.body && typeof init.body === 'string') {
      headers.set('Content-Type', 'application/json');
    }
    if (otpTokenRef.current) {
      headers.set('Authorization', `Bearer ${otpTokenRef.current}`);
    } else if (auth.currentUser) {
      try {
        idTokenRef.current = await auth.currentUser.getIdToken();
      } catch {
        idTokenRef.current = null;
      }
      if (idTokenRef.current) {
        headers.set('Authorization', `Bearer ${idTokenRef.current}`);
      }
    } else if (idTokenRef.current) {
      headers.set('Authorization', `Bearer ${idTokenRef.current}`);
    }

    const res = await fetch(url, { ...init, headers });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((json as { error?: string }).error || `Request failed (${res.status})`);
    }
    return json as T;
  }, []);

  const refreshWorkspace = useCallback(async (): Promise<WorkspaceBootstrapData | null> => {
    setError(null);
    try {
      const payload = await apiFetch<WorkspaceBootstrapData>('/api/bootstrap');
      setData(payload);
      return payload;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to OlymGate server.');
      return null;
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);
      if (user) {
        otpTokenRef.current = null;
        try {
          idTokenRef.current = await user.getIdToken();
        } catch {
          idTokenRef.current = null;
        }
      } else {
        idTokenRef.current = null;
      }
      await refreshWorkspace();
    });
    return () => {
      active = false;
      unsub();
    };
  }, [refreshWorkspace]);

  const signInWithGoogle = useCallback(async (): Promise<UserProfile | null> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      otpTokenRef.current = null;
      const result = await signInWithPopup(auth, googleAuthProvider);
      idTokenRef.current = await result.user.getIdToken();
      const payload = await refreshWorkspace();
      return payload?.profile ?? null;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in was cancelled.');
      return null;
    } finally {
      setAuthBusy(false);
    }
  }, [refreshWorkspace]);

  const requestOtp = useCallback(
    async (identifier: string, channel: OtpChannel): Promise<OtpRequestResponse> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        return await apiFetch<OtpRequestResponse>('/api/auth/otp/request', {
          method: 'POST',
          body: JSON.stringify({ identifier, channel }),
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Could not send verification code.';
        setAuthError(message);
        throw err;
      } finally {
        setAuthBusy(false);
      }
    },
    [apiFetch]
  );

  const verifyOtp = useCallback(
    async (challengeId: string, code: string): Promise<UserProfile> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/otp/verify', {
          method: 'POST',
          body: JSON.stringify({ challengeId, code }),
        });
        idTokenRef.current = null;
        otpTokenRef.current = res.token;
        const payload = await refreshWorkspace();
        return payload?.profile ?? res.profile;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'OTP verification failed.';
        setAuthError(message);
        throw err;
      } finally {
        setAuthBusy(false);
      }
    },
    [apiFetch, refreshWorkspace]
  );

  const signOut = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      otpTokenRef.current = null;
      idTokenRef.current = null;
      if (auth.currentUser) {
        await fbSignOut(auth);
      }
      await refreshWorkspace();
    } finally {
      setAuthBusy(false);
    }
  }, [refreshWorkspace]);

  useEffect(() => {
    const preset = data?.profile?.themePreset || 'galaxy-vision';
    document.documentElement.setAttribute('data-theme', preset);
  }, [data?.profile?.themePreset]);

  return (
    <WorkspaceContext.Provider
      value={{
        data,
        loading,
        error,
        firebaseUser,
        authBusy,
        authError,
        signInWithGoogle,
        requestOtp,
        verifyOtp,
        signOut,
        refreshWorkspace,
        apiFetch,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
};

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
