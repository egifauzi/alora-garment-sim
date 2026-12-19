import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Archive, Layers, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { ConfirmDialog, StatusBadge } from '../../components/shared';
import { useConfirmedMutation, type AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type { ActionResult, FabricMotif, FabricType } from '../../types';
import { NewFabricTypeForm } from './FabricGrnRollEditor';

export interface ManageFabricTypesModalProps {
  open: boolean;
  fabricTypes: FabricType[];
  fabricMotifs: FabricMotif[];
  onDeleteFabricType: (fabricTypeId: string) => ActionResult;
  onSetFabricTypeActive: (fabricTypeId: string, isActive: boolean) => ActionResult;
  onAddFabricType: (code: string, name: string, description?: string) => ActionResult<FabricType>;
  onNotify: (ok: boolean, text: string) => void;
  onClose: () => void;
  afterServerConfirm?: AfterServerConfirmFn;
}

export const ManageFabricTypesModal: React.FC<ManageFabricTypesModalProps> = ({
  open, fabricTypes, fabricMotifs, onDeleteFabricType, onSetFabricTypeActive,
  onAddFabricType, onNotify, onClose, afterServerConfirm,
}) => {
  const optionalStore = useOptionalAloraStore();
  const resolvedAfterConfirm = afterServerConfirm ?? optionalStore?.afterServerConfirm;
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const addMut = useConfirmedMutation(resolvedAfterConfirm);
  const toggleMut = useConfirmedMutation(resolvedAfterConfirm);
  const deleteMut = useConfirmedMutation(resolvedAfterConfirm);
  const isBusy = addMut.isSubmitting || toggleMut.isSubmitting || deleteMut.isSubmitting;
  const [blockedAlert, setBlockedAlert] = useState<{ type: FabricType; message: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FabricType | null>(null);
  const [showQuickAdd, setShowQuickAdd] = useState(false);

  const handleCloseSafe = () => {
    if (isBusy) return;
    onClose();
  };

  useEffect(() => {
    if (open) return;
    setBlockedAlert(null);
    setDeleteTarget(null);
    setShowQuickAdd(false);
    addMut.clearSubmitError();
    toggleMut.clearSubmitError();
    deleteMut.clearSubmitError();
  }, [open, addMut.clearSubmitError, toggleMut.clearSubmitError, deleteMut.clearSubmitError]);

  useModalDialogA11y({
    open,
    containerRef: dialogRef,
    onClose: handleCloseSafe,
    locked: isBusy,
  });

  const motifCountByType = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of fabricMotifs) counts.set(m.fabricTypeId, (counts.get(m.fabricTypeId) ?? 0) + 1);
    return counts;
  }, [fabricMotifs]);

  const activeTypes = useMemo(() => fabricTypes.filter((ft) => ft.isActive !== false), [fabricTypes]);
  const archivedTypes = useMemo(() => fabricTypes.filter((ft) => ft.isActive === false), [fabricTypes]);

  if (!open) return null;

  const toggleActive = (ft: FabricType, isActive: boolean) => {
    if (isBusy) return;
    toggleMut.runConfirmedMutation({
      mutate: () => onSetFabricTypeActive(ft.id, isActive),
      onConfirmed: (res) => {
        onNotify(true, res.message);
        if (blockedAlert?.type.id === ft.id) setBlockedAlert(null);
      },
      onRejected: (msg) => onNotify(false, msg),
    });
  };

  const handleRequestDelete = (ft: FabricType, usedCount: number) => {
    if (isBusy) return;
    if (usedCount > 0) {
      setBlockedAlert({
        type: ft,
        message: `Jenis bahan ${ft.code} (${ft.name}) masih digunakan oleh ${usedCount} motif kain dan tidak dapat dihapus. Gunakan fitur Arsipkan.`,
      });
      return;
    }
    setBlockedAlert(null);
    deleteMut.clearSubmitError();
    setDeleteTarget(ft);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget || isBusy) return;
    const target = deleteTarget;
    deleteMut.runConfirmedMutation({
      mutate: () => onDeleteFabricType(target.id),
      onConfirmed: (res) => {
        setDeleteTarget(null);
        onNotify(true, res.message);
      },
      onRejected: (msg) => onNotify(false, msg),
    });
  };

  return (
    <div className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div ref={dialogRef} tabIndex={-1} className="alora-modal-enter flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-alora-navy-light bg-alora-navy px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Layers className="h-4 w-4 shrink-0 text-alora-gold-light" />
            <div>
              <h3 id={titleId} className="font-display text-sm font-semibold">Kelola Jenis Bahan</h3>
              <p className="text-xs text-alora-gold-muted/85">
                Arsipkan jenis bahan lama, pulihkan arsip, atau hapus jenis bahan yang belum dipakai motif.
              </p>
            </div>
          </div>
          <button type="button" disabled={isBusy} onClick={handleCloseSafe} aria-label="Tutup kelola jenis bahan" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-alora-gold-muted hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-45">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs tabular-nums text-alora-muted">
              Total master: <strong className="font-semibold text-[#14171A]">{activeTypes.length}</strong> aktif •{' '}
              <strong className="font-semibold text-[#14171A]">{archivedTypes.length}</strong> arsip
            </span>
            <button type="button" disabled={isBusy} onClick={() => { addMut.clearSubmitError(); setShowQuickAdd((v) => !v); }} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45">
              <Plus className="h-3.5 w-3.5 text-alora-gold-light" />
              <span>{showQuickAdd ? 'Tutup Form Tambah' : 'Tambah Jenis Bahan'}</span>
            </button>
          </div>

          {showQuickAdd ? (
            <NewFabricTypeForm
              isSubmitting={isBusy}
              errorMessage={addMut.submitError}
              onClearError={addMut.clearSubmitError}
              onAdd={(code, name, desc, onConfirmedReset) => {
                addMut.runConfirmedMutation({
                  mutate: () => onAddFabricType(code, name, desc),
                  onConfirmed: (res) => {
                    onConfirmedReset?.();
                    onNotify(true, res.message);
                    setShowQuickAdd(false);
                    setBlockedAlert(null);
                  },
                  onRejected: (msg) => onNotify(false, msg),
                });
              }}
              onClose={() => { if (!isBusy) { addMut.clearSubmitError(); setShowQuickAdd(false); } }}
            />
          ) : null}

          {toggleMut.submitError ? (
            <div role="alert" className="rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-2.5 text-xs font-medium text-alora-danger-ink">
              {toggleMut.submitError}
            </div>
          ) : null}

          {blockedAlert ? (
            <div role="alert" className="flex flex-col gap-2.5 rounded-xl border border-alora-danger-border bg-alora-danger-soft p-3.5 text-xs text-alora-danger-ink sm:flex-row sm:items-center sm:justify-between">
              <p className="font-medium leading-relaxed">{blockedAlert.message}</p>
              <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:shrink-0 sm:items-center sm:gap-2">
                <button type="button" disabled={isBusy} onClick={() => toggleActive(blockedAlert.type, false)} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-alora-navy px-2 py-1.5 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10 sm:px-3 sm:text-xs">
                  <Archive className="h-3.5 w-3.5 shrink-0 text-alora-gold-light" />
                  <span>{toggleMut.isSubmitting ? 'Menyimpan...' : 'Arsipkan Saja'}</span>
                </button>
                <button type="button" disabled={isBusy} onClick={() => setBlockedAlert(null)} className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-lg border border-alora-danger-border bg-white px-2 py-1.5 text-[0.6875rem] font-medium text-alora-danger-ink hover:bg-alora-linen disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10 sm:px-2.5 sm:text-xs">
                  Tutup
                </button>
              </div>
            </div>
          ) : null}

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-xs font-bold text-alora-navy">Daftar Jenis Bahan Aktif</h4>
              <StatusBadge label={`${activeTypes.length} Aktif`} tone="success" size="sm" />
            </div>
            {activeTypes.length === 0 ? (
              <div className="rounded-xl border border-alora-border bg-alora-linen p-4 text-center text-xs text-alora-muted">
                Belum ada jenis bahan aktif. Tambahkan jenis bahan baru atau pulihkan dari arsip.
              </div>
            ) : (
              <div className="divide-y divide-alora-border rounded-xl border border-alora-border bg-white">
                {activeTypes.map((ft) => {
                  const usedCount = motifCountByType.get(ft.id) ?? 0;
                  return (
                    <div key={ft.id} className="flex flex-col gap-2.5 p-2.5 sm:flex-row sm:items-center sm:justify-between sm:p-3.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span className="font-mono text-xs font-bold text-alora-navy">{ft.code}</span>
                          <span className="text-xs font-semibold text-[#14171A]">{ft.name}</span>
                          <StatusBadge label={`${usedCount} Motif`} tone={usedCount > 0 ? 'info' : 'neutral'} size="sm" />
                        </div>
                        {ft.description ? <p className="mt-0.5 text-xs text-alora-muted">{ft.description}</p> : null}
                      </div>
                      <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:shrink-0 sm:items-center sm:gap-2">
                        <button type="button" disabled={isBusy} onClick={() => toggleActive(ft, false)} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-alora-border-strong bg-alora-linen px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-navy hover:bg-white disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10 sm:px-3 sm:text-xs">
                          <Archive className="h-3.5 w-3.5 shrink-0" />
                          <span>Arsipkan</span>
                        </button>
                        <button type="button" disabled={isBusy} onClick={() => handleRequestDelete(ft, usedCount)} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-alora-danger-border bg-alora-danger-soft px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-danger-ink hover:bg-white disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10 sm:px-3 sm:text-xs">
                          <Trash2 className="h-3.5 w-3.5 shrink-0 text-alora-danger" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-xs font-bold text-alora-muted">Arsip Jenis Bahan</h4>
              <StatusBadge label={`${archivedTypes.length} Arsip`} tone="neutral" size="sm" />
            </div>
            {archivedTypes.length === 0 ? (
              <div className="rounded-xl border border-alora-border bg-alora-linen px-4 py-3 text-center text-xs text-alora-muted">
                Belum ada jenis bahan yang diarsipkan.
              </div>
            ) : (
              <div className="divide-y divide-alora-border rounded-xl border border-alora-border bg-alora-linen/60">
                {archivedTypes.map((ft) => {
                  const usedCount = motifCountByType.get(ft.id) ?? 0;
                  return (
                    <div key={ft.id} className="flex flex-col gap-2.5 p-2.5 sm:flex-row sm:items-center sm:justify-between sm:p-3.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span className="font-mono text-xs font-bold text-alora-muted">{ft.code}</span>
                          <span className="text-xs font-semibold text-[#14171A]">{ft.name}</span>
                          <StatusBadge label="Arsip" tone="neutral" size="sm" />
                          <StatusBadge label={`${usedCount} Motif`} tone="neutral" size="sm" />
                        </div>
                        {ft.description ? <p className="mt-0.5 text-xs text-alora-muted">{ft.description}</p> : null}
                      </div>
                      <div className="alora-odd-last-full grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:shrink-0 sm:items-center sm:gap-2">
                        <button type="button" disabled={isBusy} onClick={() => toggleActive(ft, true)} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-alora-success-border bg-alora-success-soft px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-success-ink hover:bg-white disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10 sm:px-3 sm:text-xs">
                          <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                          <span>Pulihkan</span>
                        </button>
                        {usedCount === 0 ? (
                          <button type="button" disabled={isBusy} onClick={() => { deleteMut.clearSubmitError(); setDeleteTarget(ft); }} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-alora-danger-border bg-alora-danger-soft px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-danger-ink hover:bg-white disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10 sm:px-3 sm:text-xs">
                            <Trash2 className="h-3.5 w-3.5 shrink-0 text-alora-danger" />
                            <span>Hapus Permanen</span>
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <div className="flex justify-end border-t border-alora-border bg-alora-linen px-5 py-3">
          <button type="button" disabled={isBusy} onClick={handleCloseSafe} className="min-h-11 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-semibold text-[#14171A] hover:bg-alora-stone disabled:cursor-not-allowed disabled:opacity-45">
            Selesai
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        variant="danger"
        title="Hapus Jenis Bahan Permanen"
        description={deleteTarget ? `Jenis bahan ${deleteTarget.code} — ${deleteTarget.name} akan dihapus permanen dari daftar master.` : ''}
        confirmLabel="Hapus Permanen"
        details={deleteTarget ? [
          { label: 'Kode Jenis Bahan', value: deleteTarget.code },
          { label: 'Nama Jenis Bahan', value: deleteTarget.name },
          { label: 'Motif Terkait', value: '0 Motif' },
        ] : undefined}
        isSubmitting={deleteMut.isSubmitting}
        errorMessage={deleteMut.submitError}
        onConfirm={handleConfirmDelete}
        onCancel={() => { if (!deleteMut.isSubmitting) { deleteMut.clearSubmitError(); setDeleteTarget(null); } }}
      />
    </div>
  );
};
