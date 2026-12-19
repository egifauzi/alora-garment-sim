import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ClipboardCheck, X } from 'lucide-react';
import type {
  ActionResult, FabricMotif, MasterModel, ProductionSpk, QcInProcessLog,
  RecordQcInProcessParams, SewingAssignment, SpkMotifItem, Worker,
} from '../../types';
import {
  AloraSelect, AtelierChoiceCard, MarqueeTextInput, NumericInput, type AloraSelectOption,
} from '../../components/shared';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';

type SamplingMode = 'all_ok' | 'has_defect';
const DEFAULT_ALL_OK_ACTION = 'Sesuai standar, lanjut jahit';
const QUICK_SAMPLE_SIZES = [3, 5, 10] as const;
const QUICK_DEFECT_TAGS = ['Jahitan miring', 'Kampuh kurang rapi', 'Ukuran meleset', 'Kotor atau noda'] as const;

const ACTION_PRESET_OPTIONS: AloraSelectOption[] = [
  { value: 'Dikembalikan ke penjahit untuk perbaikan jahitan', label: 'Dikembalikan ke penjahit untuk perbaikan jahitan' },
  { value: 'Peringatan kerapian kampuh / ukuran ke mandor', label: 'Peringatan kerapian kampuh / ukuran ke mandor' },
  { value: '__custom__', label: 'Ketik tindak lanjut khusus...' },
];

