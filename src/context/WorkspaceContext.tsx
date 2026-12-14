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
  getAuthHeaders: () => Promise<Record<string, string>>;
  apiFetch: <T = unknown>(url: string, init?: RequestInit) => Promise<T>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

const UI_PREFERENCE_LOCAL_KEYS = new Set([
  'olymgate_accent_hex_v1',
  'olymgate_appearance_v1',
  'olymgate_rgb_glow_mode',
  'olymgate_focus_audio_v1',
  'olymgate_spatial_3d_v1',
  'olymgate_skills_arena_v1',
]);

function clearClientPrivateStorage() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith('olymgate_') && !UI_PREFERENCE_LOCAL_KEYS.has(key)) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // ignore storage access restrictions
  }
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith('olymgate_')) {
        sessionStorage.removeItem(key);
      }
    }
  } catch {
    // ignore storage access restrictions
  }
}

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

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    if (otpTokenRef.current) {
      return { Authorization: `Bearer ${otpTokenRef.current}` };
    }
    if (auth.currentUser) {
      try {
        idTokenRef.current = await auth.currentUser.getIdToken();
      } catch {
        idTokenRef.current = null;
      }
      if (idTokenRef.current) {
        return { Authorization: `Bearer ${idTokenRef.current}` };
      }
    } else if (idTokenRef.current) {
      return { Authorization: `Bearer ${idTokenRef.current}` };
    }
    return {};
  }, []);

  const apiFetch = useCallback(
    async <T = unknown>(url: string, init?: RequestInit): Promise<T> => {
      const headers = new Headers(init?.headers ?? {});
      headers.set('X-Requested-With', 'OlymGate-App');
      if (!headers.has('Content-Type') && init?.body && typeof init.body === 'string') {
        headers.set('Content-Type', 'application/json');
      }
      const authHeaders = await getAuthHeaders();
      for (const [k, v] of Object.entries(authHeaders)) {
        headers.set(k, v);
      }

      const res = await fetch(url, {
        ...init,
        headers,
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const payload = (json ?? {}) as {
          error?: string;
          notice?: string;
          retryAfterMs?: number;
          quotaExceeded?: boolean;
          retryable?: boolean;
        };
        const retryAfterHeader = res.headers.get('retry-after');
        let retryAfterMs: number | undefined =
          typeof payload.retryAfterMs === 'number' && Number.isFinite(payload.retryAfterMs)
            ? payload.retryAfterMs
            : undefined;
        if (retryAfterMs === undefined && retryAfterHeader) {
          const trimmedHeader = retryAfterHeader.trim();
          const sec = Number(trimmedHeader);
          if (Number.isFinite(sec) && sec > 0) {
            retryAfterMs = Math.round(sec * 1000);
          } else {
            const parsedDate = Date.parse(trimmedHeader);
            if (Number.isFinite(parsedDate)) {
              retryAfterMs = Math.max(0, parsedDate - Date.now());
            }
          }
        }
        const err = new Error(
          payload.error || payload.notice || `Request failed (${res.status})`
        ) as Error & {
          status?: number;
          retryAfterMs?: number;
          quotaExceeded?: boolean;
          retryable?: boolean;
        };
        err.status = res.status;
        if (retryAfterMs !== undefined) err.retryAfterMs = retryAfterMs;
        if (payload.quotaExceeded || res.status === 429) err.quotaExceeded = true;
        if (payload.retryable !== undefined) err.retryable = payload.retryable;
        throw err;
      }
      return json as T;
    },
    [getAuthHeaders]
  );

  const revokeActiveOtpToken = useCallback(async () => {
    const activeToken = otpTokenRef.current;
    try {
      const headers: Record<string, string> = { 'X-Requested-With': 'OlymGate-App' };
      if (activeToken) {
        headers.Authorization = `Bearer ${activeToken}`;
      }
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        cache: 'no-store',
      });
    } catch {
      // Non-blocking cleanup
    }
  }, []);

const OFFLINE_BOOTSTRAP_CACHE_KEY = 'olymgate_offline_bootstrap_v1';

