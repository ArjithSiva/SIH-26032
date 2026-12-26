import { forwardRef, useEffect, useRef } from 'react';
import { usePWA } from '../context/PWAContext.jsx';

/**
 * Chrome on Android adds a password / card / address bar above the keyboard for
 * <input> fields and offers no switch to turn it off. In the installed Android
 * app this renders a one-line <textarea> instead; everywhere else it is a
 * normal input. Passwords are masked with CSS there. The trade-off: the phone
 * keyboard sees an ordinary text box, so suggestions and capitals are switched
 * off, but the keyboard itself decides what it remembers.
 */
const PATTERNS = {
  email: '[^\\s@]+@[^\\s@]+\\.[^\\s@]+',
  number: '-?[0-9]*\\.?[0-9]*',
};
const MODES = { email: 'email', number: 'decimal', tel: 'tel', search: 'search' };
const SWAPPABLE = ['text', 'search', 'tel', 'email', 'number', 'password'];

const AppInput = forwardRef(function AppInput(props, forwardedRef) {
  const { isStandalone, platform } = usePWA();
  const { type = 'text', pattern, className = '', inputMode, onKeyDown, onChange, ...rest } = props;
  const innerRef = useRef(null);
  const swap = isStandalone && platform === 'android' && SWAPPABLE.includes(type);

  // A textarea has no pattern or type checks, so keep the form's validation here.
  const rule = pattern || PATTERNS[type];
  useEffect(() => {
    const el = innerRef.current;
    if (!swap || !el) return;
    const bad = rule && el.value && !new RegExp(`^(?:${rule})$`).test(el.value);
    el.setCustomValidity(bad ? 'Please match the requested format.' : '');
  }, [swap, rule, props.value]);

  if (!swap) return <input ref={forwardedRef} {...props} />;
  const masked = type === 'password';

  const setRef = (el) => {
    innerRef.current = el;
    if (typeof forwardedRef === 'function') forwardedRef(el);
    else if (forwardedRef) forwardedRef.current = el;
  };

  return (
    <textarea
      {...rest}
      ref={setRef}
      rows={1}
      className={`app-input ${masked ? 'app-input-masked' : ''} ${className}`}
      autoCapitalize={masked || type === 'email' ? 'none' : rest.autoCapitalize}
      onCopy={masked ? (e) => e.preventDefault() : rest.onCopy}
      onCut={masked ? (e) => e.preventDefault() : rest.onCut}
      inputMode={inputMode || MODES[type]}
      enterKeyHint={type === 'search' ? 'search' : 'done'}
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      onChange={(e) => {
        if (/[\r\n]/.test(e.target.value)) e.target.value = e.target.value.replace(/[\r\n]+/g, ' ');
        onChange?.(e);
      }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (e.key !== 'Enter' || e.defaultPrevented) return;
        e.preventDefault();
        e.currentTarget.form?.requestSubmit();
      }}
    />
  );
});

export default AppInput;
