import { NavLink } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext.jsx';

/** Phones: booking a slot and past bookings share one bottom-nav item. */
export default function BookTabs() {
  const { t } = useLanguage();
  const cls = ({ isActive }) =>
    `grid min-h-[44px] place-items-center rounded px-2 text-center text-p2 font-bold no-underline ${isActive ? 'bg-primary text-white' : 'text-ink'}`;
  return (
    <nav aria-label={t('nav.bookSlot')} className="mb-4 grid grid-cols-2 gap-1 rounded-lg border border-border-strong bg-surface p-1 lg:hidden">
      <NavLink to="/farmer/book" className={cls}>{t('nav.bookSlot')}</NavLink>
      <NavLink to="/farmer/bookings" className={cls}>{t('nav.myBookings')}</NavLink>
    </nav>
  );
}
