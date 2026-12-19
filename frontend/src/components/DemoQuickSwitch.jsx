import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, X } from 'lucide-react';
import { useUI } from '../context/UIContext.jsx';

const DEMO_LINKS = [
  { to: '/welcome', label: 'Landing / Overview' },
  { to: '/farmer/login', label: 'Farmer Login' },
  { to: '/farmer/ai', label: 'Agri AI Suite' },
  { to: '/ivr', label: 'IVR Simulator' },
  { to: '/centres/map', label: 'Statewide DPC Map' },
  { to: '/kiosk/TNJ-001', label: 'Yard Kiosk (TNJ-001)' },
  { to: '/officer/login', label: 'Officer Login' },
  { to: '/staff/login', label: 'State Admin Login' },
];

export default function DemoQuickSwitch() {
  const { mobileDrawerOpen } = useUI();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  // Strictly env-gated — never renders in production unless VITE_DEMO_MODE=true.
  if (import.meta.env.VITE_DEMO_MODE !== 'true' || mobileDrawerOpen) {
    return null;
  }

  return (
    <div
      style={{
        bottom: 'max(1rem, env(safe-area-inset-bottom))',
        left: 'max(1rem, env(safe-area-inset-left))',
      }}
      className="fixed z-40"
    >
      {open ? (
        <div className="w-64 overflow-hidden rounded-lg border border-border-strong bg-surface shadow-card-hover">
          <div className="flex items-center justify-between bg-accent px-3 py-2 text-white">
            <span className="text-[12px] font-bold uppercase tracking-wider">SIH Judge Switch</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close demo switcher"
              className="rounded p-0.5 text-white hover:bg-white/20"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <nav className="flex flex-col gap-1 p-2" aria-label="Demo quick switch links">
            {DEMO_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className="rounded px-2.5 py-1.5 text-small-strong text-ink no-underline transition-colors hover:bg-primary-light hover:text-primary"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-ink bg-accent-bright px-3.5 py-2 text-[12px] font-bold text-ink shadow-card-hover hover:bg-accent-light"
        >
          <Compass className="h-4 w-4" aria-hidden="true" />
          <span>Demo</span>
        </button>
      )}
    </div>
  );
}
