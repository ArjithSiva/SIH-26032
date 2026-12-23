import { Link, useNavigate } from 'react-router-dom';
import { Building2, Globe2, KeyRound, LogOut, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage, SUPPORTED_LANGS } from '../../context/LanguageContext.jsx';
import ThemedSelect from '../ThemedSelect.jsx';
import { tx } from '../../i18n/runtime.js';

/** Shared account/profile panel for State Admin and DPC Officer roles. */
export default function StaffProfilePanel({ centre = null }) {
  const { session, logout } = useAuth();
  const { lang, setLang, t } = useLanguage();
  const navigate = useNavigate();

  const profile = session?.profile || {};
  const isAdmin = session?.role === 'admin';
  const roleLabel = isAdmin ? tx('State Administrator') : tx('Procurement Centre Officer');
  const displayName = profile.name || profile.centreName || (isAdmin ? 'Admin' : 'Officer');
  const initial = displayName.trim().slice(0, 1).toUpperCase();
  const scopeLabel = isAdmin
    ? tx('Tamil Nadu State (All DPCs)')
    : [centre?.name || profile.centreName, centre?.codePrefix || profile.centreCode].filter(Boolean).join(' · ') || tx('Assigned DPC');

  const langOptions = SUPPORTED_LANGS.map((l) => ({ value: l.code, label: l.label, noTranslate: true }));

  function handleLogout() {
    logout();
    navigate(isAdmin ? '/staff/login' : '/officer/login');
  }

  return (
    <div className="max-w-2xl space-y-5">
      <div className="card border border-border-strong">
        <div className="flex flex-wrap items-center gap-4 border-b border-border pb-4">
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-primary text-[22px] font-bold text-white">
            {initial}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-h2 text-ink">{displayName}</h2>
            <p className="mt-0.5 inline-flex items-center gap-1.5 rounded-full bg-primary-light px-2.5 py-0.5 text-[11px] font-bold text-primary">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{roleLabel}</span>
            </p>
          </div>
        </div>

        <dl className="mt-4 space-y-3 text-p2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
            <dt className="inline-flex items-center gap-2 text-muted">
              <User className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{tx('Email / Login ID')}</span>
            </dt>
            <dd className="selectable-text font-mono font-semibold text-ink">
              {profile.email || profile.username || profile.mobileNumber || '—'}
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
            <dt className="inline-flex items-center gap-2 text-muted">
              <Building2 className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{isAdmin ? tx('Assigned State Scope') : tx('Assigned Centre')}</span>
            </dt>
            <dd className="font-semibold text-ink">{scopeLabel}</dd>
          </div>
          {!isAdmin && centre?.district && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-muted">{tx('District')}</dt>
              <dd className="font-semibold text-ink">{tx(centre.district)}</dd>
            </div>
          )}
        </dl>
      </div>

      <div className="card border border-border-strong">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <Globe2 className="h-4 w-4 text-primary" aria-hidden="true" />
          <h3 className="text-h3 text-ink">{tx('Language')}</h3>
        </div>
        <div className="mt-3 max-w-xs">
          <label className="field-label">{tx('App Language')}</label>
          <ThemedSelect
            value={lang}
            onChange={setLang}
            options={langOptions}
            noTranslate
            placeholder={tx('Select language')}
          />
        </div>
      </div>

      <div className="card flex flex-wrap items-center justify-between gap-3 border border-border-strong">
        <Link
          to="/change-password"
          className="btn-outline min-h-[44px] flex-1 px-4 text-small no-underline sm:flex-initial"
        >
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          <span>{t('changePassword.title')}</span>
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="btn-outline min-h-[44px] flex-1 border-danger/40 px-4 text-small text-danger hover:border-danger hover:bg-danger-light sm:flex-initial"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>{t('panel.logout')}</span>
        </button>
      </div>
    </div>
  );
}