export interface QcInProcessFormModalProps {
  open: boolean;
  initialAssignment?: SewingAssignment | null;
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
  open, initialAssignment, spks, spkMotifs, models, fabricMotifs, workers, sewingAssignments,
  onRecordQcInProcessLog, onFeedback, onClose, afterServerConfirm,
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } = useConfirmedMutation(afterServerConfirm);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const titleId = useId();
  const [spkMotifId, setSpkMotifId] = useState<string>(() => initialAssignment?.spkMotifId ?? spkMotifs[0]?.id ?? '');
  const [sewingAssignmentId, setSewingAssignmentId] = useState<string>(() =>
    initialAssignment?.id ?? sewingAssignments.find((s) => s.spkMotifId === (spkMotifs[0]?.id ?? ''))?.id ?? '',
  );
  const [samplingMode, setSamplingMode] = useState<SamplingMode>('all_ok');
  const [sampledPcs, setSampledPcs] = useState<number>(5);
  const [passedPcs, setPassedPcs] = useState<number>(5);
  const [defectPcs, setDefectPcs] = useState<number>(0);
  const [actionNote, setActionNote] = useState<string>(DEFAULT_ALL_OK_ACTION);
  const [notes, setNotes] = useState<string>('');

  const handleCloseSafe = () => {
    if (isSubmitting) return;
    clearSubmitError();
    onClose();
  };

  useModalDialogA11y({ open, containerRef: dialogRef, onClose: handleCloseSafe, locked: isSubmitting });

  useEffect(() => {
    if (!open) return;
    const nextMotifId = initialAssignment?.spkMotifId ?? spkMotifs[0]?.id ?? '';
    const nextAssignmentId =
      initialAssignment?.id ?? sewingAssignments.find((s) => s.spkMotifId === nextMotifId)?.id ?? '';
    setSpkMotifId(nextMotifId);
    setSewingAssignmentId(nextAssignmentId);
    setSamplingMode('all_ok');
    setSampledPcs(5);
    setPassedPcs(5);
    setDefectPcs(0);
    setActionNote(DEFAULT_ALL_OK_ACTION);
    setNotes('');
    clearSubmitError();
  }, [open, initialAssignment, spkMotifs, sewingAssignments, clearSubmitError]);

  const spkMap = useMemo(() => new Map(spks.map((s) => [s.id, s])), [spks]);
  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const spkMotifMap = useMemo(() => new Map(spkMotifs.map((sm) => [sm.id, sm])), [spkMotifs]);
  const motifMap = useMemo(() => new Map(fabricMotifs.map((m) => [m.id, m])), [fabricMotifs]);
  const workerMap = useMemo(() => new Map(workers.map((w) => [w.id, w])), [workers]);

  const spkMotifOptions = useMemo<AloraSelectOption[]>(
    () =>
      spkMotifs.map((sm) => {
        const spk = spkMap.get(sm.spkId);
        const mdl = spk ? modelMap.get(spk.modelId) : undefined;
        const mtf = motifMap.get(sm.motifId);
        return {
          value: sm.id,
          label: `${spk?.spkCode ?? sm.spkId} - ${mtf?.motifName ?? sm.motifId}`,
          sublabel: `${mdl?.modelName ?? ''}${mtf?.colorVariant ? ` • ${mtf.colorVariant}` : ''}`,
          badge: `${sm.totalCutPcs} Pcs`,
          thumbnailSrc: mtf?.photoUrl ?? mdl?.samplePhotoUrl,
          thumbnailAlt: mtf?.motifName ?? mdl?.modelName,
          thumbnailColorHint: mtf?.colorVariant,
          showThumbnail: true,
        };
      }),
    [spkMotifs, spkMap, modelMap, motifMap],
  );

  const assignmentOptions = useMemo<AloraSelectOption[]>(() => {
    const base: AloraSelectOption[] = [{ value: '', label: 'Tanpa tautan garapan spesifik' }];
    for (const sa of sewingAssignments.filter((s) => s.spkMotifId === spkMotifId)) {
      const wrk = workerMap.get(sa.workerId);
      const sm = spkMotifMap.get(sa.spkMotifId);
      const mtf = sm ? motifMap.get(sm.motifId) : undefined;
      const spk = spkMap.get(sa.spkId);
      const mdl = spk ? modelMap.get(spk.modelId) : undefined;
      const net = Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs);
      base.push({
        value: sa.id,
        label: `${wrk?.fullName ?? sa.workerId}${wrk?.mandorGroup ? ` (${wrk.mandorGroup})` : ''} - Garapan ${net} Pcs`,
        thumbnailSrc: mtf?.photoUrl ?? mdl?.samplePhotoUrl,
        thumbnailAlt: mtf?.motifName ?? mdl?.modelName,
        thumbnailColorHint: mtf?.colorVariant,
        thumbnailInitials: wrk?.workerCode,
        showThumbnail: true,
      });
    }
    return base;
  }, [sewingAssignments, spkMotifId, workerMap, spkMotifMap, motifMap, spkMap, modelMap]);

  if (!open) return null;

  const initSpk = initialAssignment ? spkMap.get(initialAssignment.spkId) : undefined;
  const initSm = initialAssignment ? spkMotifMap.get(initialAssignment.spkMotifId) : undefined;
  const initMotif = initSm ? motifMap.get(initSm.motifId) : undefined;
  const initWorker = initialAssignment ? workerMap.get(initialAssignment.workerId) : undefined;
  const selectedPreset = ACTION_PRESET_OPTIONS.some((o) => o.value !== '__custom__' && o.value === actionNote)
    ? actionNote
    : '__custom__';

  const handleModeChange = (nextMode: SamplingMode) => {
    setSamplingMode(nextMode);
    if (nextMode === 'all_ok') {
      setPassedPcs(sampledPcs);
      setDefectPcs(0);
      setActionNote(DEFAULT_ALL_OK_ACTION);
      return;
    }
    const nextDefect = defectPcs > 0 ? Math.min(defectPcs, sampledPcs) : Math.min(1, sampledPcs);
    setDefectPcs(nextDefect);
    setPassedPcs(Math.max(0, sampledPcs - nextDefect));
    if (!actionNote.trim() || actionNote === DEFAULT_ALL_OK_ACTION) setActionNote(ACTION_PRESET_OPTIONS[0].value);
  };

  const handleSampledChange = (val: number) => {
    const clean = Math.max(1, Math.floor(Number.isFinite(val) ? val : 1));
    setSampledPcs(clean);
    if (samplingMode === 'all_ok') {
      setDefectPcs(0);
      setPassedPcs(clean);
      setActionNote(DEFAULT_ALL_OK_ACTION);
      return;
    }
    const clampedDefect = Math.min(defectPcs, clean);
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

  const handleAppendDefectTag = (tag: string) => {
    setNotes((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return tag;
      return trimmed.toLowerCase().includes(tag.toLowerCase()) ? prev : `${trimmed}, ${tag}`;
    });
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
          passedPcs: samplingMode === 'all_ok' ? sampledPcs : passedPcs,
          defectPcs: samplingMode === 'all_ok' ? 0 : defectPcs,
          actionNote: samplingMode === 'all_ok' ? DEFAULT_ALL_OK_ACTION : actionNote,
          notes: notes.trim() || undefined,
        }),
      onConfirmed: (res) => { onClose(); onFeedback({ ok: true, text: res.message }); },
      onRejected: (msg) => onFeedback({ ok: false, text: msg }),
    });
  };

  const totalChecked = samplingMode === 'all_ok' ? sampledPcs : passedPcs + defectPcs;
  const qtyInvalid = sampledPcs < 1 || totalChecked > sampledPcs || !actionNote.trim() || !spkMotifId;

  return (
    <div className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div ref={dialogRef} tabIndex={-1} className="alora-modal-enter flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white p-0 shadow-xl focus:outline-none sm:rounded-2xl">
        <div className="flex shrink-0 items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-navy px-4 py-3 text-white sm:px-5">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 shrink-0 text-alora-gold" />
            <h3 id={titleId} className="font-display text-base font-semibold leading-snug tracking-[-0.015em] text-white">Catat Sampling QC In-Process</h3>
          </div>
          <button type="button" disabled={isSubmitting} onClick={handleCloseSafe} aria-label="Tutup form sampling QC In-Process" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-55">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 py-3.5 sm:px-5">
          {submitError ? (
            <div role="alert" className="rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-2.5 text-xs font-medium text-alora-danger-ink">
              {submitError}
            </div>
          ) : null}

          {initialAssignment ? (
            <div className="rounded-xl border border-alora-border bg-alora-linen px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="shrink-0 whitespace-nowrap rounded-md border border-alora-border bg-white px-1.5 py-0.5 font-mono text-[0.6875rem] font-bold text-alora-navy">
                  {initSpk?.spkCode ?? initialAssignment.spkId}
                </span>
                <span className="font-semibold text-[#14171A]">{initWorker?.fullName ?? initialAssignment.workerId}</span>
              </div>
              <div className="mt-1 text-[#334155]">
                {initMotif ? `${initMotif.motifName} (${initMotif.colorVariant})` : initialAssignment.spkMotifId}
              </div>
            </div>
          ) : null}

          <div>
            <label htmlFor="qcip-spk-motif" className="mb-1 block text-xs font-semibold text-[#14171A]">SPK &amp; Motif Kain</label>
            <AloraSelect
              id="qcip-spk-motif" aria-label="SPK dan Motif Kain" value={spkMotifId}
              onChange={(e) => {
                setSpkMotifId(e.target.value);
                setSewingAssignmentId(sewingAssignments.find((s) => s.spkMotifId === e.target.value)?.id ?? '');
              }}
              options={spkMotifOptions} searchable searchPlaceholder="Cari SPK atau motif..."
              showSelectedThumbnail className="w-full min-w-0 font-semibold"
            />
          </div>

          <div>
            <label htmlFor="qcip-assignment" className="mb-1 block text-xs font-semibold text-[#14171A]">Garapan / Penjahit (Opsional)</label>
            <AloraSelect id="qcip-assignment" aria-label="Garapan atau Penjahit" value={sewingAssignmentId} onChange={(e) => setSewingAssignmentId(e.target.value)} options={assignmentOptions} searchable searchPlaceholder="Cari garapan atau penjahit..." showSelectedThumbnail className="w-full min-w-0 font-medium" />
          </div>

          <div className="space-y-1.5">
            <div id="qcip-mode-label" className="text-xs font-semibold text-[#14171A]">Hasil Uji Petik</div>
            <div role="radiogroup" aria-labelledby="qcip-mode-label" className="alora-choice-group grid grid-cols-1 gap-2 sm:grid-cols-2">
              <AtelierChoiceCard mode="radio" selected={samplingMode === 'all_ok'} onSelect={() => handleModeChange('all_ok')} label="Semua OK (Lanjut Jahit)" subtitle="Tidak ada temuan, simpan cepat" />
              <AtelierChoiceCard mode="radio" tone="danger" selected={samplingMode === 'has_defect'} onSelect={() => handleModeChange('has_defect')} label="Ada Temuan Cacat" subtitle="Catat jumlah cacat & tindak lanjut" />
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-alora-border bg-alora-linen p-3.5">
            {samplingMode === 'all_ok' ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="qcip-sampled-pcs" className="text-xs font-semibold text-[#14171A]">Diperiksa (Pcs)</label>
                  <div className="grid w-full grid-cols-3 gap-1.5 sm:flex sm:w-auto sm:items-center">
                    {QUICK_SAMPLE_SIZES.map((qty) => (
                      <button
                        key={qty} type="button" onClick={() => handleSampledChange(qty)}
                        className={`inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-lg border px-2 py-1 text-xs font-semibold tabular-nums transition-colors sm:min-h-9 sm:px-2.5 ${
                          sampledPcs === qty ? 'border-alora-navy bg-alora-navy text-white' : 'border-alora-border-strong bg-white text-[#14171A] hover:bg-alora-stone'
                        }`}
                      >
                        {qty} Pcs
                      </button>
                    ))}
                  </div>
                </div>
                <NumericInput id="qcip-sampled-pcs" name="sampledPcs" value={sampledPcs} onChange={handleSampledChange} min={1} showStepper ariaLabel="Qty Diperiksa Sampling (Pcs)" inputClassName="rounded-xl text-xs font-bold text-[#14171A]" />
                <p className="text-xs tabular-nums text-[#334155]">
                  Lolos: <strong>{sampledPcs} Pcs</strong>, Temuan: <strong>0 Pcs</strong>. Tindak Lanjut Sampling otomatis: {DEFAULT_ALL_OK_ACTION}.
                </p>
              </div>
            ) : (
              <>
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
                <div className="alora-odd-last-full grid grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                  {QUICK_DEFECT_TAGS.map((tag) => (
                    <button key={tag} type="button" onClick={() => handleAppendDefectTag(tag)} className="inline-flex min-h-11 min-w-0 items-center justify-center rounded-lg border border-alora-border-strong bg-white px-2 py-1 text-center text-[0.6875rem] font-medium leading-tight text-[#14171A] hover:bg-alora-stone sm:min-h-9 sm:whitespace-nowrap sm:px-2.5 sm:text-xs">
                      + {tag}
                    </button>
                  ))}
                </div>
                <p className="text-xs tabular-nums text-[#334155]">
                  Validasi sampel: OK + Temuan ({totalChecked} Pcs) &le; Sampling ({sampledPcs} Pcs). Bersifat pencegahan.
                </p>
              </>
            )}
          </div>

          {samplingMode === 'has_defect' ? (
            <div className="space-y-2">
              <label htmlFor="qcip-action-preset" className="block text-xs font-semibold text-[#14171A]">Tindak Lanjut Sampling</label>
              <AloraSelect id="qcip-action-preset" aria-label="Preset Tindak Lanjut Sampling" value={selectedPreset} onChange={(e) => setActionNote(e.target.value !== '__custom__' ? e.target.value : '')} options={ACTION_PRESET_OPTIONS} className="w-full min-w-0 font-medium" />
              <label htmlFor="qcip-action-note" className="sr-only">Detail Tindak Lanjut Sampling</label>
              <MarqueeTextInput id="qcip-action-note" name="qcipActionNote" type="text" autoComplete="off" required value={actionNote} onChange={(e) => setActionNote(e.target.value)} placeholder="Tulis tindak lanjut hasil pemeriksaan..." className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none" />
            </div>
          ) : null}

          <div>
            <label htmlFor="qcip-notes" className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan Tambahan (Opsional)</label>
            <textarea id="qcip-notes" name="qcipNotes" autoComplete="off" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Cek kerah & keliman bawah 5 pcs sampel..." className="w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none" />
          </div>

          </div>

          <div className="alora-modal-sticky-footer grid shrink-0 grid-cols-2 gap-1.5 border-t border-alora-border bg-alora-linen px-4 py-3 sm:flex sm:w-auto sm:justify-end sm:gap-2 sm:px-5">
            <button type="button" disabled={isSubmitting} onClick={handleCloseSafe} className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-semibold text-[#334155] disabled:cursor-not-allowed disabled:opacity-55 sm:px-4 sm:text-xs">Batal</button>
            <button type="submit" disabled={qtyInvalid || isSubmitting} className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45 sm:px-5 sm:text-xs">{isSubmitting ? 'Menyimpan...' : 'Simpan Sampling QC'}</button>
          </div>
        </form>
      </div>
    </div>
  );
};
