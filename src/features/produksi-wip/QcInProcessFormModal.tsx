import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ClipboardCheck, X } from 'lucide-react';
import type {
  ActionResult,
  FabricMotif,
  MasterModel,
  ProductionSpk,
  QcInProcessLog,
  RecordQcInProcessParams,
  SewingAssignment,
  SpkMotifItem,
  Worker,
} from '../../types';
import { AloraSelect, MarqueeTextInput, NumericInput, type AloraSelectOption } from '../../components/shared';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';

const ACTION_PRESET_OPTIONS: AloraSelectOption[] = [
  { value: 'Sesuai standar — lanjut jahit', label: 'Sesuai standar — lanjut jahit' },
  { value: 'Dikembalikan ke penjahit untuk perbaikan jahitan', label: 'Dikembalikan ke penjahit untuk perbaikan jahitan' },
  { value: 'Peringatan kerapian kampuh / ukuran ke mandor', label: 'Peringatan kerapian kampuh / ukuran ke mandor' },
  { value: '__custom__', label: 'Ketik tindak lanjut khusus...' },
];

export interface QcInProcessFormModalProps {
  open: boolean;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  workers: Worker[];
  sewingAssignments: SewingAssignment[];
  onRecordQcInProcessLog: (params: RecordQcInProcessParams) => ActionResult<QcInProcessLog>;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  onClose: () => void;
  afterServerConfirm?: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
}

