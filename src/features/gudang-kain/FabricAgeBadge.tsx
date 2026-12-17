import React from 'react';
import { StatusBadge } from '../../components/shared';
import { getFabricAgingMeta } from '../../domain/fabricAgingHelper';
import type { FabricRoll } from '../../types';

/** Lencana kecil "Umur: X hari"; warna hanya muncul saat roll sudah mulai lama / stok lama. */
export const FabricAgeBadge: React.FC<{ roll: Pick<FabricRoll, 'receivedAt' | 'status'>; className?: string }> = ({
  roll, className,
}) => {
  const meta = getFabricAgingMeta(roll);
  return (
    <StatusBadge
      label={meta.isHighlighted ? meta.badgeLabel : meta.shortAgeLabel}
      tone={meta.isHighlighted ? meta.tone : 'neutral'}
      size="sm"
      className={className}
    />
  );
};
