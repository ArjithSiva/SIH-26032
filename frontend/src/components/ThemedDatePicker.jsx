import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import ThemedSelect from './ThemedSelect.jsx';
import { tx } from '../i18n/runtime.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import AppInput from './AppInput.jsx';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function parseISO(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return date;
}

function toISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatNumeric(iso) {
  const d = parseISO(iso);
  if (!d) return '';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function parseNumericDate(str) {
  const clean = (str || '').trim().replace(/[-.\s]/g, '/');
  const m = clean.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return toISO(date);
}

/**
 * Option A Earthy Modern Civic-Agri calendar-only date picker.
 * Uses custom ThemedSelect Month & Year dropdowns (zero native <select> popups)
 * AND a synced numeric DD/MM/YYYY input obeying min/max bounds.
 * Intentionally no 7-day quick buttons.
 */
export default function ThemedDatePicker({
  value = '',
  onChange,
  min,
  max,
  placeholder = 'DD/MM/YYYY',
  disabled = false,
  className = '',
  id,
  name,
  ariaLabel,
}) {
  useLanguage();
  const selected = parseISO(value);
  const minDate = parseISO(min);
  const maxDate = parseISO(max);
  const todayISO = toISO(new Date());
  const currentYear = new Date().getFullYear();

  const minYear = minDate ? minDate.getFullYear() : 1920;
  const maxYear = maxDate ? maxDate.getFullYear() : currentYear + 2;

  const yearOptions = useMemo(() => {
    const start = Math.min(minYear, maxYear);
    const end = Math.max(minYear, maxYear);
    const years = [];
    for (let y = end; y >= start; y -= 1) years.push({ value: String(y), label: String(y) });
    return years;
  }, [minYear, maxYear]);

  const monthOptions = useMemo(
    () => MONTHS.map((m, idx) => ({ value: String(idx), label: m })),
    []
  );

  const [open, setOpen] = useState(false);
  const [numericText, setNumericText] = useState(() => formatNumeric(value));
  const [numericError, setNumericError] = useState('');
  const [viewDate, setViewDate] = useState(() => selected || minDate || new Date());
  const rootRef = useRef(null);

  useEffect(() => {
    setNumericText(formatNumeric(value));
    setNumericError('');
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

  function isOutOfRange(iso) {
    if (min && iso < min) return true;
    if (max && iso > max) return true;
    return false;
  }

  function handleNumericChange(raw) {
    setNumericText(raw);
    setNumericError('');
    if (!raw.trim()) {
      onChange?.('');
      return;
    }
    const iso = parseNumericDate(raw);
    if (!iso) return;
    if (isOutOfRange(iso)) {
      setNumericError('Date is outside allowed range');
      return;
    }
    const d = parseISO(iso);
    if (d) setViewDate(new Date(d.getFullYear(), d.getMonth(), 1));
    onChange?.(iso);
  }

  function handleNumericBlur() {
    if (!numericText.trim()) {
      setNumericError('');
      return;
    }
    const iso = parseNumericDate(numericText);
    if (!iso) {
      setNumericError('Use DD/MM/YYYY format');
    } else if (isOutOfRange(iso)) {
      setNumericError('Date is outside allowed range');
    } else {
      setNumericText(formatNumeric(iso));
      setNumericError('');
    }
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <AppInput
          type="text"
          id={id}
          name={name}
          disabled={disabled}
          aria-label={ariaLabel}
          inputMode="numeric"
          placeholder={placeholder}
          value={numericText}
          onChange={(e) => handleNumericChange(e.target.value)}
          onBlur={handleNumericBlur}
          onFocus={() => !disabled && setOpen(true)}
          className="field-input pr-11 font-mono"
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={tx("Toggle calendar")}
          aria-expanded={open}
          onClick={() => !disabled && setOpen((v) => !v)}
          className="absolute right-2 rounded p-1.5 text-primary transition-colors hover:bg-primary-light"
        >
          <Calendar className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {numericError && <p className="mt-1 text-[12px] font-medium text-danger">{numericError}</p>}

      {open && (
        <div className="absolute z-40 mt-1.5 w-[312px] rounded-lg border-[1.5px] border-border-strong bg-surface p-3 shadow-card-hover animate-pop-in">
          {/* Custom Option A Month + Year Dropdowns (zero native <select>) */}
          <div className="mb-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month - 1, 1))}
              className="rounded border border-border-strong bg-paper p-1.5 text-ink hover:border-primary hover:bg-primary-light hover:text-primary"
              aria-label={tx("Previous month")}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <ThemedSelect
              ariaLabel="Select month"
              value={String(month)}
              options={monthOptions}
              onChange={(m) => setViewDate(new Date(year, Number(m), 1))}
              className="flex-1 [&_button]:px-2.5 [&_button]:py-1.5 [&_button]:text-[13px] [&_button]:font-semibold"
            />

            <ThemedSelect
              ariaLabel="Select year"
              value={String(year)}
              options={yearOptions}
              searchable={yearOptions.length > 8}
              onChange={(y) => setViewDate(new Date(Number(y), month, 1))}
              className="w-[88px] [&_button]:px-2 [&_button]:py-1.5 [&_button]:font-mono [&_button]:text-[13px] [&_button]:font-semibold"
            />

            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month + 1, 1))}
              className="rounded border border-border-strong bg-paper p-1.5 text-ink hover:border-primary hover:bg-primary-light hover:text-primary"
              aria-label={tx("Next month")}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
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
              const disabledDay = isOutOfRange(iso);
              const isSelected = iso === value;
              const isToday = iso === todayISO;
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={disabledDay}
                  onClick={() => {
                    onChange?.(iso);
                    setNumericText(formatNumeric(iso));
                    setNumericError('');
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
          <p className="mt-2 border-t border-border pt-2 text-[11px] text-muted">
            {tx("Type")}{' '}<span className="font-mono font-semibold text-ink">{tx("DD/MM/YYYY")}</span>{' '}{tx("or pick from calendar.")}
          </p>
        </div>
      )}
    </div>
  );
}
