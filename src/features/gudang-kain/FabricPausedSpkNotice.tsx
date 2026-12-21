import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { StatusBadge } from '../../components/shared';
import type { ProductionSpk } from '../../types';
import { formatSpkPausedDaysBadge } from '../../utils/formatters';

export const FabricPausedSpkNotice: React.FC<{ spk: ProductionSpk }> = ({ spk }) => {
  const pausedBadge = formatSpkPausedDaysBadge(spk.pausedAt);
  return (
    <div className="rounded-xl border border-alora-border border-l-[3px] border-l-alora-warning bg-white px-3.5 py-2.5 text-xs text-[#14171A]">
      <div className="flex flex-wrap items-center gap-1.5 font-semibold text-alora-warning-ink">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-alora-warning" aria-hidden="true" />
        <span>Ditunda (Kain Cacat)</span>
        {pausedBadge ? <StatusBadge label={pausedBadge} tone="danger" size="sm" /> : null}
      </div>
      <p className="mt-1">
        {spk.pauseReason ? `${spk.pauseReason}. ` : ''}
        Setelah semua motif aktif mendapat roll pengganti lewat Scan Keluar, SPK otomatis dilanjutkan ke Proses Cutting.
      </p>
    </div>
  );
};
