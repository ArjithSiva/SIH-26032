import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, LogOut, MoreHorizontal, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { tx } from '../../i18n/runtime.js';

/** Current section lives in ?tab= so the phone's back button steps between sections. */
export function usePanelSection(sections) {
  const [params, setParams] = useSearchParams();
  const wanted = params.get('tab');
  const active = sections.some((s) => s.key === wanted) ? wanted : sections[0].key;
  const select = (key) => {
    setParams(key === sections[0].key ? {} : { tab: key });
    window.scrollTo({ top: 0 });
  };
  return [active, select];
}

const PHONE_TABS = 4;

/** Staff panel layout: sidebar on desktop, bottom tabs on phones. */
export default function PanelShell({ title, subtitle, translateTitle = true, translateSubtitle = true, sections, active, onSelect, links = [], actions, banner, children }) {
  const { t } = useLanguage();
  const { logout } = useAuth();
  const logoutRow = (
    <button type="button" onClick={logout} className="flex min-h-[44px] w-full items-center gap-3 rounded px-3 text-p2 font-semibold text-danger hover:bg-danger-light lg:hidden">
      <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{t('panel.logout')}</span>
    </button>
  );
  const [moreOpen, setMoreOpen] = useState(false);
  const primary = sections.slice(0, PHONE_TABS);
  const rest = sections.slice(PHONE_TABS);
  const current = sections.find((s) => s.key === active);

  useEffect(() => {
    if (!moreOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setMoreOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  const choose = (key) => {
    setMoreOpen(false);
    onSelect(key);
  };

  const row = (s) => {
    const Icon = s.icon;
    const on = s.key === active;
    return (
      <button
        key={s.key}
        type="button"
        onClick={() => choose(s.key)}
        aria-current={on ? 'page' : undefined}
        className={`flex min-h-[44px] w-full items-center gap-3 rounded px-3 text-left text-p2 font-semibold transition-colors ${
          on ? 'bg-primary text-white' : 'text-ink hover:bg-primary-light hover:text-primary'
        }`}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">{tx(s.label)}</span>
      </button>
    );
  };

  const linkRow = ({ to, label, icon: Icon }) => (
    <Link key={to} to={to} className="flex min-h-[44px] items-center gap-3 rounded px-3 text-p2 font-semibold text-muted no-underline hover:bg-primary-light hover:text-primary">
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{tx(label)}</span>
    </Link>
  );

  const tab = (key, label, Icon, on, onClick, extra = {}) => (
    <button
      key={key}
      type="button"
      onClick={onClick}
      {...extra}
      className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[10.5px] font-bold ${on ? 'text-primary' : 'text-muted'}`}
    >
      <span className={`grid h-7 w-10 place-items-center rounded-full ${on ? 'bg-primary-light' : ''}`}>
        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </span>
      <span className="max-w-full truncate leading-none">{tx(label)}</span>
    </button>
  );

  const titleText = translateTitle ? tx(title) : title;
  const subtitleText = subtitle ? (translateSubtitle ? tx(subtitle) : subtitle) : '';
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-5 md:grid md:grid-cols-[232px_minmax(0,1fr)] md:gap-6 md:px-5 md:py-8">
      <aside className="hidden md:block">
        <nav aria-label={titleText} className="card sticky top-4 !p-3">
          <p className="px-3 pt-1 text-p2-strong text-primary">{titleText}</p>
          {subtitle && <p className="px-3 pb-2 text-small text-muted">{subtitleText}</p>}
          <div className="mt-2 space-y-1">{sections.map(row)}</div>
          {links.length > 0 && <div className="mt-3 space-y-1 border-t border-border pt-3">{links.map(linkRow)}</div>}
          {logoutRow}
        </nav>
      </aside>

      <section className="min-w-0">
        {active !== sections[0].key && (
          <div className="mb-2">
            <button
              type="button"
              onClick={() => choose(sections[0].key)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-border-strong bg-paper px-3 text-small-strong text-primary hover:bg-primary-light"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tx('Back to {p0}', { p0: tx(sections[0].short || sections[0].label) })}</span>
            </button>
          </div>
        )}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-small-strong text-muted md:hidden">{subtitle ? `${titleText} · ${subtitleText}` : titleText}</p>
            <h1 className="text-h2">{tx(current?.heading) || tx(current?.label)}</h1>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        {banner}
        <div key={active} className="animate-enter">{children}</div>
      </section>

      {moreOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button type="button" aria-label={t('panel.close')} className="absolute inset-0 h-full w-full bg-ink/45" onClick={() => setMoreOpen(false)} />
          <div role="dialog" aria-modal="true" aria-label={t('panel.more')} className="animate-enter absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-lg border-t border-border-strong bg-surface p-3 pb-[calc(5rem+env(safe-area-inset-bottom))]">
            <div className="mb-1 flex items-center justify-between">
              <p className="px-3 text-p2-strong">{t('panel.more')}</p>
              <button type="button" onClick={() => setMoreOpen(false)} aria-label={t('panel.close')} className="grid h-11 w-11 place-items-center rounded hover:bg-surface-alt">
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-1">{rest.map(row)}</div>
            {links.length > 0 && <div className="mt-2 space-y-1 border-t border-border pt-2">{links.map(linkRow)}</div>}
            {logoutRow}
          </div>
        </div>
      )}

      <nav aria-label={titleText} style={{ paddingBottom: 'env(safe-area-inset-bottom)' }} className="fixed inset-x-0 bottom-0 z-50 select-none border-t border-border bg-surface md:hidden">
        <div className="mx-auto flex h-16 max-w-lg items-stretch px-1">
          {primary.map((s) => tab(s.key, s.short || s.label, s.icon, s.key === active && !moreOpen, () => choose(s.key)))}
          {tab('more', t('panel.more'), MoreHorizontal, moreOpen || rest.some((s) => s.key === active), () => setMoreOpen((v) => !v), { 'aria-expanded': moreOpen })}
        </div>
      </nav>
    </div>
  );
}
