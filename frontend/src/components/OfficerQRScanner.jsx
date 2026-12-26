import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CheckCircle2, Keyboard, X } from 'lucide-react';
import api from '../api/api.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { tx } from '../i18n/runtime.js';
import AppInput from './AppInput.jsx';

function extractTokenFromScan(rawText) {
  const s = String(rawText || '').trim();
  if (!s) return '';
  const match = s.match(/\/farmer\/track\/([^/?#\s]+)/i);
  return match ? decodeURIComponent(match[1]) : s;
}

export default function OfficerQRScanner({ bookings = [], onCheckInBooking, onClose }) {
  const { t } = useLanguage();
  const scannerRef = useRef(null);
  const regionId = 'harvq-officer-qr-reader';

  const [cameraError, setCameraError] = useState('');
  const [scannedToken, setScannedToken] = useState('');
  const [manualToken, setManualToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [remoteBooking, setRemoteBooking] = useState(null);
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState('');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    let html5Qr = null;

    async function startScanner() {
      try {
        html5Qr = new Html5Qrcode(regionId);
        scannerRef.current = html5Qr;
        await html5Qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            if (!active) return;
            const tok = extractTokenFromScan(decodedText);
            if (tok) setScannedToken(tok);
          },
          () => {}
        );
      } catch (err) {
        if (active) {
          setCameraError(
            err?.message || 'Camera access unavailable. You can enter the token manually below.'
          );
        }
      }
    }

    startScanner();

    return () => {
      active = false;
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (instance) {
        instance
          .stop()
          .catch(() => {})
          .finally(() => {
            try {
              instance.clear();
            } catch {}
          });
      }
    };
  }, []);

  const targetToken = (scannedToken || manualToken).trim();
  const localMatch = targetToken
    ? bookings.find((b) => String(b.token || '').toUpperCase() === targetToken.toUpperCase())
    : null;
  const matchedBooking = localMatch || remoteBooking;

  // Fallback lookup via backend when token isn't in the currently loaded page/date.
  useEffect(() => {
    if (!targetToken || localMatch || targetToken.length < 8) {
      setRemoteBooking(null);
      setResolveError('');
      return undefined;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      setResolving(true);
      setResolveError('');
      api
        .get(`/bookings/token/${encodeURIComponent(targetToken)}`)
        .then(({ data }) => {
          if (active && data?.booking) setRemoteBooking(data.booking);
        })
        .catch((err) => {
          if (!active) return;
          setRemoteBooking(null);
          setResolveError(
            err.response?.status === 403
              ? 'This token belongs to another procurement centre.'
              : err.response?.data?.message || 'No booking found for this token.'
          );
        })
        .finally(() => {
          if (active) setResolving(false);
        });
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [targetToken, localMatch]);

  async function handleCheckIn() {
    if (!matchedBooking) return;
    setBusy(true);
    setStatusMsg('');
    try {
      await onCheckInBooking(matchedBooking._id);
      setStatusMsg(`Checked in ${matchedBooking.token}`);
      setScannedToken('');
      setManualToken('');
      setRemoteBooking(null);
    } catch (err) {
      setCameraError(err?.response?.data?.message || 'Check-in failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('officerScanner.title')}
        className="w-full max-w-md overflow-hidden rounded-lg border border-border-strong bg-surface shadow-card-hover"
      >
        <div className="flex items-center justify-between bg-primary px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-accent-light" aria-hidden="true" />
            <h2 className="text-p2-strong text-white">{t('officerScanner.title')}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tx("Close scanner")}
            className="rounded p-1 text-white/85 hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          <div className="overflow-hidden rounded-lg border border-border bg-ink/5">
            <div id={regionId} className="min-h-[220px] w-full" />
          </div>

          {cameraError && (
            <p className="rounded border border-accent/40 bg-accent-light px-3 py-2 text-small text-ink">
              {cameraError}
            </p>
          )}

          {statusMsg && (
            <p className="flex items-center gap-1.5 rounded border border-primary/30 bg-primary-light px-3 py-2 text-small-strong text-primary">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{statusMsg}</span>
            </p>
          )}

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-small-strong text-muted">
              <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('officerScanner.manualLabel')}</span>
            </label>
            <AppInput
              type="text"
              value={scannedToken || manualToken}
              onChange={(e) => {
                setScannedToken('');
                setManualToken(e.target.value);
              }}
              placeholder={`${tx("e.g.")} TNJ-001-20261220-PADDY-S1-Q01`}
              className="field-input font-mono text-small"
            />
          </div>

          {targetToken && (
            <div className="rounded-lg border border-border bg-paper p-3 text-p2">
              {matchedBooking ? (
                <div className="space-y-2">
                  <p className="font-mono text-small-strong text-primary">{matchedBooking.token}</p>
                  <p className="text-small text-ink">
                    {matchedBooking.farmer?.name || tx("Farmer")} · {matchedBooking.startTime}–{matchedBooking.endTime}
                  </p>
                  <button
                    type="button"
                    disabled={busy || matchedBooking.procurementStage !== 'booked'}
                    onClick={handleCheckIn}
                    className="btn-primary w-full disabled:opacity-60"
                  >
                    {matchedBooking.procurementStage !== 'booked'
                      ? tx("Already Checked In")
                      : busy
                      ? tx("Checking in...")
                      : t('officerScanner.checkInNow')}
                  </button>
                </div>
              ) : resolving ? (
                <p className="text-small text-muted">{tx("Looking up token...")}</p>
              ) : (
                <p className="text-small text-danger">
                  {resolveError || tx("No booking found for this token on the selected date.")}
                </p>
              )}
            </div>
          )}

          <button type="button" onClick={onClose} className="btn-outline w-full py-2 text-small">
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>
  );
}
