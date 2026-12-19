import React, { useMemo, useRef, useState } from 'react';
import { Ban, CheckCircle2, History, Printer, QrCode, Search, X } from 'lucide-react';
import { getWarehouseNameById, SEED_WAREHOUSES } from '../../data/seedWarehouses';
import { canActorAccessWarehouse, filterWarehousesForActor } from '../../domain/warehouseAccessGuards';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { playScanTone, primeScanAudio } from '../../hooks/useHidScanner';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type {
  UserProfile, WarehouseTransferAssetKind, WarehouseTransferRecord, WarehouseTransferStatus,
} from '../../types';
import { formatDateWib, formatQty, hasRoleCapability, normalizeQrPayload } from '../../utils/formatters';
import {
  AloraSelect, type BadgeTone, ConfirmDialog, EmptyState, HorizontalScrollSlider,
  MarqueeTextInput, OverflowMarqueeText, ScannerModal, StatusBadge,
} from '../shared';

export interface WarehouseTransferHistoryDrawerProps {
  open: boolean;
  assetKind: WarehouseTransferAssetKind;
  selectedWarehouseId: string;
  onClose: () => void;
  onPrintTransfer?: (transfer: WarehouseTransferRecord) => void;
  onNotify?: (ok: boolean, text: string) => void;
}

type ConfirmActionState =
  | { kind: 'receive'; transfer: WarehouseTransferRecord; scannedQr?: string; targetRack?: string }
  | { kind: 'cancel'; transfer: WarehouseTransferRecord; reason?: string }
  | null;

const ASSET_LABELS: Record<WarehouseTransferAssetKind, string> = {
  fabric_roll: 'Kain Mentah',
  fg_batch: 'Barang Jadi',
  accessory: 'Aksesoris & Part',
};

const STATUS_BADGE: Record<WarehouseTransferStatus, { label: string; tone: BadgeTone }> = {
  in_transit: { label: 'Dalam Perjalanan', tone: 'warning' },
  received: { label: 'Sudah Diterima', tone: 'success' },
  cancelled: { label: 'Dibatalkan', tone: 'danger' },
};

function canActorMutateKind(actor: UserProfile | null | undefined, kind: WarehouseTransferAssetKind): boolean {
  if (!actor) return false;
  return kind === 'accessory' ? hasRoleCapability(actor, 'admin_inventory') : hasRoleCapability(actor, 'admin_gudang');
}

