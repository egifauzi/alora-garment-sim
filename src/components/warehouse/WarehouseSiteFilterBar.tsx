import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight, Ban, CheckCircle2, History, MapPin, Printer, QrCode, Truck,
} from 'lucide-react';
import { getWarehouseNameById } from '../../data/seedWarehouses';
import {
  canActorAccessWarehouse,
  filterWarehousesForActor,
  isWarehouseUnrestrictedActor,
} from '../../domain/warehouseAccessGuards';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { playScanTone, primeScanAudio } from '../../hooks/useHidScanner';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type WarehouseSite, type WarehouseTransferAssetKind, type WarehouseTransferRecord } from '../../types';
import { formatQty, normalizeQrPayload } from '../../utils/formatters';
import { ConfirmDialog, HorizontalScrollSlider, MarqueeTextInput, OverflowMarqueeText, ScannerModal, StatusBadge } from '../shared';
import { WarehouseTransferHistoryDrawer } from './WarehouseTransferHistoryDrawer';

export interface WarehouseSiteFilterBarProps {
  assetKind: WarehouseTransferAssetKind;
  selectedWarehouseId: string;
  onSelectWarehouse: (warehouseId: string) => void;
  countByWarehouseId?: Record<string, number>;
  totalCount?: number;
  unitLabel?: string;
  canWrite?: boolean;
  onOpenTransfer?: () => void;
  onPrintTransfer?: (transfer: WarehouseTransferRecord) => void;
  onNotify?: (ok: boolean, text: string) => void;
}

type FilterBarConfirmState =
  | { kind: 'receive'; transfer: WarehouseTransferRecord; scannedQr?: string; targetRack?: string }
  | { kind: 'cancel'; transfer: WarehouseTransferRecord; reason?: string }
  | null;

const siteSupportsKind = (site: WarehouseSite, kind: WarehouseTransferAssetKind): boolean =>
  kind === 'fabric_roll' ? site.supportsRawFabric : kind === 'fg_batch' ? site.supportsFinishedGoods : site.supportsAccessories;

