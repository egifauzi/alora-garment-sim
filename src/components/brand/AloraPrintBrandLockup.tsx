import React from 'react';
import { AloraLogo } from './AloraLogo';

export type AloraPrintBrandVariant = 'a4-header' | 'a4-slip' | 'thermal';

export interface AloraPrintBrandLockupProps {
  variant: AloraPrintBrandVariant;
  companyName?: string;
  address?: string;
  phone?: string;
  className?: string;
  wordmarkFontSizePt?: number;
}

export const BRAND_WORDMARK_FONT_FAMILY =
  'var(--font-brand-wordmark, "Cinzel", "Cormorant Garamond", Georgia, serif)';

const BRAND_WORDMARK_STYLE: React.CSSProperties = {
  fontFamily: BRAND_WORDMARK_FONT_FAMILY,
};

/**
 * Calibrated monochrome print brand lockup for A4 letterheads, payroll cut-slips,
 * and 203-DPI thermal stickers. Uses Cinzel epigraphic capitals paired with the
 * 1-bit monochrome Alora emblem for optical height symmetry and crisp laser/thermal output.
 */
export const AloraPrintBrandLockup: React.FC<AloraPrintBrandLockupProps> = ({
  variant,
  companyName = 'ALORA GARMENT',
  address,
  phone,
  className = '',
  wordmarkFontSizePt,
}) => {
  if (variant === 'thermal') {
    const thermalWordmarkStyle = wordmarkFontSizePt
      ? { ...BRAND_WORDMARK_STYLE, fontSize: `${wordmarkFontSizePt}pt` }
      : BRAND_WORDMARK_STYLE;
    return (
      <div className={`flex min-w-0 flex-1 items-center gap-1 ${className}`.trim()}>
        <AloraLogo variant="monochrome" size="xs" showWordmark={false} />
        <span
          className="alora-brand-wordmark min-w-0 break-words text-[0.5rem] font-semibold leading-tight tracking-[0.13em] text-black uppercase"
          style={thermalWordmarkStyle}
        >
          {companyName}
        </span>
      </div>
    );
  }

  if (variant === 'a4-slip') {
    return (
      <div className={`flex items-center gap-2 ${className}`.trim()}>
        <AloraLogo variant="monochrome" size="sm" showWordmark={false} />
        <div className="min-w-0">
          <div
            className="alora-brand-wordmark text-[0.8125rem] font-semibold leading-none tracking-[0.14em] text-black uppercase"
            style={BRAND_WORDMARK_STYLE}
          >
            {companyName}
          </div>
          {address && (
            <div className="mt-1 text-xs leading-tight text-[#334155] print:text-black">
              {address}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-3.5 ${className}`.trim()}>
      <AloraLogo variant="monochrome" size="lg" showWordmark={false} />
      <span aria-hidden="true" className="h-9 w-px shrink-0 bg-black/80" />
      <div className="min-w-0">
        <h1
          className="alora-brand-wordmark text-[1.3125rem] font-semibold leading-[1.06] tracking-[0.16em] text-black uppercase"
          style={BRAND_WORDMARK_STYLE}
        >
          {companyName}
        </h1>
        {(address || phone) && (
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-tight tabular-nums text-[#334155] print:text-black">
            {address && <span>{address}</span>}
            {address && phone && <span aria-hidden="true">•</span>}
            {phone && <span>Telp: {phone}</span>}
          </p>
        )}
      </div>
    </div>
  );
};
