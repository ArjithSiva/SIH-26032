import { createContext, useContext, useEffect, useState } from 'react';

const STORAGE_KEY = 'harvq-a11y-prefs';
const DEFAULT_PREFS = {
  textSize: 'normal', // 'normal' | 'large' | 'xlarge'
  highContrast: false,
  readableSpacing: false,
  reduceMotion: false,
};

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : { ...DEFAULT_PREFS };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function applyPrefs(prefs) {
  const root = document.documentElement;
  root.classList.toggle('a11y-text-large', prefs.textSize === 'large');
  root.classList.toggle('a11y-text-xlarge', prefs.textSize === 'xlarge');
  root.classList.toggle('a11y-high-contrast', Boolean(prefs.highContrast));
  root.classList.toggle('a11y-readable-spacing', Boolean(prefs.readableSpacing));
  root.classList.toggle('a11y-reduce-motion', Boolean(prefs.reduceMotion));
}

const A11yContext = createContext(null);

export function A11yProvider({ children }) {
  const [prefs, setPrefs] = useState(loadPrefs);

  useEffect(() => {
    applyPrefs(prefs);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {}
  }, [prefs]);

  const resetPrefs = () => setPrefs({ ...DEFAULT_PREFS });

  return (
    <A11yContext.Provider value={{ prefs, setPrefs, resetPrefs, DEFAULT_PREFS }}>
      {children}
    </A11yContext.Provider>
  );
}

export function useA11y() {
  const ctx = useContext(A11yContext);
  if (!ctx) {
    return {
      prefs: DEFAULT_PREFS,
      setPrefs: () => {},
      resetPrefs: () => {},
      DEFAULT_PREFS,
    };
  }
  return ctx;
}
