import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import api from '../api/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { tx } from '../i18n/runtime.js';
import PasswordInput from '../components/PasswordInput.jsx';

export default function ChangePassword() {
  const { session, login } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!session || session.role === 'farmer') return <Navigate to="/staff/login" replace />;
  const home = session.role === 'officer' ? '/officer/dashboard' : '/admin';

  async function handleSubmit(e) {
    e.preventDefault();
    if (form.newPassword !== form.confirm) {
      setError(t('changePassword.mismatch'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/auth/change-password', form);
      login(data.token, { ...session.profile, mustChangePassword: false }, session.role);
      navigate(home, { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || t('changePassword.failed'));
    } finally {
      setBusy(false);
    }
  }

  const field = (key, label, autoComplete) => (
    <div>
      <label className="field-label" htmlFor={key}>{tx(label)}</label>
      <PasswordInput
        id={key}
        required
        autoComplete={autoComplete}
        className="field-input"
        value={form[key]}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
      />
    </div>
  );

  return (
    <div className="mx-auto max-w-md px-5 py-10">
      <form onSubmit={handleSubmit} className="card space-y-4">
        <div>
          <h1 className="text-h2">{t('changePassword.title')}</h1>
          <p className="mt-1 text-p2 text-muted">{t('changePassword.hint')}</p>
        </div>
        {field('currentPassword', t('changePassword.current'), 'current-password')}
        {field('newPassword', t('changePassword.new'), 'new-password')}
        {field('confirm', t('changePassword.confirm'), 'new-password')}
        {error && <p className="text-p2 text-danger">{tx(error)}</p>}
        <button type="submit" disabled={busy} className="btn-primary w-full">
          {busy ? t('common.saving') : t('changePassword.submit')}
        </button>
      </form>
    </div>
  );
}
