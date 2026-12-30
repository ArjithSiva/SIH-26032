import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Loader2, RotateCcw, Square, Volume2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.jsx';
import { tx } from '../i18n/runtime.js';
import {
  getReadAloudSnapshot,
  readAloud,
  stopActiveReadAloud,
  subscribeReadAloud,
} from '../utils/readAloud.js';
import { hasSpeakableText } from '../utils/speechText.js';

/**
 * Option A inline read-aloud button (parchment / paddy green / turmeric).
 * Hides itself completely when there is no safe speakable text after PII stripping.
 * Syncs with the shared single-active playback controller and stops cleanly on unmount.
 */
export default function SpeakButton({
  text,
  ownerId: ownerIdProp,
  label,
  variant = 'default',
  compact = false,
  showLabel = true,
  preventLink = false,
  className = '',
}) {
  const { lang } = useLanguage();
  const generatedId = useId();
  const ownerId = ownerIdProp || `speak-${generatedId}`;
  const controllerRef = useRef(null);
  const [snap, setSnap] = useState(getReadAloudSnapshot);
  const [localWarning, setLocalWarning] = useState('');

  const canSpeak = useMemo(() => hasSpeakableText(text), [text]);

  useEffect(() => subscribeReadAloud((next) => {
    setSnap(next);
    if (next.ownerId && next.ownerId !== ownerId) {
      setLocalWarning('');
      controllerRef.current = null;
    } else if (next.ownerId === ownerId && next.warning) {
      setLocalWarning(next.warning);
    }
  }), [ownerId]);

  useEffect(() => () => {
    if (getReadAloudSnapshot().ownerId === ownerId) {
      stopActiveReadAloud();
    }
  }, [ownerId]);

  if (!canSpeak) return null;

  const isMine = snap.ownerId === ownerId && snap.state !== 'idle';
  const state = isMine ? snap.state : 'idle';
  const isLoading = state === 'loading';
  const isPlaying = state === 'playing' || state === 'paused';

  const guardEvent = (e) => {
    if (preventLink) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const startPlayback = () => {
    setLocalWarning('');
    controllerRef.current = readAloud(text, lang, () => {}, {
      ownerId,
      explicitLang: true,
      onWarning: (msg) => setLocalWarning(msg),
    });
  };

  const handlePlay = (e) => {
    guardEvent(e);
    startPlayback();
  };

  const handleStop = (e) => {
    guardEvent(e);
    stopActiveReadAloud();
    controllerRef.current = null;
  };

  const handleRepeat = (e) => {
    guardEvent(e);
    if (controllerRef.current && getReadAloudSnapshot().ownerId === ownerId) {
      setLocalWarning('');
      controllerRef.current.repeat();
    } else {
      startPlayback();
    }
  };

  const baseSize = compact
    ? 'min-h-[36px] min-w-[36px] px-2 py-1 text-[12px]'
    : 'min-h-[40px] min-w-[40px] px-2.5 py-1.5 text-[12px]';

  const palette = variant === 'onPrimary'
    ? 'border border-white/50 bg-white/10 text-white hover:bg-white/20 focus-visible:outline-white'
    : 'border border-border-strong bg-paper text-primary hover:bg-primary-light focus-visible:outline-primary';

  const activePalette = variant === 'onPrimary'
    ? 'border border-accent-light/80 bg-accent-bright text-ink hover:bg-accent-light focus-visible:outline-white'
    : 'border border-primary bg-primary text-white hover:bg-primary-dark focus-visible:outline-primary';

  const btnCls = `inline-flex shrink-0 items-center justify-center gap-1.5 rounded font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none ${baseSize} ${palette}`;
  const activeBtnCls = `inline-flex shrink-0 items-center justify-center gap-1.5 rounded font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none ${baseSize} ${activePalette}`;
  const warningCls = variant === 'onPrimary'
    ? 'w-full min-w-0 break-words text-[11px] font-medium text-accent-light'
    : 'w-full min-w-0 break-words text-[11px] font-medium text-muted';

  const playLabel = label || tx('Listen');

  return (
    <div
      className={`flex min-w-0 max-w-full flex-wrap items-center gap-1.5 print:hidden ${className}`}
      onClick={preventLink ? (e) => e.stopPropagation() : undefined}
    >
      {!isMine ? (
        <button
          type="button"
          onClick={handlePlay}
          aria-label={playLabel}
          title={playLabel}
          className={btnCls}
        >
          <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {showLabel && <span className="whitespace-nowrap">{playLabel}</span>}
        </button>
      ) : (
        <>
          <button
            type="button"
            onClick={handleStop}
            aria-label={tx('Stop')}
            title={tx('Stop')}
            className={activeBtnCls}
          >
            {isLoading ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <Square className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="whitespace-nowrap">{isLoading ? tx('Loading') : tx('Stop')}</span>
          </button>
          {isPlaying && (
            <button
              type="button"
              onClick={handleRepeat}
              aria-label={tx('Repeat')}
              title={tx('Repeat')}
              className={btnCls}
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{tx('Repeat')}</span>
            </button>
          )}
        </>
      )}

      {localWarning && (
        <span role="status" aria-live="polite" className={warningCls}>
          {tx(localWarning)}
        </span>
      )}
    </div>
  );
}