export const WarehouseSiteFilterBar: React.FC<WarehouseSiteFilterBarProps> = ({
  assetKind, selectedWarehouseId, onSelectWarehouse, countByWarehouseId, totalCount,
  unitLabel, canWrite = false, onOpenTransfer, onPrintTransfer, onNotify,
}) => {
  const store = useOptionalAloraStore();
  const currentUser = store?.currentUser ?? null;
  const warehouses = store?.warehouses ?? [];
  const warehouseTransfers = store?.warehouseTransfers ?? [];
  const receiveWarehouseTransfer = store?.receiveWarehouseTransfer;
  const cancelWarehouseTransfer = store?.cancelWarehouseTransfer;
  const mut = useConfirmedMutation(store?.afterServerConfirm);

  const [rackByTransferId, setRackByTransferId] = useState<Record<string, string>>({});
  const [cancelReasonById, setCancelReasonById] = useState<Record<string, string>>({});
  const [confirmState, setConfirmState] = useState<FilterBarConfirmState>(null);
  const [scanTarget, setScanTarget] = useState<WarehouseTransferRecord | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const activeSites = useMemo(
    () => warehouses.filter((w) => w.isActive && siteSupportsKind(w, assetKind)),
    [warehouses, assetKind],
  );
  const actorSites = useMemo(
    () => (currentUser ? filterWarehousesForActor(currentUser, activeSites) : activeSites),
    [currentUser, activeSites],
  );
  const accessibleTransfers = useMemo(
    () => warehouseTransfers.filter((t) => {
      if (t.assetKind !== assetKind) return false;
      if (!currentUser) return true;
      return canActorAccessWarehouse(currentUser, t.fromWarehouseId, warehouses)
        || canActorAccessWarehouse(currentUser, t.toWarehouseId, warehouses);
    }),
    [warehouseTransfers, assetKind, currentUser, warehouses],
  );
  const inTransitTransfers = useMemo(
    () => accessibleTransfers.filter(
      (t) =>
        t.status === 'in_transit' &&
        (selectedWarehouseId === 'ALL' ||
          t.fromWarehouseId === selectedWarehouseId ||
          t.toWarehouseId === selectedWarehouseId),
    ),
    [accessibleTransfers, selectedWarehouseId],
  );

  const handleConfirmAction = () => {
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
          setRackByTransferId((prev) => { const next = { ...prev }; delete next[action.transfer.id]; return next; });
          onNotify?.(true, res.message);
        },
        onRejected: (msg) => onNotify?.(false, msg),
      });
      return;
    }
    if (!cancelWarehouseTransfer) return;
    mut.runConfirmedMutation({
      mutate: () => cancelWarehouseTransfer({
        transferId: action.transfer.id,
        reason: action.reason || undefined,
      }),
      onConfirmed: (res) => {
        setConfirmState(null);
        setCancelReasonById((prev) => { const next = { ...prev }; delete next[action.transfer.id]; return next; });
        onNotify?.(true, res.message);
      },
      onRejected: (msg) => onNotify?.(false, msg),
    });
  };

  const validateReceiveQr = (rawQr: string) => {
    if (!scanTarget) return { valid: false, errorMessage: 'Dokumen transfer tidak aktif.', failureKind: 'error' as const };
    const norm = normalizeQrPayload(rawQr);
    const matchSj = norm === normalizeQrPayload(scanTarget.sjNumber);
    const matchItem = scanTarget.items.some(
      (it) => norm === normalizeQrPayload(it.code) || Boolean(it.unitQrs?.some((u) => norm === normalizeQrPayload(u))),
    );
    if (!matchSj && !matchItem) {
      return {
        valid: false,
        errorMessage: `QR ${norm} tidak cocok dengan ${scanTarget.sjNumber} maupun item kiriman.`,
        failureKind: 'wrong_item' as const,
      };
    }
    return { valid: true, label: matchSj ? `SJ ${scanTarget.sjNumber}` : `Item ${norm}` };
  };

  const keepDialogsAlive = Boolean(confirmState || scanTarget || historyOpen);
  if (store && !isMultiWarehouseEnabled(store.companySettings)) return null;
  if (actorSites.length === 0 && accessibleTransfers.length === 0 && !keepDialogsAlive) {
    return null;
  }

  const fmtCount = (n: number): string => (unitLabel ? `${formatQty(n)} ${unitLabel}` : formatQty(n));
  const showAllPill = !currentUser || isWarehouseUnrestrictedActor(currentUser) || actorSites.length > 1;
  const pills = [
    ...(showAllPill ? [{ id: 'ALL', label: 'Semua Gudang', count: totalCount }] : []),
    ...actorSites.map((s) => ({ id: s.id, label: s.name, count: countByWarehouseId?.[s.id] })),
  ];
  const canShowTransfer = Boolean(canWrite && activeSites.length >= 2 && onOpenTransfer);

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 rounded-2xl border border-alora-border bg-white px-2.5 py-2.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:py-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center" role="group" aria-label="Filter lokasi gudang">
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-alora-muted">
            <MapPin className="h-3.5 w-3.5 text-alora-gold-ink" aria-hidden="true" />
            <span>Lokasi:</span>
          </span>
          <HorizontalScrollSlider ariaLabel="Daftar lokasi gudang" activeKey={selectedWarehouseId} fadeBg="white" className="min-w-0 flex-1" chevronHideClass="sm:hidden" trackClassName="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible">
            {pills.map((pill) => {
              const active = selectedWarehouseId === pill.id;
              return (
                <button key={pill.id} type="button" aria-pressed={active} data-active={active ? 'true' : undefined} onClick={() => onSelectWarehouse(pill.id)} className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-semibold tabular-nums ${active ? 'border-alora-navy bg-alora-navy text-white' : 'border-alora-border-strong bg-white text-[#14171A] hover:bg-alora-linen'}`}>
                  <span>{pill.label}</span>
                  {pill.count !== undefined ? (
                    <span className={`rounded-md px-1.5 py-0.5 text-xs ${active ? 'bg-white/15 text-white' : 'bg-alora-linen text-[#334155]'}`}>{fmtCount(pill.count)}</span>
                  ) : null}
                </button>
              );
            })}
          </HorizontalScrollSlider>
        </div>

        <div className={canShowTransfer ? 'grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:shrink-0 sm:items-center sm:gap-2' : 'flex w-full sm:w-auto sm:shrink-0'}>
          <button type="button" onClick={() => setHistoryOpen(true)} className="inline-flex min-h-11 min-w-0 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-semibold tabular-nums text-[#14171A] hover:border-alora-navy hover:bg-alora-linen sm:w-auto sm:shrink-0 sm:px-3 sm:text-xs">
            <History className="h-3.5 w-3.5 shrink-0 text-alora-navy" aria-hidden="true" />
            <OverflowMarqueeText text={`Riwayat & SJ Transfer (${accessibleTransfers.length})`} />
          </button>
          {canShowTransfer && onOpenTransfer ? (
            <button type="button" onClick={onOpenTransfer} className="inline-flex min-h-11 min-w-0 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-gold/70 bg-alora-gold-muted px-2 py-2 text-[0.6875rem] font-semibold text-[#5C3A16] hover:bg-white sm:w-auto sm:shrink-0 sm:px-3.5 sm:text-xs">
              <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
              <OverflowMarqueeText text="Transfer Antar Gudang" />
            </button>
          ) : null}
        </div>
      </div>

      {inTransitTransfers.length > 0 ? (
        <div className="rounded-2xl border border-alora-warning-border border-l-[3px] border-l-alora-warning bg-alora-warning-soft p-3.5 shadow-2xs sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 shrink-0 text-alora-warning" aria-hidden="true" />
              <span className="font-display text-sm font-bold text-alora-warning-ink tabular-nums">
                Kiriman Antar Gudang Dalam Perjalanan ({inTransitTransfers.length})
              </span>
            </div>
            <StatusBadge label="Menunggu Konfirmasi Terima" tone="warning" size="sm" />
          </div>
          <div className="mt-3 space-y-2">
            {inTransitTransfers.map((trf) => {
              const fromName = getWarehouseNameById(trf.fromWarehouseId, warehouses);
              const toName = getWarehouseNameById(trf.toWarehouseId, warehouses);
              const totalItemQty = trf.items.reduce((s, it) => s + it.qty, 0);
              const primaryUnit = trf.items[0]?.unit ?? 'unit';
              const canReceive = canWrite && Boolean(receiveWarehouseTransfer)
                && (!currentUser || canActorAccessWarehouse(currentUser, trf.toWarehouseId, warehouses));
              const canCancel = canWrite && Boolean(cancelWarehouseTransfer)
                && (!currentUser || canActorAccessWarehouse(currentUser, trf.fromWarehouseId, warehouses));

              return (
                <div key={trf.id} className="flex flex-col gap-2.5 rounded-xl border border-alora-warning-border/80 bg-white p-2.5 sm:p-3">
                  <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 space-y-0.5 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="alora-code-mono font-bold tracking-wide text-[#14171A]">{trf.sjNumber}</span>
                        <span className="font-semibold text-alora-navy">{fromName} → {toName}</span>
                        <StatusBadge label={`${trf.items.length} item (${formatQty(totalItemQty)} ${primaryUnit})`} tone="gold" size="sm" />
                      </div>
                      {trf.notes ? <div className="text-[#334155]">Catatan: {trf.notes}</div> : null}
                    </div>
                    <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:w-auto lg:shrink-0">
                      {canReceive && assetKind !== 'accessory' ? (
                        <MarqueeTextInput id={`trf-receive-rack-${trf.id}`} name={`targetRack_${trf.id}`} type="text" autoComplete="off" aria-label={`Rak tujuan untuk ${trf.sjNumber}`} value={rackByTransferId[trf.id] ?? ''} onChange={(e) => setRackByTransferId((prev) => ({ ...prev, [trf.id]: e.target.value.toUpperCase() }))} placeholder="Rak tujuan (opsional)" wrapperClassName="w-full sm:w-44" className="min-h-11 w-full rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-xs uppercase text-[#14171A] focus:border-alora-navy focus:outline-none" />
                      ) : null}
                      {onPrintTransfer || canReceive ? (
                        <div className="alora-odd-last-full grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-2">
                          {onPrintTransfer ? (
                            <button type="button" onClick={() => onPrintTransfer(trf)} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-2 py-1.5 text-[0.6875rem] font-semibold text-[#14171A] hover:border-alora-navy sm:px-3 sm:text-xs">
                              <Printer className="h-3.5 w-3.5 shrink-0 text-alora-navy" aria-hidden="true" />
                              <OverflowMarqueeText text="Cetak SJ A4" />
                            </button>
                          ) : null}
                          {canReceive ? (
                            <>
                              <button type="button" disabled={mut.isSubmitting} onClick={() => { primeScanAudio(); setScanTarget(trf); }} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-alora-navy bg-white px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-navy hover:bg-alora-linen disabled:opacity-50 sm:px-3 sm:text-xs">
                                <QrCode className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <OverflowMarqueeText text="Scan QR Terima" />
                              </button>
                              <button type="button" disabled={mut.isSubmitting} onClick={() => { mut.clearSubmitError(); setConfirmState({ kind: 'receive', transfer: trf, targetRack: rackByTransferId[trf.id]?.trim().toUpperCase() || undefined }); }} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-alora-navy px-2 py-1.5 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-50 sm:px-3 sm:text-xs">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-alora-gold-light" aria-hidden="true" />
                                <OverflowMarqueeText text="Terima Kiriman" />
                              </button>
                            </>
                          ) : null}
                        </div>
                      ) : null}
                      {canCancel ? (
                        <div className="flex w-full flex-col gap-1.5 sm:w-auto sm:flex-row sm:items-center sm:gap-2">
                          <MarqueeTextInput id={`trf-cancel-reason-${trf.id}`} name={`cancelReason_${trf.id}`} type="text" autoComplete="off" aria-label={`Alasan pembatalan ${trf.sjNumber}`} value={cancelReasonById[trf.id] ?? ''} onChange={(e) => setCancelReasonById((p) => ({ ...p, [trf.id]: e.target.value }))} placeholder="Alasan batal (opsional)" wrapperClassName="w-full sm:w-44" className="min-h-11 w-full rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none" />
                          <button type="button" disabled={mut.isSubmitting} onClick={() => { mut.clearSubmitError(); setConfirmState({ kind: 'cancel', transfer: trf, reason: cancelReasonById[trf.id]?.trim() || undefined }); }} className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-alora-danger-border bg-alora-danger-soft px-3 py-1.5 text-xs font-semibold text-alora-danger-ink hover:bg-white disabled:opacity-50 sm:w-auto">
                            <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>Batalkan Transfer</span>
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <ScannerModal
        open={scanTarget !== null}
        title={scanTarget ? `Scan QR Terima ${scanTarget.sjNumber}` : 'Scan QR Terima Transfer'}
        subtitle="Scan QR Surat Jalan (SJ-TRF-...) atau salah satu QR barang kiriman."
        mode="single"
        successTone="scan_in"
        validateCode={validateReceiveQr}
        isSubmitting={mut.isSubmitting}
        submitError={mut.submitError}
        onClearSubmitError={mut.clearSubmitError}
        onCommitBatch={(codes) => {
          if (!scanTarget || codes.length === 0) return;
          const qr = codes[0];
          playScanTone('scan_in');
          const trf = scanTarget;
          setScanTarget(null);
          mut.clearSubmitError();
          setConfirmState({
            kind: 'receive',
            transfer: trf,
            scannedQr: qr,
            targetRack: rackByTransferId[trf.id]?.trim().toUpperCase() || undefined,
          });
        }}
        onClose={() => { mut.clearSubmitError(); setScanTarget(null); }}
      />

      <ConfirmDialog
        open={confirmState !== null}
        variant={confirmState?.kind === 'cancel' ? 'danger' : 'navy'}
        title={
          confirmState?.kind === 'cancel'
            ? `Batalkan Transfer ${confirmState.transfer.sjNumber}?`
            : `Konfirmasi Terima ${confirmState?.transfer.sjNumber ?? ''}?`
        }
        description={
          confirmState?.kind === 'cancel'
            ? 'Stok akan dikembalikan sepenuhnya ke gudang asal dan dokumen ditandai Dibatalkan.'
            : 'Stok akan dipindahkan dari status Dalam Perjalanan menjadi stok tersedia di gudang tujuan.'
        }
        confirmLabel={confirmState?.kind === 'cancel' ? 'Ya, Batalkan Transfer' : 'Konfirmasi Terima'}
        details={confirmState ? [
          { label: 'No. SJ', value: confirmState.transfer.sjNumber },
          {
            label: 'Rute',
            value: `${getWarehouseNameById(confirmState.transfer.fromWarehouseId, warehouses)} → ${getWarehouseNameById(confirmState.transfer.toWarehouseId, warehouses)}`,
          },
          {
            label: 'Barang & Jumlah',
            value: confirmState.transfer.items.map((it) => `${it.label} (${formatQty(it.qty, it.unit)})`).join(', '),
          },
          ...(confirmState.kind === 'receive' && confirmState.scannedQr ? [{ label: 'QR Terverifikasi', value: confirmState.scannedQr }] : []),
          ...(confirmState.kind === 'receive' && confirmState.targetRack ? [{ label: 'Rak Tujuan', value: confirmState.targetRack }] : []),
          ...(confirmState.kind === 'cancel' && confirmState.reason ? [{ label: 'Alasan Batal', value: confirmState.reason }] : []),
        ] : undefined}
        isSubmitting={mut.isSubmitting}
        errorMessage={mut.submitError}
        onConfirm={handleConfirmAction}
        onCancel={() => {
          if (mut.isSubmitting) return;
          mut.clearSubmitError();
          setConfirmState(null);
        }}
      />

      <WarehouseTransferHistoryDrawer
        open={historyOpen}
        assetKind={assetKind}
        selectedWarehouseId={selectedWarehouseId}
        onClose={() => setHistoryOpen(false)}
        onPrintTransfer={onPrintTransfer}
        onNotify={onNotify}
      />
    </div>
  );
};
