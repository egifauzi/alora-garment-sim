import React from 'react';
import { Check, ZoomIn } from 'lucide-react';
import type { AloraSelectOption } from './aloraSelectHelpers';
import { sliceMaxFourSwatches } from './MotifSwatchStrip';
import { SelectOptionThumb } from './SelectOptionThumb';
import { buildMonogramInitials, resolveSwatchStyle } from './swatchColorFallback';

interface AloraSelectOptionRowProps {
  option: AloraSelectOption;
  optionId: string;
  isSelected: boolean;
  isHighlighted: boolean;
  onHighlight: () => void;
  onChoose: (option: AloraSelectOption) => void;
  onPreview: (option: AloraSelectOption) => void;
}

export const AloraSelectOptionRow: React.FC<AloraSelectOptionRowProps> = ({
  option,
  optionId,
  isSelected,
  isHighlighted,
  onHighlight,
  onChoose,
  onPreview,
}) => {
  const rowTone = option.disabled
    ? 'cursor-not-allowed opacity-45 text-alora-passive'
    : isSelected
      ? 'bg-alora-gold-muted font-semibold text-alora-navy'
      : isHighlighted
        ? 'bg-alora-stone text-[#14171A]'
        : 'text-[#14171A] hover:bg-alora-stone';

  const hasThumb = Boolean(option.showThumbnail || option.thumbnailSrc);
  const swatches = option.motifSwatches ?? [];
  const isSelfMotifDuplicate =
    option.entityKind === 'motif' ||
    option.entityKind === 'aksesoris' ||
    (swatches.length === 1 &&
      ((Boolean(option.thumbnailInitials) && swatches[0].code === option.thumbnailInitials) ||
        (Boolean(option.thumbnailSrc) && swatches[0].src === option.thumbnailSrc)));
  const companionSwatches = isSelfMotifDuplicate ? [] : swatches;
  const companionSlice = sliceMaxFourSwatches(companionSwatches);
  const canPreview = !option.disabled && (hasThumb || swatches.length > 0);

  return (
    <div
      className={`flex items-center gap-1 rounded-lg transition-colors duration-150 ${rowTone}`}
      onMouseEnter={() => {
        if (!option.disabled) onHighlight();
      }}
    >
      <button
        id={optionId}
        type="button"
        role="option"
        aria-selected={isSelected}
        data-highlighted={isHighlighted ? 'true' : 'false'}
        disabled={option.disabled}
        onClick={() => onChoose(option)}
        className="flex min-h-11 sm:min-h-10 min-w-0 flex-1 items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs focus-visible:outline-2 focus-visible:outline-alora-navy"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {hasThumb ? (
            <SelectOptionThumb
              option={option}
              size="md"
              boxClassName="h-10 w-10 rounded-xl"
            />
          ) : null}
          <div className="min-w-0 flex-1">
            <div className="break-words leading-snug">{option.label}</div>
            {option.sublabel ? (
              <div className="mt-0.5 whitespace-normal break-words text-xs font-normal leading-snug text-alora-muted">
                {option.sublabel}
              </div>
            ) : null}
            {companionSwatches.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                <span className="mr-0.5 text-[0.6875rem] font-medium text-alora-muted">
                  Motif:
                </span>
                {companionSlice.visible.map((sw, idx) => {
                  const cleanSrc = sw.src?.trim();
                  if (cleanSrc) {
                    return (
                      <img
                        key={`${sw.code ?? sw.name}-${idx}`}
                        src={cleanSrc}
                        alt={sw.name}
                        title={sw.colorVariant ? `${sw.name} (${sw.colorVariant})` : sw.name}
                        className="h-6 w-6 rounded-md border border-alora-border object-cover"
                      />
                    );
                  }
                  const style = resolveSwatchStyle(sw.colorVariant, sw.code ?? sw.name);
                  return (
                    <span
                      key={`${sw.code ?? sw.name}-${idx}`}
                      title={sw.colorVariant ? `${sw.name} (${sw.colorVariant})` : sw.name}
                      style={{ backgroundColor: style.bg, color: style.fg }}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-black/10 text-[0.625rem] font-bold"
                    >
                      {buildMonogramInitials(sw.name)}
                    </span>
                  );
                })}
                {companionSlice.overflowCount > 0 ? (
                  <span className="inline-flex h-6 items-center rounded-md border border-alora-border bg-alora-linen px-1.5 text-[0.6875rem] font-semibold tabular-nums text-alora-navy">
                    +{companionSlice.overflowCount}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {option.badge ? (
            <span className="rounded-md border border-alora-border bg-alora-linen px-1.5 py-0.5 text-xs font-semibold tabular-nums text-alora-muted">
              {option.badge}
            </span>
          ) : null}
          {isSelected ? (
            <Check className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
          ) : null}
        </div>
      </button>

      {canPreview ? (
        <button
          type="button"
          tabIndex={-1}
          aria-label={`Pratinjau ${option.label}`}
          title={`Pratinjau visual ${option.label}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            onPreview(option);
          }}
          className="mr-1.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-alora-border bg-white/90 text-alora-navy transition-colors hover:border-alora-navy hover:bg-alora-linen"
        >
          <ZoomIn className="h-3.5 w-3.5 text-alora-gold-ink" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
};
