import { useState } from 'react';
import { Camera, CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import api from '../api/api.js';
import { tx } from '../i18n/runtime.js';
import { useLanguage } from '../context/LanguageContext.jsx';

const READINESS_STYLES = {
  ready: 'bg-primary-light text-primary',
  needs_drying: 'bg-accent-light text-accent',
  needs_cleaning: 'bg-accent-light text-accent',
  unclear: 'bg-surface-alt text-muted',
};

const READINESS_LABELS = {
  ready: 'Ready for Procurement',
  needs_drying: 'Needs Drying',
  needs_cleaning: 'Needs Cleaning',
  unclear: 'Unclear Photo',
};

/**
 * Optional Grain/Crop Quality Pre-Check card for the Slot Booking flow.
 * Uploads photo via `/api/uploads/crop-photo` (Cloudinary/local fallback) and
 * analyzes readiness via Gemini multimodal `/api/ai/crop-check`.
 */
export default function CropQualityPreCheck({ crop = 'Paddy', online = true }) {
  useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setResult(null);
    setBusy(true);
    try {
      const form = new FormData();
      form.append('photo', file);
      form.append('crop', crop || 'Paddy');

      const { data } = await api.post('/ai/crop-check', form);
      setResult(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not analyze crop photo. Please try again.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  }

  return (
    <div className="card space-y-3 bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-small-strong uppercase tracking-wider text-accent">{tx("Optional Tool")}</p>
          <h3 className="text-p2-strong text-ink">{tx("Pre-Check Crop Quality")}</h3>
          <p className="mt-0.5 text-small text-muted">{tx("Upload a grain photo for {p0} to check moisture risk and prep steps before your slot.", { p0: tx(crop) || tx("your crop") })}</p>
        </div>
        <Camera className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
      </div>

      <label
        className={`btn-outline flex w-full cursor-pointer items-center justify-center gap-2 py-2 text-small ${
          busy || !online ? 'pointer-events-none opacity-60' : ''
        }`}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Camera className="h-4 w-4" aria-hidden="true" />}
        <span>{busy ? tx("Analyzing photo...") : tx("Upload / Capture Grain Photo")}</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="hidden"
          disabled={busy || !online}
          onChange={handleFileChange}
        />
      </label>

      {error && (
        <p className="rounded border border-danger/30 bg-danger-light px-3 py-2 text-small font-semibold text-danger">
          {tx(error)}
        </p>
      )}

      {result && (
        <div className="space-y-2.5 rounded-lg border border-border bg-paper p-3 text-small">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                READINESS_STYLES[result.readinessStatus] || READINESS_STYLES.unclear
              }`}
            >
              {READINESS_LABELS[result.readinessStatus] || result.readinessStatus}
            </span>
            <span className="font-mono text-[11px] font-semibold text-muted">{tx("Moisture risk: {p0}", { p0: result.moistureRisk || tx("unknown") })}</span>
          </div>

          {result.observations?.length > 0 && (
            <ul className="space-y-1 text-ink">
              {result.observations.map((obs, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                  <span>{obs}</span>
                </li>
              ))}
            </ul>
          )}

          {result.prepChecklist?.length > 0 && (
            <div className="border-t border-border pt-2">
              <p className="mb-1 font-bold text-ink">{tx("Prep Checklist")}</p>
              <ul className="space-y-1 text-muted">
                {result.prepChecklist.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-[11px] text-muted">
            {tx("AI-assisted guidance — verify final moisture and grade with your local DPC officer.")}
          </p>
        </div>
      )}
    </div>
  );
}
