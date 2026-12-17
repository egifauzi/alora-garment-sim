import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Camera, CheckCircle2, Info, QrCode, X } from 'lucide-react';
import { ConfirmDialog, EntityThumbnail, MarqueeTextInput, ScannerModal, StatusBadge } from '../../components/shared';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { playScanTone, primeScanAudio, useHidScanner } from '../../hooks/useHidScanner';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import type { SubmitGelarBatchInspectionPayload } from '../../store/storeTypes';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type { ActionResult, FabricMotif, FabricRoll, MasterModel, ProductionSpk, SpkMotifItem } from '../../types';
import { formatQty, normalizeQrPayload } from '../../utils/formatters';
import { buildKnownQrCatalogSet, validateGelarRollScan } from '../../utils/scanSoundClassifier';
import { padRollNum } from '../gudang-kain/fabricUiHelpers';
import {
  GelarBatchRollCard, OFFICIAL_RETURN_RULES, buildGelarInspectionItems,
  countGelarDispositions, createGelarDraftEntry, validateGelarEntries, type GelarDraftEntry,
} from './GelarBatchRollCard';
import {
  buildGelarRedirectOptionsByMotif, buildGelarSelectableScannerItems, computeGelarRedirectOverTargetMap,
} from './produksiListHelpers';

export interface GelarBatchScanModalProps {
  open: boolean;
  canWrite: boolean;
  activeSpk?: ProductionSpk;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  fabricRolls: FabricRoll[];
  onSubmitGelarBatchInspection: (
    payload: SubmitGelarBatchInspectionPayload
  ) => ActionResult<{ processedCount: number; paused: boolean }>;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  onClose: () => void;
  afterServerConfirm?: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
}

