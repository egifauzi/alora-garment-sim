import React from 'react';
import { HelpCircle } from 'lucide-react';

export interface TopNavGuideButtonProps {
  onClick: () => void;
}

export const TopNavGuideButton: React.FC<TopNavGuideButtonProps> = ({ onClick }) => (
  <button
    type="button"
    aria-label="Panduan"
    title="Panduan sistem dan kamus kode"
    onClick={onClick}
    className="alora-topnav-action hidden h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-alora-gold/35 bg-white/5 text-xs font-semibold text-alora-linen transition-colors hover:bg-white/10 lg:inline-flex lg:w-auto lg:px-3"
  >
    <HelpCircle className="h-4 w-4 shrink-0 text-alora-gold-light lg:h-3.5 lg:w-3.5" aria-hidden="true" />
    <span className="hidden lg:inline">Panduan</span>
  </button>
);
