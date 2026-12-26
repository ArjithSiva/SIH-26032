import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { tx } from '../i18n/runtime.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import AppInput from './AppInput.jsx';

function normalizeOption(opt) {
  if (typeof opt === 'string') return { value: opt, label: opt, noTranslate: false };
  return {
    value: opt.value,
    label: opt.label ?? String(opt.value),
    disabled: Boolean(opt.disabled),
    noTranslate: Boolean(opt.noTranslate),
  };
}

/**
 * Option A Earthy Modern Civic-Agri themed select / searchable combobox.
 * Supports free-text entry (allowCustom) for taluk/village fallbacks and full
 * keyboard navigation (ArrowUp/Down, Enter, Escape).
 */
export default function ThemedSelect({
  options = [],
  value = '',
  onChange,
  placeholder = 'Select an option',
  searchable = false,
  allowCustom = false,
  disabled = false,
  noTranslate = false,
  className = '',
  id,
  name,
  ariaLabel,
}) {
  useLanguage();
  const normalized = useMemo(() => options.map(normalizeOption), [options]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const rootRef = useRef(null);

  const selectedOpt = useMemo(
    () => normalized.find((o) => String(o.value) === String(value)),
    [normalized, value]
  );
  const selectedLabel = selectedOpt ? selectedOpt.label : value || '';
  const skipSelectedTranslate = noTranslate || Boolean(selectedOpt?.noTranslate);

  const filtered = useMemo(() => {
    if (!searchable || !query.trim()) return normalized;
    const q = query.trim().toLowerCase();
    return normalized.filter(
      (o) => o.label.toLowerCase().includes(q) || String(o.value).toLowerCase().includes(q)
    );
  }, [normalized, query, searchable]);

  useEffect(() => {
    const onOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    setHighlightIndex(0);
  }, [query, open]);

  function selectValue(val) {
    if (normalized.some((o) => o.disabled && String(o.value) === String(val))) return;
    onChange?.(val);
    setOpen(false);
    setQuery('');
  }

  function handleKeyDown(e) {
    if (disabled) return;
    if (!open && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown')) {
      e.preventDefault();
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setQuery('');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[highlightIndex]) {
        selectValue(filtered[highlightIndex].value);
      } else if (allowCustom && query.trim()) {
        selectValue(query.trim());
      }
    }
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        id={id}
        name={name}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={handleKeyDown}
        className="field-input flex items-center justify-between gap-2 text-left"
      >
        <span
          translate={skipSelectedTranslate ? 'no' : undefined}
          data-no-translate={skipSelectedTranslate ? 'true' : undefined}
          className={selectedLabel ? 'truncate text-ink' : 'truncate text-muted'}
        >
          {selectedLabel ? (skipSelectedTranslate ? selectedLabel : tx(selectedLabel)) : tx(placeholder)}
        </span>
        <svg
          width="16"
          height="16"
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 text-muted transition-transform duration-150 ${open ? 'rotate-180 text-primary' : ''}`}
        >
          <path d="M5 7.5L10 12.5L15 7.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div className="absolute z-40 mt-1.5 w-full overflow-hidden rounded-lg border-[1.5px] border-border-strong bg-surface shadow-card-hover animate-pop-in">
          {searchable && (
            <div className="border-b border-border bg-surface-alt/60 p-2">
              <AppInput
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={allowCustom ? tx("Search or type custom...") : tx("Search...")}
                className="w-full rounded border border-border-strong bg-white px-2.5 py-1.5 text-p2 text-ink placeholder:text-muted focus:border-primary focus:outline-none"
              />
            </div>
          )}

          <ul role="listbox" className="max-h-60 overflow-y-auto py-1">
            {filtered.map((opt, idx) => {
              const isSelected = String(opt.value) === String(value);
              const isHighlighted = idx === highlightIndex;
              return (
                <li
                  key={`${opt.value}-${idx}`}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={opt.disabled || undefined}
                  onMouseEnter={() => setHighlightIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectValue(opt.value);
                  }}
                  className={`flex items-center justify-between px-3.5 py-2 text-p2 transition-colors ${
                    opt.disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
                  } ${
                    isSelected
                      ? 'bg-primary-light font-bold text-primary'
                      : isHighlighted
                      ? 'bg-surface-alt text-ink'
                      : 'text-ink hover:bg-surface-alt'
                  }`}
                >
                  <span
                    translate={noTranslate || opt.noTranslate ? 'no' : undefined}
                    data-no-translate={noTranslate || opt.noTranslate ? 'true' : undefined}
                    className="truncate"
                  >
                    {noTranslate || opt.noTranslate ? opt.label : tx(opt.label)}
                  </span>
                  {isSelected && <Check className="ml-2 h-4 w-4 shrink-0 text-primary" strokeWidth={2.5} aria-hidden="true" />}
                </li>
              );
            })}

            {allowCustom && query.trim() && !normalized.some((o) => o.label.toLowerCase() === query.trim().toLowerCase()) && (
              <li
                role="option"
                aria-selected={false}
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectValue(query.trim());
                }}
                className="cursor-pointer border-t border-border bg-accent-light/50 px-3.5 py-2 text-p2 font-semibold text-accent hover:bg-accent-light"
              >{tx("Use \"{p0}\"", { p0: query.trim() })}</li>
            )}

            {filtered.length === 0 && !(allowCustom && query.trim()) && (
              <li className="px-3.5 py-3 text-center text-p2 text-muted">{tx("No matching options")}</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
