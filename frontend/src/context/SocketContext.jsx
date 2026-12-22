import { createContext, useContext } from 'react';
import { useLiveNotifications } from '../hooks/useLiveNotifications.js';

const SocketContext = createContext(null);

/**
 * Zero-infra realtime provider (Vercel Hobby compatible).
 * Replaces persistent Socket.IO WebSockets with ETag / 304 Not Modified polling
 * while preserving the existing useSocket() contract for all consumers.
 */
export function SocketProvider({ children }) {
  const { notifications: feed, refresh: refreshFeed } = useLiveNotifications({
    enabled: true,
    mode: 'feed',
    intervalMs: 6000,
  });

  // Kept as no-ops so existing Login/Register/Dashboard consumers stay compatible.
  const joinFarmerRoom = () => {};
  const joinCentreRoom = () => {};

  return (
    <SocketContext.Provider
      value={{
        socket: null,
        feed,
        refreshFeed,
        joinFarmerRoom,
        joinCentreRoom,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used within SocketProvider');
  return ctx;
}
