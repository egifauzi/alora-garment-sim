import React from 'react';
import { HelpCircle } from 'lucide-react';

export interface FooterGuideButtonProps {
  onClick: () => void;
}

export const FooterGuideButton: React.FC<FooterGuideButtonProps> = ({ onClick }) => (
  <button
    type="button"
    data-testid="footer-guide-btn"
    aria-label="Buka panduan sistem dan kamus kode"
    onClick={onClick}
    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy transition-colors hover:bg-alora-stone sm:min-h-10 lg:hidden"
  >
    <HelpCircle className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
    <span>Panduan</span>
  </button>
);
