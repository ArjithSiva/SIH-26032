import { tapHaptic } from '../utils/haptics.js';

/**
 * Reusable accessible toggle switch with strong OFF/ON contrast and symmetric thumb alignment.
 */
export default function ToggleSwitch({ icon: Icon, label, desc, checked, onToggle, compact = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      onClick={() => {
        tapHaptic(6);
        onToggle();
      }}
      className={`toggle-row flex w-full items-center justify-between gap-4 rounded-lg border border-border-strong bg-paper text-left transition-colors hover:bg-surface-alt ${
        compact ? 'min-h-[48px] px-3.5 py-2.5' : 'min-h-[56px] px-4 py-3'
      }`}
    >
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-p2-strong text-ink">
          {Icon && <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
          <span className="break-words">{label}</span>
        </p>
        {desc && <p className="mt-0.5 text-small text-muted">{desc}</p>}
      </div>
      <span
        className={`toggle-track relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-200 ${
          checked ? 'border-primary bg-primary' : 'border-stone-400 bg-stone-300'
        }`}
      >
        <span
          className={`h-5 w-5 rounded-full border border-stone-300/80 bg-white shadow-sm transition-transform duration-200 ${
            checked ? 'translate-x-5 border-transparent' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}
