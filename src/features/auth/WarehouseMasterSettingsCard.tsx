import React, { useId, useRef, useState } from 'react';
import { AlertCircle, Check, MapPin, Pencil, Plus, Save, Warehouse, X } from 'lucide-react';
import { AtelierChoiceCard, ConfirmDialog, EmptyState, MarqueeTextInput, StatusBadge } from '../../components/shared';
import { useConfirmedMutation, type AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import type { UpsertWarehouseSitePayload } from '../../store/storeTypes';
import type { ActionResult, WarehouseSite } from '../../types';

export interface WarehouseMasterSettingsCardProps {
  warehouses: WarehouseSite[];
  onUpsertWarehouse: (params: UpsertWarehouseSitePayload) => ActionResult<WarehouseSite>;
  afterServerConfirm?: AfterServerConfirmFn;
  onFeedback: (res: ActionResult<unknown>) => void;
}

type CapKey = 'supportsRawFabric' | 'supportsFinishedGoods' | 'supportsAccessories' | 'supportsProductionFloor';

interface WarehouseFormDraft extends Record<CapKey, boolean> {
  id?: string;
  code: string;
  name: string;
  address: string;
  isDefault: boolean;
  isActive: boolean;
}

const CAPABILITY_FIELDS: Array<{ key: CapKey; label: string; subtitle: string }> = [
  { key: 'supportsRawFabric', label: 'Kain Roll', subtitle: 'Terima & simpan stok kain roll' },
  { key: 'supportsFinishedGoods', label: 'Barang Jadi', subtitle: 'Simpan stok barang jadi & keluar' },
  { key: 'supportsAccessories', label: 'Aksesoris', subtitle: 'Kelola aksesoris & sparepart' },
  { key: 'supportsProductionFloor', label: 'Lantai Produksi', subtitle: 'Gelar, cutting, jahit & QC' },
];

const EMPTY_DRAFT: WarehouseFormDraft = {
  code: '', name: '', address: '', isDefault: false, isActive: true,
  supportsRawFabric: true, supportsFinishedGoods: true, supportsAccessories: true, supportsProductionFloor: false,
};

const INPUT_CLS =
  'min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none';

const toDraft = (site: WarehouseSite): WarehouseFormDraft => ({
  id: site.id, code: site.code, name: site.name, address: site.address,
  isDefault: Boolean(site.isDefault), isActive: site.isActive,
  supportsRawFabric: site.supportsRawFabric, supportsFinishedGoods: site.supportsFinishedGoods,
  supportsAccessories: site.supportsAccessories, supportsProductionFloor: site.supportsProductionFloor,
});

export const WarehouseMasterSettingsCard: React.FC<WarehouseMasterSettingsCardProps> = ({
  warehouses, onUpsertWarehouse, afterServerConfirm, onFeedback,
}) => {
  const capGroupId = useId();
  const statusGroupId = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  const mutation = useConfirmedMutation(afterServerConfirm);
  const [formOpen, setFormOpen] = useState(false);
  const [revealSeq, setRevealSeq] = useState(0);
  const [draft, setDraft] = useState<WarehouseFormDraft>(EMPTY_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<UpsertWarehouseSitePayload | null>(null);

  useFormRevealAndFocus({ targetRef: formRef, revealSeq, firstFieldSelector: '#wh-form-code' });

  const activeCount = warehouses.filter((w) => w.isActive).length;
  const editingSite = draft.id ? warehouses.find((w) => w.id === draft.id) : undefined;
  const isConfirmDeactivating = Boolean(pendingConfirm && editingSite?.isActive && pendingConfirm.isActive === false);

  const openForm = (site?: WarehouseSite) => {
    setFormError(null);
    mutation.clearSubmitError();
    setDraft(site ? toDraft(site) : { ...EMPTY_DRAFT, isDefault: warehouses.length === 0 });
    setFormOpen(true);
    setRevealSeq((prev) => prev + 1);
  };

  const closeForm = () => {
    if (mutation.isSubmitting) return;
    setFormOpen(false);
    setFormError(null);
    mutation.clearSubmitError();
    setPendingConfirm(null);
  };

  const executeUpsert = (payload: UpsertWarehouseSitePayload) => {
    mutation.runConfirmedMutation({
      mutate: () => onUpsertWarehouse(payload),
      onConfirmed: (res) => { onFeedback(res); setPendingConfirm(null); setFormOpen(false); setFormError(null); },
      onRejected: (message) => { setFormError(message); onFeedback({ ok: false, message }); },
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mutation.isSubmitting) return;
    setFormError(null);
    const cleanCode = draft.code.trim().toUpperCase();
    const cleanName = draft.name.trim();
    if (!cleanCode || !cleanName) { setFormError('Kode gudang dan nama lokasi wajib diisi.'); return; }
    const payload: UpsertWarehouseSitePayload = {
      ...(draft.id ? { id: draft.id } : {}),
      code: cleanCode, name: cleanName, address: draft.address.trim(),
      isDefault: draft.isDefault, isActive: draft.isDefault ? true : draft.isActive,
      supportsRawFabric: draft.supportsRawFabric, supportsFinishedGoods: draft.supportsFinishedGoods,
      supportsAccessories: draft.supportsAccessories, supportsProductionFloor: draft.supportsProductionFloor,
    };
    const needsConfirm =
      Boolean(editingSite?.isActive && !payload.isActive) ||
      Boolean(payload.isDefault && !editingSite?.isDefault && warehouses.length > 0);
    if (needsConfirm) { mutation.clearSubmitError(); setPendingConfirm(payload); return; }
    executeUpsert(payload);
  };

  return (
    <section className="alora-tactile-surface overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-alora-border bg-alora-linen px-5 py-4">
        <div className="flex items-center gap-2.5">
          <Warehouse className="h-4 w-4 text-alora-navy" />
          <div>
            <h2 className="alora-type-subheading">Master Lokasi Gudang Dinamis</h2>
            <p className="alora-type-caption mt-0.5">
              Kelola seluruh lokasi gudang dan lantai produksi tanpa batas jumlah cabang untuk stok serta transfer.
            </p>
          </div>
        </div>
        <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end">
          <StatusBadge label={`${activeCount}/${warehouses.length} Aktif`} tone="neutral" />
          <button
            type="button" onClick={formOpen && !draft.id ? closeForm : () => openForm()}
            className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
          >
            {formOpen && !draft.id ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5 text-alora-gold-light" />}
            <span>{formOpen && !draft.id ? 'Tutup Form' : 'Tambah Lokasi Gudang'}</span>
          </button>
        </div>
      </div>

      {formOpen && (
        <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4 border-b border-alora-border bg-alora-linen px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#14171A]">
              {editingSite ? `Ubah Lokasi: ${editingSite.name}` : 'Tambah Lokasi Gudang Baru'}
            </h3>
            <button
              type="button" disabled={mutation.isSubmitting} onClick={closeForm}
              className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-medium text-[#14171A] hover:bg-alora-stone disabled:opacity-55"
            >
              <X className="h-3.5 w-3.5" /><span>Batal</span>
            </button>
          </div>

          {formError && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-2.5 text-xs font-medium text-alora-danger-ink">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-alora-danger" /><span>{formError}</span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-3">
              <label htmlFor="wh-form-code" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Kode Gudang *</label>
              <MarqueeTextInput id="wh-form-code" name="warehouseCode" type="text" autoComplete="off" required value={draft.code}
                onChange={(e) => setDraft((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                placeholder="cth: WH-CBG" className={`${INPUT_CLS} font-semibold uppercase tracking-wider`} />
            </div>
            <div className="sm:col-span-4">
              <label htmlFor="wh-form-name" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Nama Lokasi *</label>
              <MarqueeTextInput id="wh-form-name" name="warehouseName" type="text" autoComplete="off" required value={draft.name}
                onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                placeholder="cth: Gudang Cabang Timur" className={INPUT_CLS} />
            </div>
            <div className="sm:col-span-5">
              <label htmlFor="wh-form-address" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Alamat</label>
              <MarqueeTextInput id="wh-form-address" name="warehouseAddress" type="text" autoComplete="street-address" value={draft.address}
                onChange={(e) => setDraft((p) => ({ ...p, address: e.target.value }))}
                placeholder="cth: Tasikmalaya, Jawa Barat" className={INPUT_CLS} />
            </div>
          </div>

          <div>
            <div id={capGroupId} className="mb-1.5 text-xs font-semibold text-[#14171A]">Kapabilitas Operasional</div>
            <div role="group" aria-labelledby={capGroupId} className="alora-choice-group grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {CAPABILITY_FIELDS.map((cap) => (
                <AtelierChoiceCard key={cap.key} mode="toggle" selected={draft[cap.key]} label={cap.label} subtitle={cap.subtitle}
                  onSelect={() => setDraft((p) => ({ ...p, [cap.key]: !p[cap.key] }))} />
              ))}
            </div>
          </div>

          <div>
            <div id={statusGroupId} className="mb-1.5 text-xs font-semibold text-[#14171A]">Status &amp; Peran Utama</div>
            <div role="group" aria-labelledby={statusGroupId} className="alora-choice-group grid gap-2 sm:grid-cols-2">
              <AtelierChoiceCard
                mode="toggle" selected={draft.isDefault} disabled={Boolean(editingSite?.isDefault)} label="Jadikan Gudang Utama"
                subtitle={editingSite?.isDefault ? 'Sudah menjadi gudang utama. Pilih lokasi lain untuk memindahkan.' : 'Lokasi bawaan untuk transaksi baru.'}
                onSelect={() => setDraft((p) => { const next = !p.isDefault; return { ...p, isDefault: next, isActive: next ? true : p.isActive }; })}
              />
              <AtelierChoiceCard
                mode="toggle" selected={draft.isActive} disabled={draft.isDefault} label="Status Aktif"
                subtitle={draft.isDefault ? 'Gudang utama wajib tetap aktif.' : 'Lokasi aktif tersedia pada penerimaan dan transfer.'}
                onSelect={() => setDraft((p) => ({ ...p, isActive: !p.isActive }))}
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button type="submit" disabled={mutation.isSubmitting}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-55">
              <Save className="h-3.5 w-3.5 text-alora-gold-light" />
              <span>{mutation.isSubmitting ? 'Menyimpan...' : editingSite ? 'Simpan Perubahan' : 'Simpan Lokasi Gudang'}</span>
            </button>
          </div>
        </form>
      )}

      <div className="p-5">
        {warehouses.length === 0 ? (
          <EmptyState
            icon={<Warehouse className="h-5 w-5 text-alora-navy" />}
            title="Belum Ada Lokasi Gudang Terdaftar"
            description="Tambahkan lokasi gudang pertama untuk mengaktifkan pencatatan stok dan transfer antar cabang."
          />
        ) : (
          <div className="alora-odd-last-full-all grid gap-3 md:grid-cols-2">
            {warehouses.map((wh) => {
              const activeCaps = CAPABILITY_FIELDS.filter((cap) => wh[cap.key]);
              return (
                <div key={wh.id} className="flex flex-col justify-between gap-3 rounded-xl border border-alora-border bg-alora-linen p-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="alora-code-mono rounded-md border border-alora-border-strong bg-white px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-alora-navy">{wh.code}</span>
                          <span className="font-display text-sm font-bold text-[#14171A]">{wh.name}</span>
                        </div>
                        <p className="mt-1 flex items-start gap-1.5 text-xs text-alora-muted">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-alora-passive" /><span>{wh.address}</span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {wh.isDefault && <StatusBadge label="Utama" tone="gold" size="sm" />}
                        <StatusBadge label={wh.isActive ? 'Aktif' : 'Nonaktif'} tone={wh.isActive ? 'success' : 'danger'} size="sm" />
                      </div>
                    </div>
                    <div className="alora-odd-last-full grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
                      {activeCaps.length > 0 ? activeCaps.map((cap) => (
                        <span key={cap.key} className="inline-flex min-w-0 items-center justify-center gap-1 rounded-md border border-alora-info-border bg-alora-info-soft px-2 py-1 text-[0.6875rem] font-medium text-alora-info-ink sm:justify-start sm:py-0.5 sm:text-xs">
                          <Check className="h-3 w-3 text-alora-info" /><span>{cap.label}</span>
                        </span>
                      )) : <span className="text-xs text-alora-muted">Belum ada kapabilitas aktif.</span>}
                    </div>
                  </div>
                  <div className="flex justify-end border-t border-alora-divider pt-2.5">
                    <button type="button" onClick={() => openForm(wh)}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-stone">
                      <Pencil className="h-3.5 w-3.5" /><span>Ubah</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={pendingConfirm !== null}
        title={isConfirmDeactivating ? 'Nonaktifkan Lokasi Gudang?' : 'Tetapkan Sebagai Gudang Utama?'}
        description={isConfirmDeactivating
          ? `Lokasi ${pendingConfirm?.name ?? ''} tidak akan muncul pada pilihan penerimaan dan transfer baru.`
          : `Lokasi ${pendingConfirm?.name ?? ''} akan menggantikan gudang utama saat ini sebagai lokasi bawaan transaksi.`}
        variant={isConfirmDeactivating ? 'danger' : 'navy'}
        confirmLabel={isConfirmDeactivating ? 'Nonaktifkan Lokasi' : 'Tetapkan Gudang Utama'}
        details={pendingConfirm ? [
          { label: 'Kode Gudang', value: pendingConfirm.code },
          { label: 'Nama Lokasi', value: pendingConfirm.name },
          { label: 'Status Tujuan', value: pendingConfirm.isActive ? 'Aktif' : 'Nonaktif' },
        ] : undefined}
        isSubmitting={mutation.isSubmitting}
        errorMessage={mutation.submitError}
        onConfirm={() => { if (pendingConfirm) executeUpsert(pendingConfirm); }}
        onCancel={() => { if (mutation.isSubmitting) return; mutation.clearSubmitError(); setPendingConfirm(null); }}
      />
    </section>
  );
};
