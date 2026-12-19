import { createContext, useContext, useState, useCallback } from 'react';
import { purgeUserOfflineCaches } from '../utils/offlineCache.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => {
    const raw = localStorage.getItem('session');
    return raw ? JSON.parse(raw) : null;
  });

  const login = useCallback((token, profile, role) => {
    try {
      const prevRaw = localStorage.getItem('session');
      const prev = prevRaw ? JSON.parse(prevRaw) : null;
      const prevId = prev?.profile?._id || prev?.profile?.id;
      const nextId = profile?._id || profile?.id;
      if (prevId && nextId && String(prevId) !== String(nextId)) {
        purgeUserOfflineCaches();
      }
    } catch {}

    const next = { token, profile, role };
    localStorage.setItem('authToken', token);
    localStorage.setItem('session', JSON.stringify(next));
    setSession(next);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('authToken');
    localStorage.removeItem('session');
    purgeUserOfflineCaches();
    setSession(null);
  }, []);

  return (
    <AuthContext.Provider value={{ session, login, logout }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