export const GelarBatchScanModal: React.FC<GelarBatchScanModalProps> = ({
  open, canWrite, activeSpk, spks, spkMotifs, models, fabricMotifs, fabricRolls,
  onSubmitGelarBatchInspection, onFeedback, onClose, afterServerConfirm,
}) => {
  const store = useOptionalAloraStore();
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } = useConfirmedMutation(afterServerConfirm);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [entries, setEntries] = useState<GelarDraftEntry[]>([]);
  const [qrInput, setQrInput] = useState('');
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleCloseSafe = () => {
    if (isSubmitting) return;
    clearSubmitError(); setConfirmOpen(false); onClose();
  };
  useModalDialogA11y({ open: Boolean(open && activeSpk), containerRef: dialogRef, onClose: handleCloseSafe, locked: isSubmitting });

  const motifMap = useMemo(() => new Map(fabricMotifs.map((m) => [m.id, m])), [fabricMotifs]);
  const eligibleRolls = useMemo(() => {
    if (!activeSpk) return [];
    return fabricRolls.filter((r) => r.yardReturned === 0 && (
      (r.spkId === activeSpk.id && r.status === 'issued_to_cutting') ||
      (r.status === 'ditahan_meja_gelar' && r.previousSpkIdBeforeReturn === activeSpk.id)
    ));
  }, [activeSpk, fabricRolls]);

  const rollMap = useMemo(() => new Map(eligibleRolls.map((r) => [r.id, r])), [eligibleRolls]);
  const selectedIds = useMemo(() => new Set(entries.map((e) => e.rollId)), [entries]);
  const unassignedRolls = useMemo(() => eligibleRolls.filter((r) => !selectedIds.has(r.id)), [eligibleRolls, selectedIds]);

  useEffect(() => {
    if (!open) return;
    setEntries([]); setQrInput(''); setCameraModalOpen(false);
    setLocalError(null); setConfirmOpen(false); clearSubmitError();
  }, [open, activeSpk?.id, clearSubmitError]);

  const addRollById = (roll: FabricRoll, defaultDisp: GelarDraftEntry['disposition'] = 'defective_return_supplier') => {
    setLocalError(null);
    setEntries((prev) => (prev.some((e) => e.rollId === roll.id) ? prev : [...prev, createGelarDraftEntry(roll, defaultDisp)]));
  };

  const knownCatalogQrs = useMemo(
    () => buildKnownQrCatalogSet({ fabricRolls, fgBatches: store?.fgBatches, fgUnits: store?.fgUnits, inventoryItems: store?.inventoryItems }),
    [fabricRolls, store?.fgBatches, store?.fgUnits, store?.inventoryItems],
  );

  const ingestQrCode = (raw: string) => {
    const clean = normalizeQrPayload(raw);
    if (!clean) return;
    const check = validateGelarRollScan({
      rawCode: clean, activeSpkCode: activeSpk?.spkCode, eligibleRolls,
      allFabricRolls: fabricRolls, selectedIds, motifMap, spks, knownCatalogQrs,
    });
    if (!check.valid || !check.roll) {
      playScanTone(check.failureKind ?? 'invalid_qr');
      setLocalError(check.errorMessage ?? `QR ${clean} tidak valid.`);
      return;
    }
    playScanTone('scan_out_gelar');
    const hasDefect = entries.some((e) => e.disposition === 'defective_return_supplier');
    addRollById(check.roll, hasDefect ? 'return_to_rack' : 'defective_return_supplier');
  };

  useHidScanner({ enabled: open && !cameraModalOpen && !confirmOpen && !isSubmitting, onScanCode: ingestQrCode });

  const redirectOptionsByMotif = useMemo(
    () => activeSpk ? buildGelarRedirectOptionsByMotif({ activeSpkId: activeSpk.id, eligibleRolls, spks, spkMotifs, models, fabricMotifs }) : new Map(),
    [activeSpk, eligibleRolls, spks, spkMotifs, models, fabricMotifs]
  );
  const overTargetByRollId = useMemo(
    () => computeGelarRedirectOverTargetMap({ entries, rollMap, spkMotifs, fabricRolls, fabricMotifs }),
    [entries, rollMap, spkMotifs, fabricRolls, fabricMotifs]
  );
  const selectableScannerItems = useMemo(() => buildGelarSelectableScannerItems(eligibleRolls, motifMap), [eligibleRolls, motifMap]);
  const stagedScannerQrs = useMemo(() => entries.map((e) => rollMap.get(e.rollId)?.qrCode ?? '').filter(Boolean), [entries, rollMap]);

  if (!open || !activeSpk) return null;

  const counts = countGelarDispositions(entries);
  const showAutoPrompt = counts.defective > 0 && unassignedRolls.length > 0;

  const handleMarkRemainingToRack = () => {
    primeScanAudio();
    if (unassignedRolls.length > 0) playScanTone('scan_out_gelar');
    setLocalError(null);
    setEntries((prev) => {
      const existing = new Set(prev.map((e) => e.rollId));
      const additions = unassignedRolls.filter((r) => !existing.has(r.id)).map((r) => createGelarDraftEntry(r, 'return_to_rack'));
      return [...prev, ...additions];
    });
  };

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || isSubmitting) return;
    const err = validateGelarEntries(entries, rollMap, overTargetByRollId);
    if (err) { setLocalError(err); return; }
    setLocalError(null);
    clearSubmitError();
    setConfirmOpen(true);
  };

  const handleConfirmBatch = () => {
    const items = buildGelarInspectionItems(entries);
    runConfirmedMutation({
      mutate: () => onSubmitGelarBatchInspection({ spkId: activeSpk.id, items }),
      onConfirmed: (res) => {
        setConfirmOpen(false); setLocalError(null); onClose();
        onFeedback({ ok: true, text: res.message });
      },
      onRejected: (msg) => { setLocalError(msg); onFeedback({ ok: false, text: msg }); },
    });
  };

  return (
    <>
      <div className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Scan Hasil Gelar (2 Tahap)">
        <div ref={dialogRef} tabIndex={-1} className="alora-modal-enter flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl">
          <div className="flex items-center justify-between gap-2 border-b border-alora-gold/30 bg-alora-navy px-4 py-3.5 text-white sm:px-5">
            <div className="flex items-center gap-2.5">
              <QrCode className="h-4 w-4 shrink-0 text-alora-gold-light" />
              <div>
                <h3 className="font-display text-sm font-semibold">Scan Hasil Gelar (2 Tahap) — {activeSpk.spkCode}</h3>
                <p className="text-xs text-[#E6DEC8]">
                  Tahap 1 di Meja Gelar: tandai roll cacat, kembalikan roll utuh ke rak, alihkan ke SPK lain, atau tahan sementara
                </p>
              </div>
            </div>
            <button type="button" disabled={isSubmitting} onClick={handleCloseSafe} aria-label="Tutup modal scan hasil gelar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#E6DEC8] hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-55">
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleRequestSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              <div className="flex flex-col gap-2 sm:flex-row">
                <label htmlFor="gelar-batch-qr-input" className="sr-only">Pindai atau ketik kode QR roll meja gelar</label>
                <MarqueeTextInput
                  id="gelar-batch-qr-input" name="gelarQrInput" type="text" autoComplete="off"
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && qrInput.trim()) {
                      e.preventDefault();
                      ingestQrCode(qrInput);
                      setQrInput('');
                    }
                  }}
                  aria-label="Pindai atau ketik kode QR roll meja gelar"
                  placeholder="Scan barcode gun atau ketik kode QR roll..."
                  wrapperClassName="flex-1"
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs uppercase tabular-nums text-[#14171A] focus:border-alora-navy focus:outline-none"
                />
                <div className="flex gap-2">
                  <button type="button" onClick={() => { if (!qrInput.trim()) return; ingestQrCode(qrInput); setQrInput(''); }} className="min-h-11 flex-1 rounded-xl border border-alora-navy bg-white px-4 py-2 text-xs font-semibold text-alora-navy hover:bg-alora-linen sm:flex-none">
                    Tambah QR
                  </button>
                  <button type="button" onClick={() => { primeScanAudio(); setCameraModalOpen(true); }} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-alora-linen px-3.5 py-2 text-xs font-semibold text-[#14171A] hover:bg-alora-stone sm:flex-none">
                    <Camera className="h-4 w-4" />
                    <span>Kamera / Pilih QR</span>
                  </button>
                </div>
              </div>

              {localError ? (
                <div role="alert" className="rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-2.5 text-xs font-medium text-alora-danger-ink">
                  {localError}
                </div>
              ) : null}

              {showAutoPrompt ? (
                <div className="flex flex-col gap-3 rounded-xl border border-alora-warning-border bg-alora-warning-soft p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5 text-xs text-alora-warning-ink">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-alora-warning" />
                    <div>
                      <div className="font-semibold">Ada roll cacat di SPK ini — kembalikan roll utuh lainnya ke rak gudang?</div>
                      <p className="mt-0.5 text-alora-warning-ink/90">Tersisa {unassignedRolls.length} roll utuh yang belum dipilih di {activeSpk.spkCode}.</p>
                    </div>
                  </div>
                  <button type="button" onClick={handleMarkRemainingToRack} className="min-h-10 shrink-0 rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light">
                    Ya, Tandai Roll Lain Dikembalikan ke Rak
                  </button>
                </div>
              ) : null}

              <div className="rounded-xl border border-alora-border bg-alora-linen/70 p-3">
                <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#14171A]">
                    Pilih Cepat Roll Utuh di {activeSpk.spkCode} ({unassignedRolls.length} tersisa)
                  </span>
                  <StatusBadge label={`${entries.length} dipilih`} tone="navy" size="sm" />
                </div>
                {unassignedRolls.length === 0 ? (
                  <p className="text-xs text-alora-muted">
                    {eligibleRolls.length === 0
                      ? 'Tidak ada roll utuh di meja gelar yang dapat diproses untuk SPK ini.'
                      : 'Semua roll utuh di SPK ini sudah masuk daftar di bawah.'}
                  </p>
                ) : (
                  <div className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                    {unassignedRolls.map((roll) => {
                      const motif = motifMap.get(roll.motifId);
                      return (
                        <button
                          key={roll.id}
                          type="button"
                          onClick={() => {
                            primeScanAudio();
                            if (!selectedIds.has(roll.id)) playScanTone('scan_out_gelar');
                            addRollById(roll, counts.defective > 0 ? 'return_to_rack' : 'defective_return_supplier');
                          }}
                          className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-alora-border bg-white px-2.5 py-2 text-left text-xs hover:border-alora-navy"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <EntityThumbnail src={motif?.photoUrl} alt={motif?.motifName ?? roll.motifId} fallbackCode={motif?.motifCode} size="sm" />
                            <div className="min-w-0">
                              <div className="truncate font-bold tabular-nums text-[#14171A]">{roll.qrCode} ({padRollNum(roll.rollNumber)})</div>
                              <div className="truncate text-xs text-[#334155]">{motif?.motifName ?? roll.motifId}</div>
                            </div>
                          </div>
                          <span className="shrink-0 font-semibold tabular-nums text-alora-navy">{formatQty(roll.yardInitial, 'yd')}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {entries.length > 0 ? (
                <div className="space-y-2.5">
                  {entries.map((entry) => {
                    const roll = rollMap.get(entry.rollId);
                    if (!roll) return null;
                    return (
                      <GelarBatchRollCard
                        key={entry.rollId}
                        roll={roll}
                        motif={motifMap.get(roll.motifId)}
                        entry={entry}
                        redirectOptions={redirectOptionsByMotif.get(roll.motifId) ?? []}
                        redirectOverTargetSummary={overTargetByRollId.get(roll.id)}
                        onChange={(next) => setEntries((prev) => prev.map((it) => (it.rollId === entry.rollId ? next : it)))}
                        onRemove={() => setEntries((prev) => prev.filter((it) => it.rollId !== entry.rollId))}
                      />
                    );
                  })}
                </div>
              ) : null}

              <div className="rounded-xl border border-alora-border bg-alora-linen p-3.5 text-xs text-[#334155]">
                <div className="flex items-center gap-1.5 font-semibold text-alora-navy">
                  <Info className="h-3.5 w-3.5 shrink-0" />
                  <span>Aturan Resmi Pengembalian Roll ke Rak (4 Syarat)</span>
                </div>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4">
                  {OFFICIAL_RETURN_RULES.map((rule) => <li key={rule}>{rule}</li>)}
                </ol>
              </div>
            </div>

            <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 border-t border-alora-border bg-alora-linen px-4 py-3 sm:flex sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <button type="button" disabled={isSubmitting} onClick={handleCloseSafe} className="min-h-11 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-semibold text-[#14171A] hover:bg-alora-stone disabled:cursor-not-allowed disabled:opacity-55">
                Batal
              </button>
              <button
                type="submit"
                disabled={!canWrite || entries.length === 0 || isSubmitting}
                className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-3 py-2 text-xs font-semibold tabular-nums sm:px-5 text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-alora-gold-light" />
                <span>Simpan Hasil Gelar ({entries.length} Roll)</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <ScannerModal
        open={cameraModalOpen}
        title={`Pindai Roll Meja Gelar — ${activeSpk.spkCode}`}
        subtitle="Pindai atau pilih roll utuh dari meja gelar untuk dimasukkan ke daftar hasil gelar"
        mode="staged_batch"
        successTone="scan_out_gelar"
        selectableItems={selectableScannerItems}
        initialStagedCodes={stagedScannerQrs}
        selectableEmptyText="Tidak ada roll utuh tersisa pada SPK ini."
        validateCode={(qr) =>
          validateGelarRollScan({
            rawCode: qr, activeSpkCode: activeSpk.spkCode, eligibleRolls,
            allFabricRolls: fabricRolls, motifMap, spks, knownCatalogQrs,
          })
        }
        onCommitBatch={(codes) => {
          const nextQrSet = new Set(codes.map(normalizeQrPayload).filter(Boolean));
          setLocalError(null);
          setEntries((prev) => {
            const kept = prev.filter((e) => {
              const r = rollMap.get(e.rollId);
              return r ? nextQrSet.has(normalizeQrPayload(r.qrCode)) : false;
            });
            const keptIds = new Set(kept.map((e) => e.rollId));
            let hasDefect = kept.some((e) => e.disposition === 'defective_return_supplier');
            const additions: GelarDraftEntry[] = [];
            for (const qr of nextQrSet) {
              const found = eligibleRolls.find((r) => normalizeQrPayload(r.qrCode) === qr);
              if (!found || keptIds.has(found.id)) continue;
              keptIds.add(found.id);
              const disp: GelarDraftEntry['disposition'] = hasDefect ? 'return_to_rack' : 'defective_return_supplier';
              if (disp === 'defective_return_supplier') hasDefect = true;
              additions.push(createGelarDraftEntry(found, disp));
            }
            return [...kept, ...additions];
          });
          setCameraModalOpen(false);
        }}
        onClose={() => setCameraModalOpen(false)}
      />

      <ConfirmDialog
        open={confirmOpen}
        variant={counts.defective > 0 ? 'danger' : 'navy'}
        title="Konfirmasi Simpan Hasil Gelar?"
        description={
          counts.defective > 0
            ? `${activeSpk.spkCode} akan ditandai Ditunda (Kain Cacat) dan roll cacat dipindahkan ke Rak Retur.`
            : `Perubahan status ${entries.length} roll pada ${activeSpk.spkCode} akan dicatat ke riwayat roll.`
        }
        confirmLabel="Simpan Hasil Gelar"
        details={[
          { label: 'SPK', value: activeSpk.spkCode },
          { label: 'Cacat — siapkan retur ke supplier', value: `${counts.defective} Roll` },
          { label: 'Dikembalikan ke Rak (Tahap 1)', value: `${counts.returnToRack} Roll` },
          { label: 'Alihkan ke SPK Lain', value: `${counts.redirect} Roll` },
          { label: 'Tahan Sementara di Ruang Produksi', value: `${counts.hold} Roll` },
        ]}
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        onConfirm={handleConfirmBatch}
        onCancel={() => { if (isSubmitting) return; clearSubmitError(); setConfirmOpen(false); }}
      />
    </>
  );
};