export const WarehouseTransferHistoryDrawer: React.FC<WarehouseTransferHistoryDrawerProps> = ({
  open, assetKind, selectedWarehouseId, onClose, onPrintTransfer, onNotify,
}) => {
  const store = useOptionalAloraStore();
  const currentUser = store?.currentUser ?? null;
  const warehouses = store?.warehouses ?? SEED_WAREHOUSES;
  const warehouseTransfers = store?.warehouseTransfers ?? [];
  const receiveWarehouseTransfer = store?.receiveWarehouseTransfer;
  const cancelWarehouseTransfer = store?.cancelWarehouseTransfer;

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const mut = useConfirmedMutation(store?.afterServerConfirm);
  const [scopeAssetOnly, setScopeAssetOnly] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'ALL' | WarehouseTransferStatus>('ALL');
  const [whFilter, setWhFilter] = useState<string>(selectedWarehouseId || 'ALL');
  const [search, setSearch] = useState('');
  const [rackById, setRackById] = useState<Record<string, string>>({});
  const [cancelReasonById, setCancelReasonById] = useState<Record<string, string>>({});
  const [scanTarget, setScanTarget] = useState<WarehouseTransferRecord | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmActionState>(null);

  const actorWarehouses = useMemo(
    () => (currentUser ? filterWarehousesForActor(currentUser, warehouses) : warehouses.filter((w) => w.isActive)),
    [currentUser, warehouses],
  );

  const filteredTransfers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return warehouseTransfers.filter((t) => {
      if (scopeAssetOnly && t.assetKind !== assetKind) return false;
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (currentUser && !canActorAccessWarehouse(currentUser, t.fromWarehouseId, warehouses)
        && !canActorAccessWarehouse(currentUser, t.toWarehouseId, warehouses)) return false;
      if (whFilter !== 'ALL' && t.fromWarehouseId !== whFilter && t.toWarehouseId !== whFilter) return false;
      if (!q) return true;
      const fromName = getWarehouseNameById(t.fromWarehouseId, warehouses).toLowerCase();
      const toName = getWarehouseNameById(t.toWarehouseId, warehouses).toLowerCase();
      const itemText = t.items.map((it) => `${it.code} ${it.label} ${(it.unitQrs ?? []).join(' ')}`).join(' ').toLowerCase();
      return `${t.sjNumber} ${fromName} ${toName} ${t.notes ?? ''} ${t.createdBy} ${itemText}`.toLowerCase().includes(q);
    });
  }, [warehouseTransfers, scopeAssetOnly, assetKind, statusFilter, currentUser, warehouses, whFilter, search]);

  const handleCloseSafe = () => { if (!mut.isSubmitting && !confirmState && !scanTarget) onClose(); };
  useModalDialogA11y({ open, containerRef: dialogRef, onClose: handleCloseSafe, locked: Boolean(mut.isSubmitting || confirmState || scanTarget) });

  const handleConfirmExecute = () => {
    if (!confirmState) return;
    const action = confirmState;
    if (action.kind === 'receive') {
      if (!receiveWarehouseTransfer) return;
      mut.runConfirmedMutation({
        mutate: () => receiveWarehouseTransfer({
          transferId: action.transfer.id,
          targetRackLocation: action.targetRack || undefined,
          scannedQr: action.scannedQr || undefined,
        }),
        onConfirmed: (res) => {
          setConfirmState(null);
          setRackById((p) => { const n = { ...p }; delete n[action.transfer.id]; return n; });
          onNotify?.(true, res.message);
        },
        onRejected: (msg) => onNotify?.(false, msg),
      });
      return;
    }
    if (!cancelWarehouseTransfer) return;
    mut.runConfirmedMutation({
      mutate: () => cancelWarehouseTransfer({ transferId: action.transfer.id, reason: action.reason || undefined }),
      onConfirmed: (res) => {
        setConfirmState(null);
        setCancelReasonById((p) => { const n = { ...p }; delete n[action.transfer.id]; return n; });
        onNotify?.(true, res.message);
      },
      onRejected: (msg) => onNotify?.(false, msg),
    });
  };

  const validateTransferQr = (rawQr: string) => {
    if (!scanTarget) return { valid: false, errorMessage: 'Dokumen transfer tidak aktif.', failureKind: 'error' as const };
    const norm = normalizeQrPayload(rawQr);
    const matchSj = norm === normalizeQrPayload(scanTarget.sjNumber);
    const matchItem = scanTarget.items.some(
      (it) => norm === normalizeQrPayload(it.code) || Boolean(it.unitQrs?.some((u) => norm === normalizeQrPayload(u))),
    );
    if (!matchSj && !matchItem) {
      return { valid: false, errorMessage: `QR ${norm} tidak cocok dengan ${scanTarget.sjNumber} maupun item di dalamnya.`, failureKind: 'wrong_item' as const };
    }
    return { valid: true, label: matchSj ? `SJ ${scanTarget.sjNumber}` : `Item ${norm}` };
  };

  return (
    <>
      {open ? (
        <div className="alora-scrim-frost fixed inset-0 z-40 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Riwayat dan Surat Jalan Transfer Antar Gudang">
          <div ref={dialogRef} tabIndex={-1} className="alora-modal-enter flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-alora-navy-light bg-alora-navy px-4 py-3.5 text-white sm:px-5">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 shrink-0 text-alora-gold-light" aria-hidden="true" />
                <div>
                  <h3 className="font-display text-sm font-semibold">Riwayat &amp; Surat Jalan Transfer Gudang</h3>
                  <p className="text-xs text-[#E6DEC8]">Pantau kiriman transit, terima via QR, batalkan, atau cetak ulang SJ A4.</p>
                </div>
              </div>
              <button type="button" disabled={mut.isSubmitting} onClick={handleCloseSafe} aria-label="Tutup riwayat transfer gudang" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#E6DEC8] hover:bg-white/10 hover:text-white disabled:opacity-45">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 border-b border-alora-border bg-alora-linen p-3.5 sm:grid-cols-4 sm:px-5">
              <div className="relative sm:col-span-2">
                <Search className="pointer-events-none absolute top-1/2 left-3 z-10 h-3.5 w-3.5 -translate-y-1/2 text-alora-muted" aria-hidden="true" />
                <MarqueeTextInput id="wh-hist-search" name="historySearch" type="text" autoComplete="off" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Cari nomor SJ, item, atau catatan transfer" placeholder="Cari nomor SJ, kode QR/SKU, atau catatan..." leftInsetClass="left-8" className="min-h-10 w-full rounded-xl border border-alora-border-strong bg-white py-2 pr-3 pl-8 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none" />
              </div>
              <AloraSelect id="wh-hist-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'ALL' | WarehouseTransferStatus)} aria-label="Filter status transfer" className="w-full min-w-0 font-medium">
                <option value="ALL">Semua Status</option>
                <option value="in_transit">Dalam Perjalanan</option>
                <option value="received">Sudah Diterima</option>
                <option value="cancelled">Dibatalkan</option>
              </AloraSelect>
              <AloraSelect id="wh-hist-wh" value={whFilter} onChange={(e) => setWhFilter(e.target.value)} aria-label="Filter gudang riwayat transfer" className="w-full min-w-0 font-medium">
                <option value="ALL">Semua Gudang Akses</option>
                {actorWarehouses.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.code})</option>)}
              </AloraSelect>
              <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-4">
                <label htmlFor="wh-hist-scope-asset" className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#14171A]">
                  <input id="wh-hist-scope-asset" name="scopeAssetOnly" type="checkbox" checked={scopeAssetOnly} onChange={(e) => setScopeAssetOnly(e.target.checked)} className="h-4 w-4 rounded border-alora-border-strong" />
                  <span>Hanya tampilkan aset {ASSET_LABELS[assetKind]}</span>
                </label>
                <span className="text-xs font-medium tabular-nums text-[#334155]">Menampilkan {filteredTransfers.length} dokumen transfer</span>
              </div>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-4 sm:p-5">
              {filteredTransfers.length === 0 ? (
                <EmptyState title="Belum ada dokumen transfer yang sesuai filter." description="Terbitkan transfer antar gudang baru atau ubah filter status/pencarian." />
              ) : filteredTransfers.map((trf) => {
                const badge = STATUS_BADGE[trf.status];
                const fromName = getWarehouseNameById(trf.fromWarehouseId, warehouses);
                const toName = getWarehouseNameById(trf.toWarehouseId, warehouses);
                const totalQty = trf.items.reduce((s, it) => s + it.qty, 0);
                const unit = trf.items[0]?.unit ?? 'unit';
                const hasRole = canActorMutateKind(currentUser, trf.assetKind);
                const canReceive = trf.status === 'in_transit' && hasRole && Boolean(receiveWarehouseTransfer)
                  && canActorAccessWarehouse(currentUser, trf.toWarehouseId, warehouses);
                const canCancel = trf.status === 'in_transit' && hasRole && Boolean(cancelWarehouseTransfer)
                  && canActorAccessWarehouse(currentUser, trf.fromWarehouseId, warehouses);

                return (
                  <div key={trf.id} className="space-y-2.5 rounded-xl border border-alora-border bg-white p-2.5 shadow-2xs sm:p-3.5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1 text-xs">
                        <HorizontalScrollSlider
                          ariaLabel={`Status dan label ${trf.sjNumber}`}
                          fadeBg="white"
                          chevronHideClass="sm:hidden"
                          trackClassName="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible [&>*]:shrink-0"
                        >
                          <span className="alora-code-mono shrink-0 whitespace-nowrap font-bold text-alora-navy">{trf.sjNumber}</span>
                          <StatusBadge label={badge.label} tone={badge.tone} size="sm" />
                          <StatusBadge label={ASSET_LABELS[trf.assetKind]} tone="neutral" size="sm" />
                          <StatusBadge label={trf.mode === 'instant' ? 'Langsung' : '2-Tahap'} tone="gold" size="sm" />
                        </HorizontalScrollSlider>
                        <div className="font-semibold text-[#14171A] tabular-nums">
                          {fromName} → {toName} • {trf.items.length} item ({formatQty(totalQty, unit)})
                        </div>
                        <div className="text-[#334155] tabular-nums">
                          Kirim: {formatDateWib(trf.createdAt, true)} ({trf.createdBy})
                          {trf.receivedAt ? ` • Terima: ${formatDateWib(trf.receivedAt, true)} (${trf.receivedBy ?? '-'})` : ''}
                          {trf.cancelledAt ? ` • Batal: ${formatDateWib(trf.cancelledAt, true)} (${trf.cancelledBy ?? '-'})` : ''}
                        </div>
                        <div className="text-[#334155]">
                          {trf.items.slice(0, 3).map((it) => `${it.code} (${it.label}: ${formatQty(it.qty, it.unit)})`).join(' • ')}
                          {trf.items.length > 3 ? ` (+${trf.items.length - 3} item lagi)` : ''}
                        </div>
                        {trf.notes ? <div className="text-[#334155]">Catatan: {trf.notes}</div> : null}
                        {trf.cancelReason ? <div className="font-medium text-alora-danger-ink">Alasan batal: {trf.cancelReason}</div> : null}
                      </div>
                      {onPrintTransfer ? (
                        <button type="button" onClick={() => onPrintTransfer(trf)} className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-[#14171A] hover:border-alora-navy sm:min-h-10 sm:w-auto">
                          <Printer className="h-3.5 w-3.5 shrink-0 text-alora-navy" aria-hidden="true" />
                          <span>Cetak SJ A4</span>
                        </button>
                      ) : null}
                    </div>

                    {canReceive || canCancel ? (
                      <div className="flex w-full flex-col gap-2 border-t border-alora-border pt-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                        {canReceive && trf.assetKind !== 'accessory' ? (
                          <MarqueeTextInput id={`hist-rack-${trf.id}`} name={`histRack_${trf.id}`} type="text" autoComplete="off" aria-label={`Rak tujuan ${trf.sjNumber}`} value={rackById[trf.id] ?? ''} onChange={(e) => setRackById((p) => ({ ...p, [trf.id]: e.target.value.toUpperCase() }))} placeholder="Rak tujuan (opsional)" wrapperClassName="w-full sm:w-40" className="min-h-11 w-full rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-xs uppercase text-[#14171A] focus:border-alora-navy focus:outline-none sm:min-h-10" />
                        ) : null}
                        {canReceive ? (
                          <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2">
                            <button type="button" disabled={mut.isSubmitting} onClick={() => { primeScanAudio(); setScanTarget(trf); }} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-alora-navy bg-white px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-navy hover:bg-alora-linen disabled:opacity-45 sm:min-h-10 sm:px-3 sm:text-xs">
                              <QrCode className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <OverflowMarqueeText text="Scan QR Terima" />
                            </button>
                            <button type="button" disabled={mut.isSubmitting} onClick={() => { mut.clearSubmitError(); setConfirmState({ kind: 'receive', transfer: trf, targetRack: rackById[trf.id]?.trim().toUpperCase() || undefined }); }} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-alora-navy px-2 py-1.5 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light disabled:opacity-45 sm:min-h-10 sm:px-3 sm:text-xs">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-alora-gold-light" aria-hidden="true" />
                              <OverflowMarqueeText text="Terima Kiriman" />
                            </button>
                          </div>
                        ) : null}
                        {canCancel ? (
                          <div className="flex w-full flex-col gap-1.5 sm:w-auto sm:flex-row sm:items-center sm:gap-2">
                            <MarqueeTextInput id={`hist-cancel-reason-${trf.id}`} name={`histCancelReason_${trf.id}`} type="text" autoComplete="off" aria-label={`Alasan pembatalan ${trf.sjNumber}`} value={cancelReasonById[trf.id] ?? ''} onChange={(e) => setCancelReasonById((p) => ({ ...p, [trf.id]: e.target.value }))} placeholder="Alasan batal (opsional)" wrapperClassName="w-full sm:w-44" className="min-h-11 w-full rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none sm:min-h-10" />
                            <button type="button" disabled={mut.isSubmitting} onClick={() => { mut.clearSubmitError(); setConfirmState({ kind: 'cancel', transfer: trf, reason: cancelReasonById[trf.id]?.trim() || undefined }); }} className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-alora-danger-border bg-alora-danger-soft px-3 py-1.5 text-xs font-semibold text-alora-danger-ink hover:bg-white disabled:opacity-45 sm:min-h-10 sm:w-auto">
                              <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>Batalkan Transfer</span>
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      <ScannerModal
        open={scanTarget !== null}
        title={scanTarget ? `Verifikasi QR Terima ${scanTarget.sjNumber}` : 'Verifikasi QR Terima Transfer'}
        subtitle="Scan QR Surat Jalan (SJ-TRF-...) atau salah satu QR barang kiriman."
        mode="single"
        successTone="scan_in"
        validateCode={validateTransferQr}
        isSubmitting={mut.isSubmitting}
        submitError={mut.submitError}
        onClearSubmitError={mut.clearSubmitError}
        onCommitBatch={(codes) => {
          if (!scanTarget || codes.length === 0) return;
          const trf = scanTarget;
          playScanTone('scan_in');
          setScanTarget(null);
          mut.clearSubmitError();
          setConfirmState({ kind: 'receive', transfer: trf, scannedQr: codes[0], targetRack: rackById[trf.id]?.trim().toUpperCase() || undefined });
        }}
        onClose={() => { mut.clearSubmitError(); setScanTarget(null); }}
      />

      <ConfirmDialog
        open={confirmState !== null}
        variant={confirmState?.kind === 'cancel' ? 'danger' : 'navy'}
        title={confirmState?.kind === 'cancel' ? `Batalkan Transfer ${confirmState.transfer.sjNumber}?` : `Konfirmasi Terima ${confirmState?.transfer.sjNumber ?? ''}?`}
        description={confirmState?.kind === 'cancel'
          ? 'Stok akan dikembalikan sepenuhnya ke gudang asal dan dokumen ditandai Dibatalkan.'
          : 'Stok akan dipindahkan dari status Dalam Perjalanan menjadi stok tersedia di gudang tujuan.'}
        confirmLabel={confirmState?.kind === 'cancel' ? 'Ya, Batalkan Transfer' : 'Konfirmasi Terima'}
        details={confirmState ? [
          { label: 'No. SJ', value: confirmState.transfer.sjNumber },
          { label: 'Rute', value: `${getWarehouseNameById(confirmState.transfer.fromWarehouseId, warehouses)} → ${getWarehouseNameById(confirmState.transfer.toWarehouseId, warehouses)}` },
          { label: 'Total Item', value: `${confirmState.transfer.items.length} item (${formatQty(confirmState.transfer.items.reduce((s, i) => s + i.qty, 0), confirmState.transfer.items[0]?.unit)})` },
          ...(confirmState.kind === 'receive' && confirmState.scannedQr ? [{ label: 'QR Terverifikasi', value: confirmState.scannedQr }] : []),
          ...(confirmState.kind === 'receive' && confirmState.targetRack ? [{ label: 'Rak Tujuan', value: confirmState.targetRack }] : []),
          ...(confirmState.kind === 'cancel' && confirmState.reason ? [{ label: 'Alasan Batal', value: confirmState.reason }] : []),
        ] : undefined}
        isSubmitting={mut.isSubmitting}
        errorMessage={mut.submitError}
        onConfirm={handleConfirmExecute}
        onCancel={() => { if (!mut.isSubmitting) { mut.clearSubmitError(); setConfirmState(null); } }}
      />
    </>
  );
};
