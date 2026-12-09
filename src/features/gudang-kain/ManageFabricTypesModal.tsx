import React, { useEffect, useId, useMemo, useState } from 'react';
import { Archive, Layers, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { ConfirmDialog, StatusBadge } from '../../components/shared';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type { ActionResult, FabricMotif, FabricType } from '../../types';
import { NewFabricTypeForm } from './FabricGrnRollEditor';

interface ManageFabricTypesModalProps {
  open: boolean;
  fabricTypes: FabricType[];
  fabricMotifs: FabricMotif[];
  onDeleteFabricType: (fabricTypeId: string) => ActionResult;
  onSetFabricTypeActive: (fabricTypeId: string, isActive: boolean) => ActionResult;
  onAddFabricType: (code: string, name: string, description?: string) => ActionResult<FabricType>;
  onNotify: (ok: boolean, text: string) => void;
  onClose: () => void;
}

export const ManageFabricTypesModal: React.FC<ManageFabricTypesModalProps> = ({
  open, fabricTypes, fabricMotifs, onDeleteFabricType, onSetFabricTypeActive,
  onAddFabricType, onNotify, onClose,
}) => {
  const titleId = useId();
  const store = useOptionalAloraStore();
  const runConfirmed = (fn: () => void) => (store?.afterServerConfirm ? store.afterServerConfirm(fn) : fn());
  const [blockedAlert, setBlockedAlert] = useState<{ type: FabricType; message: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FabricType | null>(null);
  const [showQuickAdd, setShowQuickAdd] = useState(false);

  useEffect(() => {
    if (open) return;
    setBlockedAlert(null);
    setDeleteTarget(null);
    setShowQuickAdd(false);
  }, [open]);

  useEffect(() => {
    if (!open || deleteTarget !== null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, deleteTarget, onClose]);

  const motifCountByType = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of fabricMotifs) counts.set(m.fabricTypeId, (counts.get(m.fabricTypeId) ?? 0) + 1);
    return counts;
  }, [fabricMotifs]);

  const activeTypes = useMemo(() => fabricTypes.filter((ft) => ft.isActive !== false), [fabricTypes]);
  const archivedTypes = useMemo(() => fabricTypes.filter((ft) => ft.isActive === false), [fabricTypes]);

  if (!open) return null;

  const toggleActive = (ft: FabricType, isActive: boolean) => {
    const res = onSetFabricTypeActive(ft.id, isActive);
    onNotify(res.ok, res.message);
    if (res.ok && blockedAlert?.type.id === ft.id) runConfirmed(() => setBlockedAlert(null));
  };

  const handleRequestDelete = (ft: FabricType, usedCount: number) => {
    if (usedCount > 0) {
      const res = onDeleteFabricType(ft.id);
      setBlockedAlert({ type: ft, message: res.message });
      return;
    }
    setBlockedAlert(null);
    setDeleteTarget(ft);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const res = onDeleteFabricType(deleteTarget.id);
    onNotify(res.ok, res.message);
    if (res.ok) runConfirmed(() => setDeleteTarget(null));
    else setDeleteTarget(null);
  };

  return (
    <div className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="alora-modal-enter flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl sm:rounded-2xl">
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
          <button type="button" onClick={onClose} aria-label="Tutup kelola jenis bahan" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-alora-gold-muted hover:bg-white/10 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs tabular-nums text-alora-muted">
              Total master: <strong className="font-semibold text-[#14171A]">{activeTypes.length}</strong> aktif •{' '}
              <strong className="font-semibold text-[#14171A]">{archivedTypes.length}</strong> arsip
            </span>
            <button type="button" onClick={() => setShowQuickAdd((v) => !v)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light">
              <Plus className="h-3.5 w-3.5 text-alora-gold-light" />
              <span>{showQuickAdd ? 'Tutup Form Tambah' : 'Tambah Jenis Bahan'}</span>
            </button>
          </div>

          {showQuickAdd ? (
            <NewFabricTypeForm
              onAdd={(code, name, desc) => {
                const res = onAddFabricType(code, name, desc);
                onNotify(res.ok, res.message);
                if (res.ok) runConfirmed(() => { setShowQuickAdd(false); setBlockedAlert(null); });
                return res;
              }}
              onClose={() => setShowQuickAdd(false)}
            />
          ) : null}

          {blockedAlert ? (
            <div role="alert" className="flex flex-col gap-2.5 rounded-xl border border-alora-danger-border bg-alora-danger-soft p-3.5 text-xs text-alora-danger-ink sm:flex-row sm:items-center sm:justify-between">
              <p className="font-medium leading-relaxed">{blockedAlert.message}</p>
              <div className="flex shrink-0 items-center gap-2">
                <button type="button" onClick={() => toggleActive(blockedAlert.type, false)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-alora-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-alora-navy-light">
                  <Archive className="h-3.5 w-3.5 text-alora-gold-light" />
                  <span>Arsipkan Saja</span>
                </button>
                <button type="button" onClick={() => setBlockedAlert(null)} className="inline-flex min-h-10 items-center rounded-lg border border-alora-danger-border bg-white px-2.5 py-1.5 text-xs font-medium text-alora-danger-ink hover:bg-alora-linen">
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
                    <div key={ft.id} className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-alora-navy">{ft.code}</span>
                          <span className="text-xs font-semibold text-[#14171A]">{ft.name}</span>
                          <StatusBadge label={`${usedCount} Motif`} tone={usedCount > 0 ? 'info' : 'neutral'} size="sm" />
                        </div>
                        {ft.description ? <p className="mt-0.5 text-xs text-alora-muted">{ft.description}</p> : null}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button type="button" onClick={() => toggleActive(ft, false)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-white">
                          <Archive className="h-3.5 w-3.5" />
                          <span>Arsipkan</span>
                        </button>
                        <button type="button" onClick={() => handleRequestDelete(ft, usedCount)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-alora-danger-border bg-alora-danger-soft px-3 py-1.5 text-xs font-semibold text-alora-danger-ink hover:bg-white">
                          <Trash2 className="h-3.5 w-3.5 text-alora-danger" />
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
                    <div key={ft.id} className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-alora-muted">{ft.code}</span>
                          <span className="text-xs font-semibold text-[#14171A]">{ft.name}</span>
                          <StatusBadge label="Arsip" tone="neutral" size="sm" />
                          <StatusBadge label={`${usedCount} Motif`} tone="neutral" size="sm" />
                        </div>
                        {ft.description ? <p className="mt-0.5 text-xs text-alora-muted">{ft.description}</p> : null}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button type="button" onClick={() => toggleActive(ft, true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-alora-success-border bg-alora-success-soft px-3 py-1.5 text-xs font-semibold text-alora-success-ink hover:bg-white">
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Pulihkan</span>
                        </button>
                        {usedCount === 0 ? (
                          <button type="button" onClick={() => setDeleteTarget(ft)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-alora-danger-border bg-alora-danger-soft px-3 py-1.5 text-xs font-semibold text-alora-danger-ink hover:bg-white">
                            <Trash2 className="h-3.5 w-3.5 text-alora-danger" />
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
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-semibold text-[#14171A] hover:bg-alora-stone">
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
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
