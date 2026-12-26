import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import api from '../api/api.js';
import { disablePush } from '../utils/push.js';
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
    disablePush().catch(() => {});
    setSession(null);
  }, []);

  const updateProfile = useCallback((changes) => {
    setSession((prev) => {
      if (!prev) return prev;
      const next = { ...prev, profile: { ...prev.profile, ...changes } };
      localStorage.setItem('session', JSON.stringify(next));
      return next;
    });
  }, []);

  // Registration saves district/pincode after login, so re-read the farmer once.
  const farmerId = session?.role === 'farmer' ? session.profile?._id || session.profile?.id : null;
  useEffect(() => {
    if (!farmerId) return undefined;
    let active = true;
    api
      .get(`/farmers/${farmerId}`)
      .then(({ data }) => {
        if (!active || !data?._id) return;
        setSession((prev) => {
          if (!prev || prev.role !== 'farmer') return prev;
          const next = { ...prev, profile: { ...prev.profile, ...data } };
          localStorage.setItem('session', JSON.stringify(next));
          return next;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [farmerId]);

  return (
    <AuthContext.Provider value={{ session, login, logout, updateProfile }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
