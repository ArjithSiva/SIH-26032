import { useEffect, useState } from 'react';
import { Camera, FileText, Trash2, Upload } from 'lucide-react';
import api from '../../api/api.js';
import { resolveFileUrl } from '../../utils/fileUrl.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import SearchableSelect from '../../components/SearchableSelect.jsx';
import ThemedSelect from '../../components/ThemedSelect.jsx';
import BackToHomeButton from '../../components/BackToHomeButton.jsx';
import { MotionForm, MotionDiv, sectionMotion, cardMotion } from '../../components/motion.js';

const MAX_FILES = 3;
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4MB, matches the backend/Vercel limit

const STATUS_KEYS = {
  open: 'reportComplaint.status.open',
  in_progress: 'reportComplaint.status.inProgress',
  resolved: 'reportComplaint.status.resolved',
};

const CATEGORY_KEYS = [
  { value: 'long_wait', key: 'reportComplaint.category.longWait' },
  { value: 'rude_behaviour', key: 'reportComplaint.category.rudeBehaviour' },
  { value: 'wrong_weight', key: 'reportComplaint.category.wrongWeight' },
  { value: 'payment_delay', key: 'reportComplaint.category.paymentDelay' },
  { value: 'other', key: 'reportComplaint.category.other' },
];

export default function ReportComplaint() {
  const { session } = useAuth();
  const { t } = useLanguage();
  const [centres, setCentres] = useState([]);
  const [centreId, setCentreId] = useState('');
  const [category, setCategory] = useState('other');
  const [message, setMessage] = useState('');
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    const preferred = session.profile.preferredCentres || [];
    if (preferred.length && typeof preferred[0] === 'object') {
      setCentres(preferred);
    } else {
      api.get('/centres').then(({ data }) => setCentres(data));
    }
    api.get(`/complaints/farmer/${session.profile._id}`).then(({ data }) => setHistory(data)).catch(() => {});
  }, [session.profile]);

  const centreOptions = centres.map((c) => ({ value: c._id, label: c.name }));
  const categoryOptions = CATEGORY_KEYS.map((c) => ({ value: c.value, label: t(c.key) }));

  function handleFilesSelected(e) {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';

    for (const f of picked) {
      if (!ALLOWED_TYPES.includes(f.type)) {
        setError(t('reportComplaint.error.fileType'));
        return;
      }
      if (f.size > MAX_FILE_SIZE_BYTES) {
        setError(t('reportComplaint.error.fileSize'));
        return;
      }
    }
    setError('');
    setFiles((prev) => [...prev, ...picked].slice(0, MAX_FILES));
  }

  function removeFile(index) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (files.length === 0) {
      setError(t('reportComplaint.error.attachmentRequired'));
      return;
    }
    setSubmitting(true);
    try {
      const form = new FormData();
      form.append('farmerId', session.profile._id);
      form.append('centreId', centreId);
      form.append('category', category);
      form.append('message', message);
      files.forEach((f) => form.append('attachments', f));

      await api.post('/complaints', form);
      setSubmitted(true);
      setMessage('');
      setFiles([]);
      const { data } = await api.get(`/complaints/farmer/${session.profile._id}`);
      setHistory(data);
    } catch (err) {
      setError(err.response?.data?.message || t('reportComplaint.error.generic'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-5 py-8 md:py-10 animate-fade-in">
      <BackToHomeButton to="/farmer/home" label={t('nav.home')} />

      <div className="border-b border-border pb-5">
        <p className="text-[12px] font-bold uppercase tracking-wider text-accent">Grievance Redressal</p>
        <h1 className="mt-1 text-h1">{t('reportComplaint.title')}</h1>
        <p className="mt-1 text-p2 text-muted">{t('reportComplaint.subtitle')}</p>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <MotionForm onSubmit={handleSubmit} className="card space-y-4 border-t-4 border-t-primary" {...sectionMotion}>
          {error && <p className="rounded border border-danger bg-danger-light px-3 py-2 text-p2 font-medium text-danger">{error}</p>}
          {submitted && <p className="rounded border border-primary bg-primary-light px-3 py-2 text-p2 font-medium text-primary">{t('reportComplaint.submittedNotice')}</p>}

          <SearchableSelect label={t('reportComplaint.centreLabel')} options={centreOptions} value={centreId} onChange={setCentreId} />

          <div>
            <label className="field-label">{t('reportComplaint.categoryLabel')}</label>
            <ThemedSelect value={category} onChange={setCategory} options={categoryOptions} />
          </div>

          <div>
            <label className="field-label">{t('reportComplaint.messageLabel')}</label>
            <textarea required rows={4} className="field-input" value={message} onChange={(e) => setMessage(e.target.value)} />
          </div>

          <div>
            <label className="field-label">{t('reportComplaint.attachmentsLabel')}</label>
            <p className="text-small text-muted">{t('reportComplaint.attachmentsHint')}</p>

            {files.length > 0 && (
              <ul className="mt-2 space-y-1.5">
                {files.map((f, i) => (
                  <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-2 rounded border border-border bg-paper px-3 py-2 text-p2">
                    <span className="flex min-w-0 items-center gap-2">
                      <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <span className="truncate font-medium text-ink">{f.name}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFile(i)}
                      className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-small font-bold text-danger hover:bg-danger-light"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('reportComplaint.removeFile')}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {files.length < MAX_FILES && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <label className="btn-outline cursor-pointer text-small">
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>Upload PDF / Photo</span>
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png"
                    multiple
                    onChange={handleFilesSelected}
                    className="hidden"
                  />
                </label>
                <label className="btn-outline cursor-pointer text-small">
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  <span>{t('reportComplaint.takePhoto')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFilesSelected}
                    className="hidden"
                  />
                </label>
              </div>
            )}
          </div>

          <button type="submit" disabled={submitting || !centreId} className="btn-primary w-full">
            {submitting ? t('reportComplaint.submitting') : t('reportComplaint.submit')}
          </button>
        </MotionForm>

        {/* Complaint History */}
        <div className="space-y-3">
          <h2 className="text-p2-strong uppercase tracking-wider text-muted">{t('reportComplaint.historyTitle')}</h2>
          {history.length === 0 ? (
            <div className="card border-2 border-dashed border-border-strong bg-surface-alt/40 p-6 text-center text-p2 text-muted">
              No complaints filed yet.
            </div>
          ) : (
            history.map((c, i) => (
              <MotionDiv key={c._id} className="card space-y-2" {...cardMotion} transition={{ ...cardMotion.transition, delay: i * 0.05 }}>
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-ink">{c.centre?.name}</p>
                  <span
                    className={`badge capitalize ${
                      c.status === 'resolved'
                        ? 'bg-primary-light text-primary'
                        : c.status === 'in_progress'
                        ? 'bg-accent-light text-accent'
                        : 'bg-surface-alt text-ink'
                    }`}
                  >
                    {t(STATUS_KEYS[c.status] || c.status)}
                  </span>
                </div>
                <p className="text-p2 text-muted">{c.message}</p>
                {c.attachments?.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {c.attachments.map((a, idx) => (
                      <a
                        key={a}
                        href={resolveFileUrl(a)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded border border-border-strong bg-paper px-2.5 py-1 text-[12px] font-bold text-primary no-underline hover:border-primary hover:bg-primary-light"
                      >
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('reportComplaint.attachmentLink')} {idx + 1}</span>
                      </a>
                    ))}
                  </div>
                )}
              </MotionDiv>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
