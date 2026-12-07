import React from 'react';
import { Trash2 } from 'lucide-react';
import {
  AloraSelect,
  EntityThumbnail,
  NumericInput,
  type AloraSelectOption,
} from '../../components/shared';
import type { GelarRollInspectionItem } from '../../store/storeTypes';
import type { FabricMotif, FabricRoll, GelarRollDisposition } from '../../types';
import { formatQty } from '../../utils/formatters';
import { padRollNum } from '../gudang-kain/fabricUiHelpers';

export const DEFECT_NOTE_CHIPS = ['warna pudar', 'bolong', 'belang', 'sobek pabrik', 'noda oli'] as const;
export const DEFAULT_RETURN_TO_RACK_NOTE = 'Motif lain satu SPK cacat';

export const OFFICIAL_RETURN_RULES = [
  'Roll masih utuh dan belum digunting/dipotong (yard retur = 0).',
  'Wajib 2 tahap serah terima: Tahap 1 ditandai Admin Produksi, Tahap 2 Scan-In fisik oleh Admin Gudang.',
  'Roll tidak sedang dialihkan atau aktif pada SPK lain.',
  'Motif yang sudah memiliki hasil potong tidak boleh menyisakan 0 roll terpakai pada SPK.',
] as const;

export interface GelarDraftEntry {
  rollId: string;
  disposition: GelarRollDisposition;
  reason: string;
  yardReturned: number;
  targetSpkId: string;
  allowOverTarget: boolean;
}

export function createGelarDraftEntry(
  roll: FabricRoll,
  disposition: GelarRollDisposition
): GelarDraftEntry {
  return {
    rollId: roll.id,
    disposition,
    reason: disposition === 'return_to_rack' ? DEFAULT_RETURN_TO_RACK_NOTE : '',
    yardReturned: roll.yardInitial,
    targetSpkId: '',
    allowOverTarget: false,
  };
}

export function countGelarDispositions(entries: readonly GelarDraftEntry[]) {
  return {
    defective: entries.filter((e) => e.disposition === 'defective_return_supplier').length,
    returnToRack: entries.filter((e) => e.disposition === 'return_to_rack').length,
    redirect: entries.filter((e) => e.disposition === 'redirect_to_spk').length,
    hold: entries.filter((e) => e.disposition === 'hold_on_floor').length,
  };
}

export function validateGelarEntries(
  entries: readonly GelarDraftEntry[],
  rollMap: ReadonlyMap<string, FabricRoll>,
  overTargetByRollId: ReadonlyMap<string, string>
): string | null {
  if (entries.length === 0) return 'Pilih atau pindai minimal 1 roll kain untuk diproses.';
  for (const item of entries) {
    const roll = rollMap.get(item.rollId);
    if (!roll) continue;
    if (item.disposition === 'defective_return_supplier') {
      if (!Number.isFinite(item.yardReturned) || item.yardReturned <= 0 || item.yardReturned > roll.yardInitial) {
        return `Yard diretur ${roll.qrCode} wajib antara 0.1 s/d ${roll.yardInitial} yard.`;
      }
      if (!item.reason.trim()) {
        return `Pilih template atau isi catatan singkat cacat untuk roll ${roll.qrCode}.`;
      }
    }
    if (item.disposition === 'redirect_to_spk') {
      if (!item.targetSpkId) return `Pilih SPK tujuan pengalihan untuk roll ${roll.qrCode}.`;
      const overSummary = overTargetByRollId.get(roll.id);
      if (overSummary && (!item.allowOverTarget || !item.reason.trim())) {
        return `Konfirmasi over-target dan isi alasan pengalihan untuk roll ${roll.qrCode}.`;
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
    ...(e.disposition === 'redirect_to_spk'
      ? {
          targetSpkId: e.targetSpkId,
          allowOverTarget: e.allowOverTarget,
          overTargetReason: e.reason.trim() || undefined,
        }
      : {}),
    ...(e.disposition === 'hold_on_floor'
      ? { holdReason: e.reason.trim() || 'Menunggu kain pengganti di ruang produksi' }
      : {}),
  }));
}

