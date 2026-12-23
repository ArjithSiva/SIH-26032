import { useState } from 'react';
import { Download } from 'lucide-react';
import api from '../../api/api.js';
import ThemedSelect from '../ThemedSelect.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { tx } from '../../i18n/runtime.js';

export function localISO(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function StatTile({ label, value, onClick, warn = false }) {
  useLanguage();
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} className={`card !p-4 text-left ${onClick ? 'hover:border-primary' : ''}`}>
      <p className={`font-mono text-h2 ${warn && value > 0 ? 'text-accent' : 'text-primary'}`}>{value ?? '—'}</p>
      <p className="text-small text-muted">{tx(label)}</p>
    </Tag>
  );
}

export function Empty({ children }) {
  return <p className="card text-p2 text-muted">{children}</p>;
}

/** Half-hour time picker; keeps an existing off-grid value selectable. */
export function TimeSelect({ value, onChange, label }) {
  const grid = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
  const options = value && !grid.includes(value) ? [...grid, value].sort() : grid;
  return <ThemedSelect ariaLabel={label} options={options} value={value} onChange={onChange} />;
}

export function DownloadButton({ path, params, filename, label, className = 'btn-outline' }) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function download() {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.get(path, { params, responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError(t('panel.downloadFailed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col">
      <button type="button" disabled={busy} onClick={download} className={`${className} min-h-[44px]`}>
        <Download className="h-4 w-4" aria-hidden="true" />
        {tx(label)}
      </button>
      {error && <span className="mt-1 text-small text-danger">{tx(error)}</span>}
    </span>
  );
}
