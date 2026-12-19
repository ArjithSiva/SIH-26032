import { useEffect, useMemo, useRef, useState } from 'react';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function parseISO(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function toISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatReadable(iso) {
  const d = parseISO(iso);
  if (!d) return '';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Option A Earthy Modern Civic-Agri calendar-only date picker.
 * Supports min/max ISO bounds (e.g. today .. +30 days for slot booking)
 * without 7-day quick buttons, plus DOB selection in registration.
 */
export default function ThemedDatePicker({
  value = '',
  onChange,
  min,
  max,
  placeholder = 'Select date',
  disabled = false,
  className = '',
  id,
  name,
  ariaLabel,
}) {
  const selected = parseISO(value);
  const minDate = parseISO(min);
  const maxDate = parseISO(max);
  const todayISO = toISO(new Date());

  const [open, setOpen] = useState(false);
  const [viewDate, setViewDate] = useState(() => selected || minDate || new Date());
  const rootRef = useRef(null);

  useEffect(() => {
    if (selected) {
      setViewDate(new Date(selected.getFullYear(), selected.getMonth(), 1));
    }
  }, [value]);

  useEffect(() => {
    const onOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const cells = useMemo(() => {
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const out = [];
    for (let i = 0; i < firstDay; i += 1) out.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) out.push(new Date(year, month, d));
    return out;
  }, [year, month]);

  function isDisabled(date) {
    if (!date) return true;
    const iso = toISO(date);
    if (minDate && iso < toISO(minDate)) return true;
    if (maxDate && iso > toISO(maxDate)) return true;
    return false;
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        id={id}
        name={name}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => !disabled && setOpen((v) => !v)}
        className="field-input flex items-center justify-between gap-2 text-left"
      >
        <span className={value ? 'font-mono text-ink' : 'text-muted'}>
          {value ? formatReadable(value) : placeholder}
        </span>
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true" className="shrink-0 text-primary">
          <rect x="3" y="4.5" width="14" height="12.5" rx="2" stroke="currentColor" strokeWidth="1.8" />
          <path d="M3 8.5h14M7 2.5v3M13 2.5v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>

      {open && (
        <div className="absolute z-40 mt-1.5 w-[280px] rounded-lg border-[1.5px] border-border-strong bg-surface p-3 shadow-card-hover animate-pop-in">
          <div className="mb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month - 1, 1))}
              className="rounded px-2 py-1 text-p2 font-bold text-ink hover:bg-surface-alt"
              aria-label="Previous month"
            >
              ‹
            </button>
            <div className="text-p2-strong text-ink">
              {MONTHS[month]} {year}
            </div>
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month + 1, 1))}
              className="rounded px-2 py-1 text-p2 font-bold text-ink hover:bg-surface-alt"
              aria-label="Next month"
            >
              ›
            </button>
          </div>

          <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-bold text-muted">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1">{w}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((date, idx) => {
              if (!date) return <div key={`empty-${idx}`} />;
              const iso = toISO(date);
              const disabledDay = isDisabled(date);
              const isSelected = iso === value;
              const isToday = iso === todayISO;
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={disabledDay}
                  onClick={() => {
                    onChange?.(iso);
                    setOpen(false);
                  }}
                  className={`h-9 w-9 rounded text-[13px] font-semibold tabular-nums transition-colors ${
                    isSelected
                      ? 'bg-primary text-white'
                      : isToday
                      ? 'border border-accent text-accent hover:bg-accent-light'
                      : disabledDay
                      ? 'cursor-not-allowed text-muted/40'
                      : 'text-ink hover:bg-primary-light hover:text-primary'
                  }`}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
