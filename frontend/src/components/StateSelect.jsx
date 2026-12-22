import ThemedSelect from './ThemedSelect.jsx';
import { INDIAN_STATES, SUPPORTED_STATES } from '../utils/indianStates.js';
import { useLanguage } from '../context/LanguageContext.jsx';

/** All states are listed; only the supported ones can be picked. */
export default function StateSelect({ value, onChange }) {
  const { t } = useLanguage();
  const soon = t('register.location.stateComingSoon');
  return (
    <div>
      <label className="field-label">{t('register.location.state')}</label>
      <ThemedSelect
        value={value}
        onChange={onChange}
        searchable
        ariaLabel={t('register.location.state')}
        options={INDIAN_STATES.map((name) => {
          const open = SUPPORTED_STATES.includes(name);
          return { value: name, label: open ? name : `${name} (${soon})`, disabled: !open };
        })}
      />
    </div>
  );
}
