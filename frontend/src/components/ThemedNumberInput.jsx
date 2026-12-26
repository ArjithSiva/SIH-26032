import { useId } from 'react';
import { Minus, Plus } from 'lucide-react';
import { tx } from '../i18n/runtime.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import AppInput from './AppInput.jsx';

/**
 * HarvQ-themed number stepper - replaces every native <input type="number">
 * (no browser spinner arrows). `onChange` receives the new value as a STRING
 * (same shape existing form state already uses), '' when cleared.
 *
 * Props: value, onChange(value), min, max, step=1, label, unit, placeholder,
 *        disabled, required, id, className, inputClassName, allowDecimal.
 */
export default function ThemedNumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  label,
  unit,
  placeholder,
  disabled = false,
  required = false,
  id,
  className = '',
  inputClassName = '',
  allowDecimal,
  ...rest
}) {
  useLanguage();
  const autoId = useId();
  const inputId = id || autoId;
  const decimals = allowDecimal ?? !Number.isInteger(step);

  const num = value === '' || value == null ? null : Number(value);
  const clamp = (n) => {
    let out = n;
    if (min != null && out < min) out = min;
    if (max != null && out > max) out = max;
    return out;
  };
  const fmt = (n) => String(Number(n.toFixed(6)));

  const bump = (dir) => {
    const base = num == null || Number.isNaN(num) ? (min != null ? min - (dir > 0 ? step : 0) : 0) : num;
    onChange(fmt(clamp(base + dir * step)));
  };

  const handleInput = (e) => {
    const raw = e.target.value;
    const re = decimals ? /^-?\d*\.?\d*$/ : /^-?\d*$/;
    if (raw === '' || re.test(raw)) onChange(raw);
  };

  const handleBlur = () => {
    if (num == null || Number.isNaN(num)) return;
    const c = clamp(num);
    if (c !== num) onChange(fmt(c));
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); bump(1); }
    if (e.key === 'ArrowDown') { e.preventDefault(); bump(-1); }
  };

  const atMin = num != null && min != null && num <= min;
  const atMax = num != null && max != null && num >= max;
  const stepBtn =
    'grid h-11 w-11 shrink-0 place-items-center text-primary transition-colors hover:bg-primary-light active:bg-primary-light disabled:cursor-not-allowed disabled:text-muted disabled:opacity-50 disabled:hover:bg-transparent';

  return (
    <div className={className}>
      {label && <label htmlFor={inputId} className="field-label">{tx(label)}</label>}
      <div
        className={`flex items-stretch overflow-hidden rounded border-[1.5px] border-border-strong bg-white transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 ${disabled ? 'bg-surface-alt' : ''}`}
      >
        <button type="button" className={`${stepBtn} border-r border-border-strong`} onClick={() => bump(-1)} disabled={disabled || atMin} aria-label={tx("Decrease")} tabIndex={-1}>
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>
        <AppInput
          {...rest}
          id={inputId}
          type="text"
          inputMode={decimals ? 'decimal' : 'numeric'}
          autoComplete="off"
          value={value ?? ''}
          onChange={handleInput}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          className={`h-11 min-w-0 flex-1 bg-transparent px-3 py-0 text-center font-mono text-p1 font-semibold leading-[2.75rem] text-ink placeholder:font-sans placeholder:font-normal placeholder:leading-[2.75rem] placeholder:text-muted focus:outline-none disabled:text-muted ${inputClassName}`}
        />
        {unit && <span className="grid place-items-center border-l border-border bg-surface-alt px-2.5 text-small-strong text-muted">{tx(unit)}</span>}
        <button type="button" className={`${stepBtn} border-l border-border-strong`} onClick={() => bump(1)} disabled={disabled || atMax} aria-label={tx("Increase")} tabIndex={-1}>
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
