import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { api, setToken } from './api';

export type User = {
  user_id: string;
  email: string;
  name: string;
  picture?: string | null;
  bio?: string;
};

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  signInGoogle: () => Promise<void>;
  signInDev: (email: string, name?: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const u = await api.authMe();
      setUser(u);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await refresh();
      setLoading(false);
    })();
  }, [refresh]);

  const processSessionId = useCallback(async (sessionId: string) => {
    const res = await fetch('https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data', {
      headers: { 'X-Session-ID': sessionId },
    });
    if (!res.ok) throw new Error('Auth failed');
    const data = await res.json();
    // Send to our backend to create session
    const r = await api.authSession(data.session_token);
    await setToken(r.session_token);
    setUser(r.user);
  }, []);

  const signInGoogle = useCallback(async () => {
    const redirectUrl =
      Platform.OS === 'web'
        ? `${(typeof window !== 'undefined' ? window.location.origin : '')}/`
        : Linking.createURL('auth');
    const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') window.location.href = authUrl;
      return;
    }

    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
    if (result.type !== 'success' || !result.url) return;
    // Parse session_id from URL
    const url = result.url;
    const hashMatch = url.match(/[#?&]session_id=([^&]+)/);
    if (!hashMatch) throw new Error('No session_id in redirect');
    const sessionId = decodeURIComponent(hashMatch[1]);
    await processSessionId(sessionId);
  }, [processSessionId]);

  const signInDev = useCallback(async (email: string, name?: string) => {
    const r = await api.authDevLogin(email, name);
    await setToken(r.session_token);
    setUser(r.user);
  }, []);

  const signOut = useCallback(async () => {
    try { await api.authLogout(); } catch { /* noop */ }
    await setToken(null);
    setUser(null);
  }, []);

  // Web: process URL fragment on mount
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const hash = window.location.hash;
    const search = window.location.search;
    const m = (hash + search).match(/[#?&]session_id=([^&]+)/);
    if (m) {
      processSessionId(decodeURIComponent(m[1]))
        .then(() => {
          window.history.replaceState(null, '', window.location.pathname);
        })
        .catch(console.error);
    }
  }, [processSessionId]);

  return (
    <AuthContext.Provider value={{ user, loading, signInGoogle, signInDev, signOut, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
