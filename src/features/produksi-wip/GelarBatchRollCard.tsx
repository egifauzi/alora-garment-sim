import React from 'react';
import { Trash2 } from 'lucide-react';
import {
  AtelierChoiceCard,
  EntityThumbnail,
  MarqueeTextInput,
  NumericInput,
  StatusBadge,
} from '../../components/shared';
import type { GelarRollInspectionItem } from '../../store/storeTypes';
import type { FabricMotif, FabricRoll, GelarRollDisposition } from '../../types';
import { formatQty } from '../../utils/formatters';
import { padRollNum } from '../gudang-kain/fabricUiHelpers';

export const DEFECT_NOTE_CHIPS = ['warna pudar', 'bolong', 'belang', 'sobek pabrik', 'noda oli'] as const;
export const DEFAULT_RETURN_TO_RACK_NOTE = 'Motif lain satu SPK cacat';
export const PARTIAL_RETURN_ONLY_BADGE = 'Sudah Dipotong — Hanya Retur Sebagian';

export const OFFICIAL_RETURN_RULES = [
  'Roll bagus: dicatat di sini, lalu Admin Gudang scan terima di Gudang Kain agar masuk lagi ke rak stok.',
  'Roll cacat: dicatat di sini, menunggu dijemput Admin Gudang, lalu scan terima ke Rak Retur sebelum dikirim balik ke supplier.',
  'Roll yang belum digunting boleh dikembalikan utuh. Roll yang sudah dipotong hanya bisa diretur sebagian (cacat).',
  'Motif yang sudah ada hasil potongnya tidak boleh kehabisan roll di SPK ini.',
] as const;

export interface GelarDraftEntry {
  rollId: string;
  disposition: GelarRollDisposition;
  reason: string;
  yardReturned: number;
  targetSpkId: string;
  allowOverTarget: boolean;
}

/** Roll yang sudah dipotong (terpakai SPK) tidak boleh dikembalikan utuh ke rak. */
export function isGelarPartialReturnOnly(roll: Pick<FabricRoll, 'status'>): boolean {
  return roll.status === 'consumed_in_spk';
}

export function resolveGelarDefaultDisposition(
  roll: Pick<FabricRoll, 'status'>,
  hasDefectInList: boolean
): GelarRollDisposition {
  if (isGelarPartialReturnOnly(roll)) return 'defective_return_supplier';
  return hasDefectInList ? 'return_to_rack' : 'defective_return_supplier';
}

export function createGelarDraftEntry(
  roll: FabricRoll,
  disposition: GelarRollDisposition
): GelarDraftEntry {
  return {
    rollId: roll.id,
    disposition: isGelarPartialReturnOnly(roll) ? 'defective_return_supplier' : disposition,
    reason: disposition === 'return_to_rack' && !isGelarPartialReturnOnly(roll) ? DEFAULT_RETURN_TO_RACK_NOTE : '',
    yardReturned: isGelarPartialReturnOnly(roll) ? 0 : roll.yardInitial,
    targetSpkId: '',
    allowOverTarget: false,
  };
}

export function countGelarDispositions(entries: readonly GelarDraftEntry[]) {
  return {
    defective: entries.filter((e) => e.disposition === 'defective_return_supplier').length,
    returnToRack: entries.filter((e) => e.disposition === 'return_to_rack').length,
  };
}

export function validateGelarEntries(
  entries: readonly GelarDraftEntry[],
  rollMap: ReadonlyMap<string, FabricRoll>
): string | null {
  if (entries.length === 0) return 'Pilih atau pindai minimal 1 roll kain untuk diproses.';
  for (const item of entries) {
    const roll = rollMap.get(item.rollId);
    if (!roll) continue;
    if (item.disposition !== 'defective_return_supplier' && item.disposition !== 'return_to_rack') {
      return `Pilihan roll ${roll.qrCode} tidak tersedia. Pilih Cacat atau Bagus.`;
    }
    if (item.disposition === 'return_to_rack' && isGelarPartialReturnOnly(roll)) {
      return `Roll ${roll.qrCode} sudah dipotong, jadi hanya bisa diretur sebagian sebagai cacat.`;
    }
    if (item.disposition === 'defective_return_supplier') {
      if (isGelarPartialReturnOnly(roll) && item.yardReturned >= roll.yardInitial) {
        return 'Roll yang sudah dipotong hanya bisa retur sebagian (kurang dari panjang awal roll).';
      }
      if (!Number.isFinite(item.yardReturned) || item.yardReturned <= 0 || item.yardReturned > roll.yardInitial) {
        return `Yard diretur ${roll.qrCode} wajib antara 0.1 s/d ${roll.yardInitial} yard.`;
      }
      if (!item.reason.trim()) {
        return `Pilih template atau isi catatan singkat cacat untuk roll ${roll.qrCode}.`;
      }
    }
  }
  return null;
}

