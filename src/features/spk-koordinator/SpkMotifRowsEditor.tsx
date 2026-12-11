import React, { useId, useMemo } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { FabricMotif } from '../../types';
import { formatQty } from '../../utils/formatters';
import { AloraSelect, EntityThumbnail, NumericInput } from '../../components/shared';
import type { AloraSelectOption } from '../../components/shared';

export interface MotifDraftRow {
  rowKey: string;
  motifId: string;
  targetRolls: number;
}

export interface MotifStockStat {
  inStockRolls: number;
  inStockYards: number;
  pendingRolls: number;
  fabricName: string;
}

export interface SpkMotifRowsEditorProps {
  activeMotifs: FabricMotif[];
  motifRows: MotifDraftRow[];
  motifStockStats: Map<string, MotifStockStat>;
  totalTargetRolls: number;
  onAddRow: () => void;
  onChangeMotif: (rowKey: string, motifId: string) => void;
  onChangeTargetRolls: (rowKey: string, targetRolls: number) => void;
  onRemoveRow: (rowKey: string) => void;
}

interface SpkMotifRowItemProps {
  row: MotifDraftRow;
  activeMotifs: FabricMotif[];
  motifStockStats: Map<string, MotifStockStat>;
  otherUsedIdsKey: string;
  canRemove: boolean;
  onChangeMotif: (rowKey: string, motifId: string) => void;
  onChangeTargetRolls: (rowKey: string, targetRolls: number) => void;
  onRemoveRow: (rowKey: string) => void;
}

