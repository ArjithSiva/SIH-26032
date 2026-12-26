import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.jsx';
import { tx } from '../i18n/runtime.js';

/**
 * Password field with a show / hide button. A real password input on purpose, so
 * the phone keyboard never learns what is typed.
 */
export default function PasswordInput({ className = '', ...props }) {
  useLanguage();
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;

  return (
    <div className="relative">
      <input {...props} type={shown ? 'text' : 'password'} className={`${className} !pr-12`} autoCapitalize="none" spellCheck={false} />
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-label={shown ? tx('Hide password') : tx('Show password')}
        aria-pressed={shown}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded text-muted hover:text-primary"
      >
        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </button>
    </div>
  );
}
