import React from 'react';
import { Check } from 'lucide-react';

export interface AtelierChoiceCardProps {
  selected: boolean;
  onSelect: () => void;
  label: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  mode?: 'radio' | 'toggle';
  tone?: 'default' | 'danger';
  disabled?: boolean;
  className?: string;
  id?: string;
  ariaLabel?: string;
}

export const AtelierChoiceCard: React.FC<AtelierChoiceCardProps> = ({
  selected,
  onSelect,
  label,
  subtitle,
  badge,
  mode = 'radio',
  tone = 'default',
  disabled = false,
  className = '',
  id,
  ariaLabel,
}) => {
  const isDanger = tone === 'danger';
  const indicatorClasses = selected
    ? isDanger
      ? 'border-alora-danger bg-alora-danger text-white'
      : 'border-alora-navy bg-alora-navy text-alora-gold-light'
    : 'border-2 border-[#928A7A] bg-white';

  return (
    <button
      id={id}
      type="button"
      disabled={disabled}
      role={mode === 'radio' ? 'radio' : undefined}
      aria-checked={mode === 'radio' ? selected : undefined}
      aria-pressed={mode === 'toggle' ? selected : undefined}
      aria-label={ariaLabel}
      data-atelier-choice="true"
      data-selected={selected ? 'true' : 'false'}
      data-tone={tone}
      onClick={onSelect}
      className={`alora-choice-card flex min-h-11 items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-xs disabled:cursor-not-allowed disabled:opacity-55 ${className}`.trim()}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <span
          aria-hidden="true"
          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${indicatorClasses}`}
        >
          {selected ? (
            mode === 'toggle' ? (
              <Check className="h-2.5 w-2.5" strokeWidth={3} />
            ) : (
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isDanger ? 'bg-white' : 'bg-alora-gold-light'
                }`}
              />
            )
          ) : null}
        </span>
        <div className="min-w-0 flex-1">
          <span className="block whitespace-normal break-words font-semibold leading-snug">
            {label}
          </span>
          {subtitle ? (
            <span className="mt-0.5 block whitespace-normal break-words text-xs font-normal leading-snug text-alora-muted">
              {subtitle}
            </span>
          ) : null}
        </div>
      </div>
      {badge ? <span className="shrink-0">{badge}</span> : null}
    </button>
  );
};
