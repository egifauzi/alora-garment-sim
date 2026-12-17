import React from 'react';
import { ShieldCheck } from 'lucide-react';

export const DevSafeModeNotice: React.FC = () => (
  <div data-testid="dev-safe-mode-notice" className="border-t border-white/12 pt-3">
    <span className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-alora-gold/50 bg-alora-gold/20 px-3 py-1 text-xs font-semibold text-alora-gold-light">
      <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Mode Aman Produksi
    </span>
    <p className="mt-2 text-xs leading-relaxed text-[#E6DEC8]">
      Tombol Kosongkan Semua Data dan Muat Dataset Demo dikunci agar data pabrik tidak terhapus tidak sengaja. Panduan, efek splash, dan ganti peran tetap bisa dipakai.
    </p>
  </div>
);