export const QcInProcessFormModal: React.FC<QcInProcessFormModalProps> = ({
  open, spks, spkMotifs, models, fabricMotifs, workers, sewingAssignments,
  onRecordQcInProcessLog, onFeedback, onClose, afterServerConfirm,
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(afterServerConfirm);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const titleId = useId();
  const [spkMotifId, setSpkMotifId] = useState<string>(spkMotifs[0]?.id ?? '');
  const [sewingAssignmentId, setSewingAssignmentId] = useState<string>(
    () => sewingAssignments.find((s) => s.spkMotifId === (spkMotifs[0]?.id ?? ''))?.id ?? '',
  );
  const [sampledPcs, setSampledPcs] = useState<number>(5);
  const [passedPcs, setPassedPcs] = useState<number>(5);
  const [defectPcs, setDefectPcs] = useState<number>(0);
  const [actionNote, setActionNote] = useState<string>(ACTION_PRESET_OPTIONS[0].value);
  const [notes, setNotes] = useState<string>('');

  const handleCloseSafe = () => {
    if (isSubmitting) return;
    clearSubmitError();
    onClose();
  };

  useModalDialogA11y({ open, containerRef: dialogRef, onClose: handleCloseSafe, locked: isSubmitting });

  useEffect(() => {
    if (!open) return;
    const defaultMotifId = spkMotifs[0]?.id ?? '';
    const firstAssignment = sewingAssignments.find((s) => s.spkMotifId === defaultMotifId);
    setSpkMotifId(defaultMotifId);
    setSewingAssignmentId(firstAssignment?.id ?? '');
    setSampledPcs(5);
    setPassedPcs(5);
    setDefectPcs(0);
    setActionNote(ACTION_PRESET_OPTIONS[0].value);
    setNotes('');
    clearSubmitError();
  }, [open, spkMotifs, sewingAssignments, clearSubmitError]);

  const spkMotifOptions = useMemo<AloraSelectOption[]>(
    () =>
      spkMotifs.map((sm) => {
        const spk = spks.find((s) => s.id === sm.spkId);
        const mdl = spk ? models.find((m) => m.id === spk.modelId) : undefined;
        const mtf = fabricMotifs.find((f) => f.id === sm.motifId);
        return {
          value: sm.id,
          label: `${spk?.spkCode ?? sm.spkId} — ${mtf?.motifName ?? sm.motifId}`,
          sublabel: `${mdl?.modelName ?? ''}${mtf?.colorVariant ? ` • ${mtf.colorVariant}` : ''}`,
          badge: `${sm.totalCutPcs} Pcs`,
          thumbnailSrc: mtf?.photoUrl ?? mdl?.samplePhotoUrl,
          thumbnailAlt: mtf?.motifName ?? mdl?.modelName,
          thumbnailColorHint: mtf?.colorVariant,
          showThumbnail: true,
        };
      }),
    [spkMotifs, spks, models, fabricMotifs]
  );

  const assignmentOptions = useMemo<AloraSelectOption[]>(() => {
    const base: AloraSelectOption[] = [{ value: '', label: 'Tanpa tautan garapan spesifik' }];
    const spkMotifMap = new Map(spkMotifs.map((sm) => [sm.id, sm]));
    const motifMap = new Map(fabricMotifs.map((m) => [m.id, m]));
    const spkMap = new Map(spks.map((s) => [s.id, s]));
    const modelMap = new Map(models.map((m) => [m.id, m]));
    for (const sa of sewingAssignments.filter((s) => s.spkMotifId === spkMotifId)) {
      const wrk = workers.find((w) => w.id === sa.workerId);
      const sm = spkMotifMap.get(sa.spkMotifId);
      const mtf = sm ? motifMap.get(sm.motifId) : undefined;
      const spk = spkMap.get(sa.spkId);
      const mdl = spk ? modelMap.get(spk.modelId) : undefined;
      const net = Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs);
      base.push({
        value: sa.id,
        label: `${wrk?.fullName ?? sa.workerId}${wrk?.mandorGroup ? ` (${wrk.mandorGroup})` : ''} — Garapan ${net} Pcs`,
        thumbnailSrc: mtf?.photoUrl ?? mdl?.samplePhotoUrl,
        thumbnailAlt: mtf?.motifName ?? mdl?.modelName,
        thumbnailColorHint: mtf?.colorVariant,
        thumbnailInitials: wrk?.workerCode,
        showThumbnail: true,
      });
    }
    return base;
  }, [sewingAssignments, spkMotifId, workers, spkMotifs, fabricMotifs, spks, models]);

  if (!open) return null;

  const selectedPreset = ACTION_PRESET_OPTIONS.some((o) => o.value !== '__custom__' && o.value === actionNote)
    ? actionNote
    : '__custom__';

  const handleSampledChange = (val: number) => {
    const clean = Math.max(1, Math.floor(Number.isFinite(val) ? val : 1));
    const clampedDefect = Math.min(defectPcs, clean);
    setSampledPcs(clean);
    setDefectPcs(clampedDefect);
    setPassedPcs(Math.max(0, clean - clampedDefect));
  };

  const handlePassedChange = (val: number) => {
    const clean = Math.max(0, Math.min(sampledPcs, Math.floor(Number.isFinite(val) ? val : 0)));
    setPassedPcs(clean);
    if (clean + defectPcs > sampledPcs) setDefectPcs(Math.max(0, sampledPcs - clean));
  };

  const handleDefectChange = (val: number) => {
    const clean = Math.max(0, Math.min(sampledPcs, Math.floor(Number.isFinite(val) ? val : 0)));
    setDefectPcs(clean);
    setPassedPcs(Math.max(0, sampledPcs - clean));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    runConfirmedMutation({
      mutate: () =>
        onRecordQcInProcessLog({
          spkMotifId,
          sewingAssignmentId: sewingAssignmentId || undefined,
          sampledPcs,
          passedPcs,
          defectPcs,
          actionNote,
          notes: notes.trim() || undefined,
        }),
      onConfirmed: (res) => {
        onClose();
        onFeedback({ ok: true, text: res.message });
      },
      onRejected: (msg) => {
        onFeedback({ ok: false, text: msg });
      },
    });
  };

  const totalChecked = passedPcs + defectPcs;
  const qtyInvalid = sampledPcs < 1 || totalChecked > sampledPcs || !actionNote.trim() || !spkMotifId;

  return (
    <div className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div ref={dialogRef} tabIndex={-1} className="alora-modal-enter max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl">
        <div className="flex items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-navy px-4 py-3 text-white sm:px-5">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 shrink-0 text-alora-gold" />
            <h3 id={titleId} className="font-display text-base font-semibold leading-snug tracking-[-0.015em] text-white">Catat Sampling QC In-Process</h3>
          </div>
          <button type="button" disabled={isSubmitting} onClick={handleCloseSafe} aria-label="Tutup form sampling QC In-Process" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-55">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 p-4 sm:p-5">
          {submitError ? (
            <div role="alert" className="rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-2.5 text-xs font-medium text-alora-danger-ink">
              {submitError}
            </div>
          ) : null}
          <div>
            <label htmlFor="qcip-spk-motif" className="mb-1 block text-xs font-semibold text-[#14171A]">SPK &amp; Motif Kain</label>
            <AloraSelect
              id="qcip-spk-motif"
              aria-label="SPK dan Motif Kain"
              value={spkMotifId}
              onChange={(e) => {
                setSpkMotifId(e.target.value);
                setSewingAssignmentId(sewingAssignments.find((s) => s.spkMotifId === e.target.value)?.id ?? '');
              }}
              options={spkMotifOptions}
              searchable
              searchPlaceholder="Cari SPK atau motif..."
              showSelectedThumbnail
              className="w-full min-w-0 font-semibold"
            />
          </div>

          <div>
            <label htmlFor="qcip-assignment" className="mb-1 block text-xs font-semibold text-[#14171A]">Garapan / Penjahit (Opsional)</label>
            <AloraSelect id="qcip-assignment" aria-label="Garapan atau Penjahit" value={sewingAssignmentId} onChange={(e) => setSewingAssignmentId(e.target.value)} options={assignmentOptions} searchable searchPlaceholder="Cari garapan atau penjahit..." showSelectedThumbnail className="w-full min-w-0 font-medium" />
          </div>

          <div className="rounded-xl border border-alora-border bg-alora-linen p-3.5 space-y-2.5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label htmlFor="qcip-sampled-pcs" className="mb-1 block text-xs font-semibold text-[#14171A]">Diperiksa (Pcs)</label>
                <NumericInput id="qcip-sampled-pcs" name="sampledPcs" value={sampledPcs} onChange={handleSampledChange} min={1} showStepper ariaLabel="Qty Diperiksa Sampling (Pcs)" inputClassName="rounded-xl text-xs font-bold text-[#14171A]" />
              </div>
              <div>
                <label htmlFor="qcip-passed-pcs" className="mb-1 block text-xs font-semibold text-alora-success-ink">Lolos / OK (Pcs)</label>
                <NumericInput id="qcip-passed-pcs" name="passedPcs" value={passedPcs} onChange={handlePassedChange} min={0} max={sampledPcs} showStepper ariaLabel="Qty Lolos OK (Pcs)" inputClassName="rounded-xl text-xs font-bold text-[#14171A]" />
              </div>
              <div>
                <label htmlFor="qcip-defect-pcs" className="mb-1 block text-xs font-semibold text-alora-danger-ink">Temuan Cacat (Pcs)</label>
                <NumericInput id="qcip-defect-pcs" name="defectPcs" value={defectPcs} onChange={handleDefectChange} min={0} max={sampledPcs} showStepper ariaLabel="Qty Temuan Cacat (Pcs)" inputClassName="rounded-xl text-xs font-bold text-[#14171A]" />
              </div>
            </div>
            <p className="text-xs tabular-nums text-[#334155]">
              Validasi sampel: OK + Temuan ({totalChecked} Pcs) &le; Sampling ({sampledPcs} Pcs). Bersifat observasional.
            </p>
          </div>

          <div className="space-y-2">
            <label htmlFor="qcip-action-preset" className="block text-xs font-semibold text-[#14171A]">Tindak Lanjut Sampling</label>
            <AloraSelect
              id="qcip-action-preset"
              aria-label="Preset Tindak Lanjut Sampling"
              value={selectedPreset}
              onChange={(e) => setActionNote(e.target.value !== '__custom__' ? e.target.value : '')}
              options={ACTION_PRESET_OPTIONS}
              className="w-full min-w-0 font-medium"
            />
            <label htmlFor="qcip-action-note" className="sr-only">Detail Tindak Lanjut Sampling</label>
            <MarqueeTextInput id="qcip-action-note" name="qcipActionNote" type="text" autoComplete="off" required value={actionNote} onChange={(e) => setActionNote(e.target.value)} placeholder="Tulis tindak lanjut hasil pemeriksaan..." className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none" />
          </div>

          <div>
            <label htmlFor="qcip-notes" className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan Tambahan (Opsional)</label>
            <textarea id="qcip-notes" name="qcipNotes" autoComplete="off" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Cek kerah & keliman bawah 5 pcs sampel..." className="w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none" />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" disabled={isSubmitting} onClick={handleCloseSafe} className="min-h-11 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-semibold text-[#334155] disabled:cursor-not-allowed disabled:opacity-55">Batal</button>
            <button type="submit" disabled={qtyInvalid || isSubmitting} className="min-h-11 rounded-xl bg-alora-navy px-5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45">{isSubmitting ? 'Menyimpan...' : 'Simpan Sampling QC'}</button>
          </div>
        </form>
      </div>
    </div>
  );
};