const SpkMotifRowItem: React.FC<SpkMotifRowItemProps> = ({
  row,
  activeMotifs,
  motifStockStats,
  otherUsedIdsKey,
  canRemove,
  onChangeMotif,
  onChangeTargetRolls,
  onRemoveRow,
}) => {
  const rowId = useId();
  const stat = motifStockStats.get(row.motifId);
  const selectedMotif = activeMotifs.find((m) => m.id === row.motifId);
  const overStock = stat && row.targetRolls > stat.inStockRolls;

  const motifOptions = useMemo<AloraSelectOption[]>(() => {
    const usedInOtherRows = new Set(
      otherUsedIdsKey ? otherUsedIdsKey.split('|') : []
    );
    return activeMotifs.map((m) => {
      const mStat = motifStockStats.get(m.id);
      const isDuplicate = usedInOtherRows.has(m.id);
      return {
        value: m.id,
        entityKind: 'motif',
        label: `${m.motifCode} — ${m.motifName}`,
        sublabel: `${m.colorVariant} • ${mStat?.inStockRolls ?? 0} Roll di rak`,
        thumbnailSrc: m.photoUrl,
        thumbnailAlt: m.motifName,
        thumbnailColorHint: m.colorVariant,
        thumbnailInitials: m.motifCode,
        showThumbnail: true,
        previewFacts: [
          { label: 'Stok Tersedia di Rak', value: `${mStat?.inStockRolls ?? 0} Roll` },
          { label: 'Seri Warna', value: m.colorVariant },
        ],
        disabled: isDuplicate,
        badge: isDuplicate ? 'Sudah dipilih' : undefined,
      };
    });
  }, [activeMotifs, motifStockStats, otherUsedIdsKey]);

  return (
    <div className="grid grid-cols-1 items-center gap-3 rounded-xl border border-alora-border bg-white p-3 md:grid-cols-12">
      <div className="md:col-span-5">
        <label htmlFor={`spk-row-motif-${rowId}`} className="mb-1 block text-xs font-semibold text-[#334155] md:hidden">
          Motif Kain
        </label>
        <div className="flex items-center gap-2.5">
          <EntityThumbnail
            src={selectedMotif?.photoUrl}
            alt={selectedMotif?.motifName ?? row.motifId}
            fallbackCode={selectedMotif?.motifCode}
            size="md"
          />
          <AloraSelect
            id={`spk-row-motif-${rowId}`}
            aria-label="Motif Kain"
            value={row.motifId}
            onChange={(e) => onChangeMotif(row.rowKey, e.target.value)}
            options={motifOptions}
            searchable
            searchPlaceholder="Cari kode atau nama motif..."
            showSelectedThumbnail
            className="min-w-0 flex-1 font-semibold"
          />
        </div>
      </div>

      <div className="flex items-center justify-between md:col-span-3 md:justify-end">
        <span className="text-xs text-[#334155] md:hidden">Stok Gudang:</span>
        <div className="text-right text-xs tabular-nums">
          <span
            className={
              (stat?.inStockRolls ?? 0) === 0
                ? 'font-bold text-alora-danger'
                : 'font-bold text-[#14171A]'
            }
          >
            {stat?.inStockRolls ?? 0} Roll
          </span>{' '}
          <span className="text-[#334155]">
            ({formatQty(stat?.inStockYards ?? 0, 'yd')})
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 md:col-span-4 md:justify-end">
        <span className="text-xs font-semibold text-[#14171A] md:hidden">
          Target Roll:
        </span>
        <div className="flex items-center gap-2">
          <label htmlFor={`spk-row-target-${rowId}`} className="sr-only">
            Target Roll untuk {selectedMotif?.motifCode ?? row.motifId}
          </label>
          <NumericInput
            id={`spk-row-target-${rowId}`}
            name={`spkMotifTargetRolls_${row.rowKey}`}
            showStepper
            min={1}
            max={99}
            ariaLabel={`Target Roll untuk ${selectedMotif?.motifCode ?? row.motifId}`}
            value={row.targetRolls}
            onChange={(next) => onChangeTargetRolls(row.rowKey, next)}
            className="w-40"
            inputClassName={`rounded-xl px-2 text-xs font-bold ${
              overStock
                ? 'border-alora-warning-border bg-alora-warning-soft text-alora-warning-ink'
                : 'bg-white text-[#14171A]'
            }`}
          />
          <button
            type="button"
            disabled={!canRemove}
            aria-label={`Hapus baris motif ${selectedMotif?.motifCode ?? row.motifId}`}
            onClick={() => onRemoveRow(row.rowKey)}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-alora-border text-[#334155] hover:bg-alora-danger-soft hover:text-alora-danger disabled:opacity-30"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
      {overStock && (
        <div
          role="status"
          className="rounded-lg border border-alora-warning-border bg-alora-warning-soft px-2.5 py-1.5 text-xs leading-snug font-medium text-alora-warning-ink md:col-span-12"
        >
          Target melebihi stok rak (<span className="font-semibold tabular-nums">{stat.inStockRolls}</span> roll tersedia) —{' '}
          <strong className="font-semibold">SPK tetap dapat diterbitkan sebagai rencana</strong>; kontrol stok berlaku saat scan-out rak.
        </div>
      )}
    </div>
  );
};

export const SpkMotifRowsEditor: React.FC<SpkMotifRowsEditorProps> = ({
  activeMotifs,
  motifRows,
  motifStockStats,
  totalTargetRolls,
  onAddRow,
  onChangeMotif,
  onChangeTargetRolls,
  onRemoveRow,
}) => {
  const allMotifsUsed = motifRows.length >= activeMotifs.length;

  return (
    <div className="space-y-3 rounded-xl border border-alora-border bg-alora-linen p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-display text-xs font-bold text-[#14171A]">
            Daftar Motif Kain
          </span>
          <span className="rounded-full bg-alora-navy px-2.5 py-0.5 text-xs font-bold tabular-nums text-white">
            {motifRows.length} Motif • {totalTargetRolls} Roll
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {allMotifsUsed ? (
            <span className="text-xs font-medium text-alora-muted">
              Semua motif aktif ({activeMotifs.length}) sudah dimasukkan
            </span>
          ) : null}
          <button
            type="button"
            disabled={allMotifsUsed}
            title={
              allMotifsUsed
                ? `Semua motif aktif (${activeMotifs.length}) sudah dimasukkan ke SPK ini.`
                : 'Tambahkan baris motif kain baru'
            }
            onClick={onAddRow}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-[#14171A] hover:bg-alora-stone disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" /> Tambah Motif
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        {motifRows.map((row) => {
          const otherUsedIdsKey = motifRows
            .filter((r) => r.rowKey !== row.rowKey)
            .map((r) => r.motifId)
            .join('|');
          return (
            <SpkMotifRowItem
              key={row.rowKey}
              row={row}
              activeMotifs={activeMotifs}
              motifStockStats={motifStockStats}
              otherUsedIdsKey={otherUsedIdsKey}
              canRemove={motifRows.length > 1}
              onChangeMotif={onChangeMotif}
              onChangeTargetRolls={onChangeTargetRolls}
              onRemoveRow={onRemoveRow}
            />
          );
        })}
      </div>
    </div>
  );
};
