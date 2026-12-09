import React from 'react';
import { LayoutTemplate } from 'lucide-react';
import {
  VIEWPORT_LAYOUT_OPTIONS,
  setViewportLayoutMode,
  useViewportLayoutMode,
} from './viewportLayoutConfig';

export const DevViewportLayoutSection: React.FC = () => {
  const mode = useViewportLayoutMode();

  return (
    <div
      data-testid="dev-viewport-layout-selector"
      data-active-layout={mode}
      className="border-t border-white/12 pt-3"
    >
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-[0.01em] text-alora-gold-light">
        <LayoutTemplate className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Tata Letak &amp; Bingkai Layar</span>
      </div>
      <div className="space-y-1.5">
        {VIEWPORT_LAYOUT_OPTIONS.map((option) => {
          const isSelected = mode === option.id;
          return (
            <button
              key={option.id}
              type="button"
              data-layout-option={option.id}
              aria-pressed={isSelected}
              onClick={() => setViewportLayoutMode(option.id)}
              className={`flex min-h-11 w-full flex-col gap-1 rounded-xl border px-3 py-2 text-left transition-colors ${
                isSelected
                  ? 'border-alora-gold bg-alora-gold text-alora-navy-dark'
                  : 'border-white/15 bg-alora-navy-light text-slate-200 hover:border-alora-gold/50 hover:text-white'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-xs font-semibold leading-snug">{option.label}</span>
                <span className="flex shrink-0 items-center gap-1">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold leading-none ${
                      isSelected
                        ? 'bg-alora-navy/15 text-alora-navy-dark'
                        : 'border border-white/20 text-slate-200'
                    }`}
                  >
                    {option.badge}
                  </span>
                  {isSelected && (
                    <span className="rounded-full bg-alora-navy px-2 py-0.5 text-[0.6875rem] font-semibold leading-none text-alora-gold-light">
                      Dipilih
                    </span>
                  )}
                </span>
              </div>
              <span
                className={`text-[0.6875rem] font-normal leading-snug ${
                  isSelected ? 'text-alora-navy-dark/85' : 'text-slate-300'
                }`}
              >
                {option.description}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
