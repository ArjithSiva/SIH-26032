import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, Share2, Volume2 } from 'lucide-react';
import api from '../api/api.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { saveOfflineGatePass, loadOfflineGatePass } from '../utils/offlineCache.js';
import { MotionDiv } from './motion.js';
import { tx } from '../i18n/runtime.js';

/**
 * The QR encodes a URL back to this booking's live tracking page (rather
 * than a JSON blob) so any phone camera or a gate scanner app can open it
 * directly - the printed card next to it carries the human-readable
 * details (crop, estimated amount, slot) for a quick visual check without
 * scanning at all.
 */
export default function QRGatePass({ booking, offlineSnapshot = false }) {
  const { t, lang } = useLanguage();
  const [qrDataUrl, setQrDataUrl] = useState(null);
  const [usingCachedQr, setUsingCachedQr] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  async function handleListen() {
    if (speaking) return;
    setSpeaking(true);
    const readout = `Gate pass token ${booking.token}. Centre ${booking.centre?.name || 'DPC'}. Date ${booking.date}, slot ${booking.startTime} to ${booking.endTime}. Crop ${booking.crop || ''}, ${booking.plannedQuantity || ''} ${booking.unit || 'bags'}.`;
    try {
      const { data } = await api.post('/voice/tts', { text: readout, lang });
      if (data?.audioBase64) {
        const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
        audio.onended = () => setSpeaking(false);
        audio.onerror = () => setSpeaking(false);
        await audio.play();
        return;
      }
    } catch {
      // Fall back to browser speechSynthesis below.
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      const utter = new SpeechSynthesisUtterance(readout);
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utter);
    } else {
      setSpeaking(false);
    }
  }

  useEffect(() => {
    const url = `${window.location.origin}/farmer/track/${booking.token}`;
    QRCode.toDataURL(url, { margin: 1, width: 220 })
      .then((dataUrl) => {
        setQrDataUrl(dataUrl);
        setUsingCachedQr(false);
        saveOfflineGatePass(booking.token, { booking, qrDataUrl: dataUrl });
      })
      .catch(() => {
        const cached = loadOfflineGatePass(booking.token);
        if (cached?.qrDataUrl) {
          setQrDataUrl(cached.qrDataUrl);
          setUsingCachedQr(true);
        }
      });
  }, [booking]);

  const shareText = [
    `HarvQ DPC Gate Pass`,
    `Token: ${booking.token}`,
    `Centre: ${booking.centre?.name || 'TNCSC DPC'}`,
    `Date & Slot: ${booking.date} | ${booking.startTime}-${booking.endTime}`,
    booking.crop ? `Crop: ${booking.crop}` : null,
    booking.plannedQuantity ? `Quantity: ${booking.plannedQuantity} ${booking.unit || 'bag'}(s)` : null,
    booking.estimatedValue ? `Est. MSP: Rs.${Number(booking.estimatedValue).toLocaleString('en-IN')}` : null,
    `Track: ${window.location.origin}/farmer/track/${booking.token}`,
  ]
    .filter(Boolean)
    .join('\n');
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  return (
    // initial/animate (not whileInView) - this card must be reliably fully
    // visible for window.print() below, so its entrance can't depend on an
    // IntersectionObserver actually firing before the user hits print.
    <MotionDiv
      className="mt-4 overflow-hidden rounded-lg border border-border-strong bg-surface shadow-card print:shadow-none"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 bg-primary px-5 py-3 text-white">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-p2-strong text-white">{t('qrGatePass.title')}</h2>
            {(offlineSnapshot || usingCachedQr) && (
              <span className="rounded-full bg-accent-bright px-2 py-0.5 text-[10px] font-bold text-ink">
                {t('pwa.savedOfflineCopy')}
              </span>
            )}
          </div>
          <p className="text-[11px] text-white/80">{tx("HarvQ · TNCSC Direct Procurement Centre")}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={handleListen}
            disabled={speaking}
            className="btn inline-flex items-center gap-1.5 border border-white/50 bg-white/10 px-3 py-1.5 text-small text-white hover:bg-white/20"
            aria-label={tx("Listen to gate pass")}
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{speaking ? tx("Playing...") : tx("Listen")}</span>
          </button>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="btn inline-flex items-center gap-1.5 border border-accent-light/70 bg-accent-bright px-3 py-1.5 text-small font-bold text-ink no-underline hover:bg-accent-light"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('qrGatePass.shareWhatsapp')}</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn inline-flex items-center gap-1.5 border border-white/50 bg-white/10 px-3 py-1.5 text-small text-white hover:bg-white/20"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('qrGatePass.print')}</span>
          </button>
        </div>
      </div>

      <div className="p-5">
        <div className="rounded border-[1.5px] border-border-strong bg-paper px-3 py-2.5 text-center font-mono text-[16px] font-semibold text-primary sm:text-[18px]">
          {booking.token}
        </div>

        <div className="my-4 -mx-5 border-t-2 border-dashed border-border-strong" />

        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <div className="flex h-[200px] w-[200px] flex-shrink-0 items-center justify-center rounded border border-border-strong bg-white p-1.5">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt={t('qrGatePass.qrAlt')} width={188} height={188} />
            ) : (
              <span className="text-small text-muted">{t('qrGatePass.generating')}</span>
            )}
          </div>

          <div className="w-full space-y-1.5 text-p2">
            <p><span className="font-semibold text-muted">{t('qrGatePass.farmer')}:</span> <strong className="text-ink">{booking.farmer?.name}</strong></p>
            <p><span className="font-semibold text-muted">{t('qrGatePass.centre')}:</span> <strong className="text-ink">{tx(booking.centre?.name)}</strong></p>
            <p><span className="font-semibold text-muted">{t('qrGatePass.dateAndSlot')}:</span> <span className="font-mono font-semibold text-ink">{booking.date} · {booking.startTime}–{booking.endTime}</span></p>
            <p><span className="font-semibold text-muted">{t('qrGatePass.crop')}:</span> {tx(booking.crop) || '—'}</p>
            <p>
              <span className="font-semibold text-muted">{t('qrGatePass.plannedQuantity')}:</span>{' '}
              {booking.plannedQuantity ? `${booking.plannedQuantity} ${booking.unit || t('qrGatePass.unitFallback')}${booking.plannedQuantity === 1 ? '' : 's'}` : '—'}
            </p>
            <p className="pt-1">
              <span className="inline-block rounded bg-accent-light px-2.5 py-1 text-small-strong text-accent">
                {t('qrGatePass.estimatedAmount')}:{' '}
                {booking.estimatedValue ? `₹${Number(booking.estimatedValue).toLocaleString('en-IN')}` : t('qrGatePass.toBeCalculated')}
              </span>
            </p>
          </div>
        </div>

        <p className="mt-4 border-t border-border pt-3 text-small text-muted">{t('qrGatePass.caption')}</p>
      </div>
    </MotionDiv>
  );
}