function buildOfflineBootstrapData(): WorkspaceBootstrapData {
  const now = new Date().toISOString();
  return {
    isAuthenticated: false,
    isAdmin: false,
    profile: {
      uid: 'guest-offline',
      email: '',
      phoneNumber: null,
      fullName: 'Offline Explorer',
      username: 'offline_explorer',
      role: 'student',
      age: null,
      ageTier: 'adult_18_plus',
      guardianEmail: null,
      guardianConsentVerified: false,
      qualifications: '',
      aboutDetails: '',
      onboardingCompleted: true,
      bio: 'Running 100% locally offline with OMNARIS Local AI & Local Maps.',
      country: 'India',
      learningLevel: 'intermediate',
      interests: ['AI', 'Mathematics', 'Science'],
      skillsToTeach: [],
      skillsToLearn: [],
      avatarUrl: null,
      customLogoUrl: null,
      bannerUrl: null,
      dashboardBgUrl: null,
      themePreset: 'galaxy-vision',
      isVerified: false,
      allowDirectMessages: false,
      reputationPoints: 0,
      createdAt: now,
    },
    connectedModels: [
      {
        id: 'omnaris-local-offline',
        name: 'OMNARIS Local AI (Offline)',
        provider: 'On-Device Local Engine',
        specialty: 'Offline math, STEM, code, founder archive, notes & local maps',
        connected: true,
        modality: 'text',
      },
    ],
    providerStatus: [],
    paymentsEnabled: false,
    users: [],
    memory: [],
    usage: [],
    connections: [],
    communities: [],
    messages: [],
    skillExchanges: [],
    mentorships: [],
    projects: [],
    opportunities: [],
    applications: [],
    marketplaceListings: [],
    serviceOrders: [],
    knowledgeResources: [],
    notifications: [],
    moderationReports: [],
  };
}

function loadOfflineCachedBootstrap(): WorkspaceBootstrapData {
  try {
    const raw = localStorage.getItem(OFFLINE_BOOTSTRAP_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceBootstrapData;
      if (parsed && parsed.profile?.uid) {
        return parsed;
      }
    }
  } catch {
    // ignore cache read errors
  }
  return buildOfflineBootstrapData();
}

  const refreshWorkspace = useCallback(async (): Promise<WorkspaceBootstrapData | null> => {
    setError(null);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const offlineData = loadOfflineCachedBootstrap();
      setData(offlineData);
      setLoading(false);
      return offlineData;
    }
    try {
      const payload = await apiFetch<WorkspaceBootstrapData>('/api/bootstrap');
      if (!payload || typeof payload !== 'object' || !payload.profile?.uid) {
        throw new Error('Workspace bootstrap returned an incomplete profile payload.');
      }
      setData(payload);
      if (!payload.isAuthenticated) {
        try {
          localStorage.setItem(OFFLINE_BOOTSTRAP_CACHE_KEY, JSON.stringify(payload));
        } catch {
          // ignore storage quota errors
        }
      }
      return payload;
    } catch (err) {
      const fallback = loadOfflineCachedBootstrap();
      setData((prev) => prev ?? fallback);
      setError(err instanceof Error ? err.message : 'Unable to connect to OlymGate server.');
      return fallback;
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    let active = true;
    let bootSettled = false;

    const triggerBootstrapOnce = async () => {
      if (!active) return;
      bootSettled = true;
      await refreshWorkspace();
    };

    // Immediate offline boot without waiting on remote Firebase Auth
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      void triggerBootstrapOnce();
    }

    // Safety fallback if Firebase Auth takes too long in a restricted iframe or weak network
    const bootTimer = window.setTimeout(() => {
      if (active && !bootSettled) {
        void triggerBootstrapOnce();
      }
    }, 2200);

    let unsub: (() => void) | undefined;
    try {
      unsub = onAuthStateChanged(auth, async (user) => {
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
        await triggerBootstrapOnce();
      });
    } catch {
      void triggerBootstrapOnce();
    }

    return () => {
      active = false;
      window.clearTimeout(bootTimer);
      unsub?.();
    };
  }, [refreshWorkspace]);

  const signInWithGoogle = useCallback(async (): Promise<UserProfile | null> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await revokeActiveOtpToken();
      otpTokenRef.current = null;
      clearClientPrivateStorage();
      const result = await signInWithPopup(auth, googleAuthProvider);
      idTokenRef.current = await result.user.getIdToken();
      setData(null);
      const payload = await refreshWorkspace();
      return payload?.profile ?? null;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in was cancelled.');
      return null;
    } finally {
      setAuthBusy(false);
    }
  }, [refreshWorkspace, revokeActiveOtpToken]);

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
        if (otpTokenRef.current) {
          await revokeActiveOtpToken();
          otpTokenRef.current = null;
        }
        const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/otp/verify', {
          method: 'POST',
          body: JSON.stringify({ challengeId, code }),
        });
        if (auth.currentUser) {
          await fbSignOut(auth);
        }
        clearClientPrivateStorage();
        idTokenRef.current = null;
        otpTokenRef.current = res.token;
        setData(null);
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
    [apiFetch, refreshWorkspace, revokeActiveOtpToken]
  );

  const signOut = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await revokeActiveOtpToken();
      otpTokenRef.current = null;
      idTokenRef.current = null;
      clearClientPrivateStorage();
      setData(null);
      if (auth.currentUser) {
        await fbSignOut(auth);
      }
      await refreshWorkspace();
    } finally {
      setAuthBusy(false);
    }
  }, [refreshWorkspace, revokeActiveOtpToken]);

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
        getAuthHeaders,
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
