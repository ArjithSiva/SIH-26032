import { useEffect, useState } from 'react';
import { usePWA } from '../context/PWAContext.jsx';

const PHONE_QUERY = '(max-width: 767px), (max-height: 500px) and (pointer: coarse)';

/** True only for the installed app on a phone: no marketing pages, no IVR. */
export default function useAppMode() {
  const { isStandalone } = usePWA();
  const [phone, setPhone] = useState(() => window.matchMedia?.(PHONE_QUERY).matches ?? false);

  useEffect(() => {
    const mql = window.matchMedia?.(PHONE_QUERY);
    if (!mql) return undefined;
    const onChange = (e) => setPhone(e.matches);
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, []);

  return isStandalone && phone;
}
