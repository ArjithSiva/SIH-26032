import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

const base =
  'inline-flex min-h-[44px] items-center gap-2 rounded border-[1.5px] border-border-strong bg-surface px-3.5 py-2 text-p2 font-bold text-ink no-underline shadow-sm transition-colors hover:border-primary hover:bg-primary-light hover:text-primary active:scale-[0.98]';

/**
 * Themed back control (same surface/border system as the rest of the app).
 *  - `to`      -> always a plain link to that path.
 *  - `onClick` -> in-page "back" (e.g. close a form and return to a list).
 *  - `fallbackTo` (with no `to`/`onClick`) -> real history-back when the user
 *    arrived from inside the app, otherwise go to the fallback path.
 */
export default function BackButton({ to, onClick, fallbackTo = '/', label, className = '' }) {
  const navigate = useNavigate();
  const location = useLocation();

  if (to) {
    return (
      <Link to={to} className={`${base} ${className}`}>
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{label}</span>
      </Link>
    );
  }

  const handle = () => {
    if (onClick) return onClick();
    // react-router stores a history index; > 0 means there is an in-app page to go back to.
    const idx = window.history.state?.idx;
    if (typeof idx === 'number' && idx > 0) navigate(-1);
    else navigate(fallbackTo, { replace: true, state: { from: location.pathname } });
    return undefined;
  };

  return (
    <button type="button" onClick={handle} className={`${base} ${className}`}>
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
