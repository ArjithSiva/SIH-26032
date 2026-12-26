import { useEffect, useState } from 'react';
import api from '../../api/api.js';
import { Empty } from '../../components/panel/ui.jsx';
import { tx } from '../../i18n/runtime.js';
import { useLanguage } from '../../context/LanguageContext.jsx';
import AppInput from '../../components/AppInput.jsx';

export default function Handover({ t }) {
  useLanguage();
  const [notes, setNotes] = useState([]);
  const [text, setText] = useState('');
  const [author, setAuthor] = useState('');
  const [error, setError] = useState('');

  const load = () => api.get('/officer/handover').then(({ data }) => setNotes(data)).catch(() => setError(t('panel.loadFailed')));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function add(e) {
    e.preventDefault();
    setError('');
    try {
      await api.post('/officer/handover', { text, author });
      setText('');
      load();
    } catch (err) {
      setError(err.response?.data?.message || t('panel.saveFailed'));
    }
  }

  return (
    <div className="max-w-xl space-y-3">
      <form onSubmit={add} className="card space-y-3">
        <textarea required rows={3} maxLength={500} className="field-input" placeholder={t('handover.placeholder')} value={text} onChange={(e) => setText(e.target.value)} />
        <AppInput maxLength={60} className="field-input" placeholder={t('handover.author')} value={author} onChange={(e) => setAuthor(e.target.value)} />
        {error && <p className="text-p2 text-danger">{tx(error)}</p>}
        <button type="submit" disabled={!text.trim()} className="btn-primary w-full">{t('handover.add')}</button>
      </form>
      {notes.length === 0 && <Empty>{t('handover.none')}</Empty>}
      {notes.map((n) => (
        <div key={n._id} className="card !p-4">
          <p className="whitespace-pre-wrap text-p2">{n.text}</p>
          <p className="mt-1 text-small text-muted">{n.author ? `${n.author} · ` : ''}{new Date(n.createdAt).toLocaleString()}</p>
        </div>
      ))}
    </div>
  );
}
