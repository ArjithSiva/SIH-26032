import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff } from 'lucide-react';
import api from '../api/api.js';
import { tx } from '../i18n/runtime.js';
import { useAuth } from './AuthContext.jsx';
import { useLanguage } from './LanguageContext.jsx';

const CallContext = createContext(null);

/**
 * One voice call at a time, kept above the routes so changing page does not
 * hang up. The LiveKit library is only downloaded when a call starts.
 */
export function CallProvider({ children }) {
  useLanguage();
  const { session } = useAuth();
  const [enabled, setEnabled] = useState(false);
  const [call, setCall] = useState(null); // { bookingId, label, state }
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState('');
  const roomRef = useRef(null);
  const busyRef = useRef(false);

  const role = session?.role;
  useEffect(() => {
    if (role !== 'farmer' && role !== 'officer') return;
    api.get('/calls/status').then(({ data }) => setEnabled(data.enabled)).catch(() => {});
  }, [role]);

  const hangUp = useCallback(() => {
    const room = roomRef.current;
    roomRef.current = null;
    busyRef.current = false;
    document.querySelectorAll('[data-harvq-call]').forEach((el) => el.remove());
    room?.disconnect();
    setCall((current) => {
      if (current) api.post(`/calls/${current.bookingId}/end`).catch(() => {});
      return null;
    });
    setMuted(false);
  }, []);

  useEffect(() => { if (!session) hangUp(); }, [session, hangUp]);

  const startCall = useCallback(async (bookingId, label) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setError('');
    setCall({ bookingId, label, state: 'connecting' });
    try {
      const { data } = await api.post(`/calls/${bookingId}/join`);
      const { Room, RoomEvent, Track } = await import('livekit-client');
      const room = new Room();
      roomRef.current = room;
      const update = () => setCall((c) => c && { ...c, state: room.remoteParticipants.size ? 'talking' : 'waiting' });
      room
        .on(RoomEvent.TrackSubscribed, (track) => {
          if (track.kind !== Track.Kind.Audio) return;
          const audio = track.attach();
          audio.dataset.harvqCall = 'true';
          document.body.appendChild(audio);
        })
        .on(RoomEvent.ParticipantConnected, update)
        // The other side hung up.
        .on(RoomEvent.ParticipantDisconnected, hangUp)
        .on(RoomEvent.Disconnected, () => { if (roomRef.current === room) hangUp(); });
      await room.connect(data.url, data.token);
      await room.localParticipant.setMicrophoneEnabled(true);
      // Cancelled while connecting.
      if (roomRef.current !== room) { room.disconnect(); return; }
      update();
    } catch (err) {
      setError(err.response?.data?.message
        || (err.name === 'NotAllowedError' ? 'Allow the microphone to make a call.' : 'Could not start the call.'));
      hangUp();
    }
  }, [hangUp]);

  const toggleMute = async () => {
    await roomRef.current?.localParticipant.setMicrophoneEnabled(muted);
    setMuted(!muted);
  };

  const status = call?.state === 'talking' ? 'Connected' : call?.state === 'waiting' ? 'Waiting for them to join' : 'Connecting';
  const MicIcon = muted ? MicOff : Mic;

  return (
    <CallContext.Provider value={{ enabled, startCall, activeId: call?.bookingId }}>
      {children}
      {(call || error) && (
        <div className="no-print fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[55] mx-auto flex max-w-md items-center gap-3 rounded-lg border border-border-strong bg-surface p-3 shadow-card-hover md:bottom-5" role="status">
          {call ? (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate text-p2-strong text-primary">{call.label}</p>
                <p className="text-small text-muted">{tx(status)}</p>
              </div>
              <button type="button" onClick={toggleMute} aria-pressed={muted} aria-label={muted ? tx('Unmute') : tx('Mute')} className="grid h-11 w-11 place-items-center rounded-full border border-border-strong bg-paper text-ink">
                <MicIcon className="h-5 w-5" aria-hidden="true" />
              </button>
              <button type="button" onClick={hangUp} aria-label={tx('Hang up')} className="grid h-11 w-11 place-items-center rounded-full bg-danger text-white">
                <PhoneOff className="h-5 w-5" aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <p className="min-w-0 flex-1 text-p2 text-danger">{tx(error)}</p>
              <button type="button" onClick={() => setError('')} className="btn-outline text-small">{tx('Close')}</button>
            </>
          )}
        </div>
      )}
    </CallContext.Provider>
  );
}

export const useCall = () => useContext(CallContext);