export function buildGelarInspectionItems(entries: readonly GelarDraftEntry[]): GelarRollInspectionItem[] {
  return entries.map((e) => ({
    rollId: e.rollId,
    disposition: e.disposition,
    reason: e.reason.trim() || undefined,
    ...(e.disposition === 'defective_return_supplier'
      ? {
          defectReason: e.reason.trim() || 'Cacat kain ditemukan saat gelar',
          yardReturned: Number(e.yardReturned.toFixed(2)),
        }
      : {}),
    ...(e.disposition === 'return_to_rack'
      ? { returnReason: e.reason.trim() || DEFAULT_RETURN_TO_RACK_NOTE }
      : {}),
  }));
}

export interface GelarBatchRollCardProps {
  roll: FabricRoll;
  motif?: FabricMotif;
  entry: GelarDraftEntry;
  onChange: (next: GelarDraftEntry) => void;
  onRemove: () => void;
}

const DISPOSITION_OPTIONS: Array<{
  value: GelarRollDisposition;
  label: string;
  tone: 'danger' | 'navy';
}> = [
  { value: 'defective_return_supplier', label: 'Cacat — Retur ke Supplier', tone: 'danger' },
  { value: 'return_to_rack', label: 'Bagus — Kembalikan ke Rak Gudang', tone: 'navy' },
];

const INPUT_CLS =
  'min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none';

