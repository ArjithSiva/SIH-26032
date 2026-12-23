import { motion } from './motionShim.jsx';
import { Check } from 'lucide-react';
import { tx } from '../i18n/runtime.js';
import { useLanguage } from '../context/LanguageContext.jsx';

/**
 * Centered numbered step indicator for the 6-step Farmer Registration wizard.
 * Styled in Option A paddy green (completed/active) + warm parchment (upcoming).
 */
export default function StepIndicator({ steps = [], currentStep = 0, className = '' }) {
  useLanguage();
  return (
    <nav aria-label={tx("Registration steps")} className={`mx-auto mb-6 max-w-2xl ${className}`}>
      <ol className="flex items-start justify-center gap-1 sm:gap-2">
        {steps.map((label, idx) => {
          const isCompleted = idx < currentStep;
          const isActive = idx === currentStep;
          return (
            <li key={label} className="flex flex-1 flex-col items-center text-center">
              <div className="flex w-full items-center">
                <div className={`h-0.5 flex-1 ${idx === 0 ? 'bg-transparent' : idx <= currentStep ? 'bg-primary' : 'bg-border-strong'}`} />
                <motion.span
                  animate={{ scale: isActive ? 1.08 : 1 }}
                  transition={{ duration: 0.2 }}
                  aria-current={isActive ? 'step' : undefined}
                  className={`${isActive ? 'scale-110' : ''} grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 text-xs font-bold tabular-nums transition-colors ${
                    isCompleted
                      ? 'border-primary bg-primary text-white'
                      : isActive
                      ? 'border-accent bg-accent-light text-accent'
                      : 'border-border-strong bg-surface text-muted'
                  }`}
                >
                  {isCompleted ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" /> : idx + 1}
                </motion.span>
                <div
                  className={`h-0.5 flex-1 ${
                    idx === steps.length - 1 ? 'bg-transparent' : idx < currentStep ? 'bg-primary' : 'bg-border-strong'
                  }`}
                />
              </div>
              <span
                className={`mt-1.5 hidden text-[11px] leading-tight sm:block ${
                  isActive ? 'font-bold text-primary' : isCompleted ? 'font-semibold text-ink' : 'text-muted'
                }`}
              >
                {tx(label)}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-center text-small font-semibold text-primary sm:hidden">{tx("Step {p0} of {p1}: {p2}", { p0: currentStep + 1, p1: steps.length, p2: steps[currentStep] })}</p>
    </nav>
  );
}