export interface GelarBatchRollCardProps {
  roll: FabricRoll;
  motif?: FabricMotif;
  entry: GelarDraftEntry;
  redirectOptions: AloraSelectOption[];
  redirectOverTargetSummary?: string;
  onChange: (next: GelarDraftEntry) => void;
  onRemove: () => void;
}

const DISPOSITION_OPTIONS: Array<{
  value: GelarRollDisposition;
  label: string;
  tone: 'danger' | 'navy' | 'neutral';
}> = [
  { value: 'defective_return_supplier', label: 'Cacat — siapkan retur ke supplier', tone: 'danger' },
  { value: 'return_to_rack', label: 'Dikembalikan ke Rak', tone: 'navy' },
  { value: 'redirect_to_spk', label: 'Alihkan ke SPK Lain', tone: 'neutral' },
  { value: 'hold_on_floor', label: 'Tahan Sementara di Ruang Produksi', tone: 'neutral' },
];

const INPUT_CLS =
  'min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none';

export const GelarBatchRollCard: React.FC<GelarBatchRollCardProps> = ({
  roll,
  motif,
  entry,
  redirectOptions,
  redirectOverTargetSummary,
  onChange,
  onRemove,
}) => {
  const handleSelectDisposition = (nextDisp: GelarRollDisposition) => {
    if (nextDisp === entry.disposition) return;
    if (nextDisp === 'defective_return_supplier') {
      onChange({ ...entry, disposition: nextDisp, yardReturned: roll.yardInitial, reason: '', targetSpkId: '', allowOverTarget: false });
      return;
    }
    if (nextDisp === 'return_to_rack') {
      onChange({ ...entry, disposition: nextDisp, reason: DEFAULT_RETURN_TO_RACK_NOTE, targetSpkId: '', allowOverTarget: false });
      return;
    }
    if (nextDisp === 'redirect_to_spk') {
      const firstTarget = redirectOptions.find((o) => o.value !== '')?.value ?? '';
      onChange({ ...entry, disposition: nextDisp, reason: '', targetSpkId: firstTarget, allowOverTarget: false });
      return;
    }
    onChange({ ...entry, disposition: 'hold_on_floor', reason: 'Menunggu kain pengganti di ruang produksi', targetSpkId: '', allowOverTarget: false });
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
          </div>
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Hapus ${roll.qrCode} dari daftar gelar`}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-alora-border text-alora-muted hover:border-alora-danger-border hover:bg-alora-danger-soft hover:text-alora-danger"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      <div role="radiogroup" aria-label={`Keputusan roll ${roll.qrCode}`} className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {DISPOSITION_OPTIONS.map((opt) => {
          const active = entry.disposition === opt.value;
          const activeCls = opt.tone === 'danger' ? 'border-alora-danger bg-alora-danger text-white' : 'border-alora-navy bg-alora-navy text-white';
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => handleSelectDisposition(opt.value)}
              className={`min-h-10 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                active ? activeCls : 'border-alora-border-strong bg-alora-linen text-[#14171A] hover:bg-white'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {entry.disposition === 'defective_return_supplier' ? (
        <div className="space-y-2.5 rounded-xl border border-alora-danger-border bg-alora-danger-soft/40 p-3">
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor={`gelar-yard-${roll.id}`} className="text-xs font-semibold text-[#14171A]">Yard Diretur</label>
              <button
                type="button"
                onClick={() => onChange({ ...entry, yardReturned: roll.yardInitial })}
                className="rounded-lg border border-alora-border-strong bg-white px-2.5 py-1 text-xs font-semibold tabular-nums text-[#14171A] hover:bg-alora-linen"
              >
                1 Roll Utuh ({roll.yardInitial} yd)
              </button>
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
              <span className="font-semibold text-alora-danger">Karantina: {entry.yardReturned} yd</span>
            </div>
          </div>

          <div>
            <span className="mb-1 block text-xs font-semibold text-[#14171A]">Template Catatan Cacat</span>
            <div className="flex flex-wrap gap-1.5">
              {DEFECT_NOTE_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => onChange({ ...entry, reason: chip })}
                  className={`min-h-8 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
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
            <input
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
          <label htmlFor={`gelar-rack-note-${roll.id}`} className="block text-xs font-semibold text-[#14171A]">Alasan Dikembalikan ke Rak</label>
          <input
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
            Tahap 1: Roll ditandai menunggu diterima kembali di rak hingga Admin Gudang melakukan Scan-In fisik.
          </p>
        </div>
      ) : null}

      {entry.disposition === 'redirect_to_spk' ? (
        <div className="space-y-2 rounded-xl border border-alora-border bg-alora-linen p-3">
          <div>
            <label htmlFor={`gelar-redirect-spk-${roll.id}`} className="mb-1 block text-xs font-semibold text-[#14171A]">Pilih SPK Tujuan (Motif Sama)</label>
            <AloraSelect
              id={`gelar-redirect-spk-${roll.id}`}
              aria-label={`SPK tujuan pengalihan ${roll.qrCode}`}
              value={entry.targetSpkId}
              onChange={(e) => onChange({ ...entry, targetSpkId: e.target.value, allowOverTarget: false })}
              options={redirectOptions}
              showSelectedThumbnail
              className="w-full min-w-0 font-medium"
            />
          </div>
          {redirectOverTargetSummary ? (
            <label htmlFor={`gelar-overtarget-${roll.id}`} className="flex items-start gap-2 rounded-lg border border-alora-warning-border bg-alora-warning-soft px-2.5 py-2 text-xs text-alora-warning-ink">
              <input
                id={`gelar-overtarget-${roll.id}`}
                name={`gelarAllowOverTarget_${roll.id}`}
                type="checkbox"
                checked={entry.allowOverTarget}
                onChange={(e) => onChange({ ...entry, allowOverTarget: e.target.checked })}
                className="mt-0.5 h-4 w-4 accent-alora-navy"
              />
              <span>Konfirmasi melebihi target roll SPK tujuan ({redirectOverTargetSummary}) &amp; isi alasan di bawah.</span>
            </label>
          ) : null}
          <div>
            <label htmlFor={`gelar-redirect-note-${roll.id}`} className="mb-1 block text-xs font-semibold text-[#14171A]">
              Catatan Pengalihan {redirectOverTargetSummary ? '(Wajib)' : '(Opsional)'}
            </label>
            <input
              id={`gelar-redirect-note-${roll.id}`}
              name={`gelarRedirectNote_${roll.id}`}
              type="text"
              autoComplete="off"
              value={entry.reason}
              onChange={(e) => onChange({ ...entry, reason: e.target.value })}
              placeholder="Contoh: Dialihkan ke SPK prioritas dengan motif sama"
              className={INPUT_CLS}
            />
          </div>
        </div>
      ) : null}

      {entry.disposition === 'hold_on_floor' ? (
        <div className="space-y-1.5 rounded-xl border border-alora-border bg-alora-linen p-3">
          <label htmlFor={`gelar-hold-note-${roll.id}`} className="block text-xs font-semibold text-[#14171A]">Catatan Tahan Sementara</label>
          <input
            id={`gelar-hold-note-${roll.id}`}
            name={`gelarHoldNote_${roll.id}`}
            type="text"
            autoComplete="off"
            value={entry.reason}
            onChange={(e) => onChange({ ...entry, reason: e.target.value })}
            placeholder="Contoh: Menunggu roll pengganti tiba di meja gelar"
            className={INPUT_CLS}
          />
          <p className="text-xs text-[#526071]">
            Roll utuh tetap di ruang produksi dan bisa di-scan ulang ke SPK ini atau SPK lain.
          </p>
        </div>
      ) : null}
    </div>
  );
};