export const GelarBatchRollCard: React.FC<GelarBatchRollCardProps> = ({
  roll,
  motif,
  entry,
  onChange,
  onRemove,
}) => {
  const partialOnly = isGelarPartialReturnOnly(roll);
  const options = partialOnly ? DISPOSITION_OPTIONS.filter((o) => o.value === 'defective_return_supplier') : DISPOSITION_OPTIONS;

  const handleSelectDisposition = (nextDisp: GelarRollDisposition) => {
    if (nextDisp === entry.disposition) return;
    if (nextDisp === 'defective_return_supplier') {
      onChange({ ...entry, disposition: nextDisp, yardReturned: roll.yardInitial, reason: '', targetSpkId: '', allowOverTarget: false });
      return;
    }
    onChange({ ...entry, disposition: 'return_to_rack', reason: DEFAULT_RETURN_TO_RACK_NOTE, targetSpkId: '', allowOverTarget: false });
  };

  const yardUsedPreview = Math.max(0, Number((roll.yardInitial - entry.yardReturned).toFixed(2)));

  return (
    <div className="space-y-3 rounded-xl border border-alora-border bg-white p-3.5 shadow-2xs">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <EntityThumbnail src={motif?.photoUrl} alt={motif?.motifName ?? roll.motifId} fallbackCode={motif?.motifCode} size="sm" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold tabular-nums text-[#14171A]">
              <span>{roll.qrCode}</span>
              <span className="text-alora-navy">({padRollNum(roll.rollNumber)})</span>
              <span className="text-[#526071]">• {formatQty(roll.yardInitial, 'yd')}</span>
            </div>
            <div className="break-words leading-snug text-xs font-medium text-[#334155]">
              {motif ? `${motif.motifCode} — ${motif.motifName} (${motif.colorVariant})` : roll.motifId}
            </div>
            {partialOnly ? (
              <div className="mt-1">
                <StatusBadge label={PARTIAL_RETURN_ONLY_BADGE} tone="warning" size="sm" wrap />
              </div>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Hapus ${roll.qrCode} dari daftar gelar`}
          className="inline-flex h-10 w-10 min-h-10 min-w-10 shrink-0 items-center justify-center rounded-lg border border-alora-border text-alora-muted hover:border-alora-danger-border hover:bg-alora-danger-soft hover:text-alora-danger"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      <div role="radiogroup" aria-label={`Keputusan roll ${roll.qrCode}`} className="alora-choice-group grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {options.map((opt) => (
          <AtelierChoiceCard
            key={opt.value}
            mode="radio"
            tone={opt.tone === 'danger' ? 'danger' : 'default'}
            selected={entry.disposition === opt.value}
            onSelect={() => handleSelectDisposition(opt.value)}
            label={opt.label}
          />
        ))}
      </div>
      {partialOnly ? (
        <p className="text-xs text-[#526071]">
          Roll ini sudah dipotong untuk SPK, jadi hanya sisa yang cacat yang bisa diretur. Isi yard yang diretur di bawah.
        </p>
      ) : null}

      {entry.disposition === 'defective_return_supplier' ? (
        <div className="space-y-2.5 rounded-xl border border-alora-danger-border bg-alora-danger-soft/40 p-3">
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor={`gelar-yard-${roll.id}`} className="text-xs font-semibold text-[#14171A]">Yard Diretur</label>
              {partialOnly ? null : (
                <button
                  type="button"
                  onClick={() => onChange({ ...entry, yardReturned: roll.yardInitial })}
                  className="inline-flex min-h-10 items-center rounded-lg border border-alora-border-strong bg-white px-2.5 py-1 text-xs font-semibold tabular-nums text-[#14171A] hover:bg-alora-linen"
                >
                  1 Roll Utuh ({roll.yardInitial} yd)
                </button>
              )}
            </div>
            <NumericInput
              id={`gelar-yard-${roll.id}`}
              name={`gelarYardReturned_${roll.id}`}
              value={entry.yardReturned}
              onChange={(v) => onChange({ ...entry, yardReturned: v })}
              allowDecimal
              step={0.5}
              min={0.1}
              max={roll.yardInitial}
              showStepper
              ariaLabel={`Yard Diretur ${roll.qrCode}`}
              inputClassName="rounded-xl bg-white font-bold text-[#14171A]"
            />
            <div className="mt-1.5 flex items-center justify-between text-xs tabular-nums text-[#334155]">
              <span>Terpakai SPK: <strong className="text-[#14171A]">{yardUsedPreview} yd</strong></span>
              <span className="font-semibold text-alora-danger">Diretur: {entry.yardReturned} yd</span>
            </div>
          </div>

          <div>
            <span className="mb-1 block text-xs font-semibold text-[#14171A]">Template Catatan Cacat</span>
            <div className="alora-odd-last-full grid grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap">
              {DEFECT_NOTE_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => onChange({ ...entry, reason: chip })}
                  className={`inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-lg border px-2 py-1 text-[0.6875rem] font-semibold sm:min-h-9 sm:px-2.5 sm:text-xs ${
                    entry.reason.toLowerCase() === chip
                      ? 'border-alora-danger bg-alora-danger text-white'
                      : 'border-alora-border-strong bg-white text-[#14171A] hover:bg-alora-linen'
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor={`gelar-defect-note-${roll.id}`} className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan Singkat Cacat</label>
            <MarqueeTextInput
              id={`gelar-defect-note-${roll.id}`}
              name={`gelarDefectNote_${roll.id}`}
              type="text"
              autoComplete="off"
              value={entry.reason}
              onChange={(e) => onChange({ ...entry, reason: e.target.value })}
              placeholder="Contoh: belang di meter ke-15 / warna pudar"
              className={INPUT_CLS}
            />
          </div>
        </div>
      ) : null}

      {entry.disposition === 'return_to_rack' ? (
        <div className="space-y-1.5 rounded-xl border border-alora-border bg-alora-linen p-3">
          <label htmlFor={`gelar-rack-note-${roll.id}`} className="block text-xs font-semibold text-[#14171A]">Catatan Roll Bagus</label>
          <MarqueeTextInput
            id={`gelar-rack-note-${roll.id}`}
            name={`gelarRackNote_${roll.id}`}
            type="text"
            autoComplete="off"
            value={entry.reason}
            onChange={(e) => onChange({ ...entry, reason: e.target.value })}
            placeholder={DEFAULT_RETURN_TO_RACK_NOTE}
            className={INPUT_CLS}
          />
          <p className="text-xs text-[#526071]">
            Roll bagus ini menunggu Admin Gudang scan terima di Gudang Kain sebelum masuk lagi ke rak stok.
          </p>
        </div>
      ) : null}

    </div>
  );
};
