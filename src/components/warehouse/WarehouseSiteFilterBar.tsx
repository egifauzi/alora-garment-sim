import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, CheckCircle2, MapPin, Printer, Truck } from 'lucide-react';
import { getWarehouseNameById } from '../../data/seedWarehouses';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type { WarehouseSite, WarehouseTransferAssetKind, WarehouseTransferRecord } from '../../types';
import { formatQty } from '../../utils/formatters';
import { MarqueeTextInput, StatusBadge } from '../shared';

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

const siteSupportsKind = (site: WarehouseSite, kind: WarehouseTransferAssetKind): boolean =>
  kind === 'fabric_roll' ? site.supportsRawFabric : kind === 'fg_batch' ? site.supportsFinishedGoods : site.supportsAccessories;

export const WarehouseSiteFilterBar: React.FC<WarehouseSiteFilterBarProps> = ({
  assetKind, selectedWarehouseId, onSelectWarehouse, countByWarehouseId, totalCount,
  unitLabel, canWrite = false, onOpenTransfer, onPrintTransfer, onNotify,
}) => {
  const store = useOptionalAloraStore();
  const warehouses = store?.warehouses ?? [];
  const warehouseTransfers = store?.warehouseTransfers ?? [];
  const receiveWarehouseTransfer = store?.receiveWarehouseTransfer;
  const receiveMut = useConfirmedMutation(store?.afterServerConfirm);
  const [rackByTransferId, setRackByTransferId] = useState<Record<string, string>>({});
  const [receivingId, setReceivingId] = useState<string | null>(null);

  const activeSites = useMemo(
    () => warehouses.filter((w) => w.isActive && siteSupportsKind(w, assetKind)),
    [warehouses, assetKind],
  );
  const inTransitTransfers = useMemo(
    () => warehouseTransfers.filter((t) => t.status === 'in_transit' && t.assetKind === assetKind),
    [warehouseTransfers, assetKind],
  );

  const handleReceive = (trf: WarehouseTransferRecord) => {
    if (!receiveWarehouseTransfer || receiveMut.isSubmitting) return;
    const rackInput = rackByTransferId[trf.id]?.trim().toUpperCase() || undefined;
    setReceivingId(trf.id);
    receiveMut.runConfirmedMutation({
      mutate: () => receiveWarehouseTransfer({ transferId: trf.id, targetRackLocation: rackInput }),
      onConfirmed: (res) => {
        setReceivingId(null);
        setRackByTransferId((prev) => { const next = { ...prev }; delete next[trf.id]; return next; });
        onNotify?.(true, res.message);
      },
      onRejected: (msg) => { setReceivingId(null); onNotify?.(false, msg); },
    });
  };

  if (activeSites.length === 0 && inTransitTransfers.length === 0) return null;
  const fmtCount = (n: number): string => (unitLabel ? `${formatQty(n)} ${unitLabel}` : formatQty(n));
  const pills = [{ id: 'ALL', label: 'Semua Gudang', count: totalCount }, ...activeSites.map((s) => ({ id: s.id, label: s.name, count: countByWarehouseId?.[s.id] }))];

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 rounded-2xl border border-alora-border bg-white px-4 py-3 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter lokasi gudang">
          <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-alora-muted">
            <MapPin className="h-3.5 w-3.5 text-alora-gold-ink" aria-hidden="true" />
            <span>Lokasi:</span>
          </span>
          {pills.map((pill) => {
            const active = selectedWarehouseId === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectWarehouse(pill.id)}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold tabular-nums ${active ? 'border-alora-navy bg-alora-navy text-white' : 'border-alora-border-strong bg-white text-[#14171A] hover:bg-alora-linen'}`}
              >
                <span>{pill.label}</span>
                {pill.count !== undefined ? (
                  <span className={`rounded-md px-1.5 py-0.5 text-xs ${active ? 'bg-white/15 text-white' : 'bg-alora-linen text-[#334155]'}`}>{fmtCount(pill.count)}</span>
                ) : null}
              </button>
            );
          })}
        </div>

        {canWrite && activeSites.length >= 2 && onOpenTransfer ? (
          <button
            type="button"
            onClick={onOpenTransfer}
            className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-gold/70 bg-alora-gold-muted px-3.5 py-2 text-xs font-semibold text-[#5C3A16] hover:bg-white"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />
            <span>Transfer Antar Gudang</span>
          </button>
        ) : null}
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
              const isBusyThis = receiveMut.isSubmitting && receivingId === trf.id;
              return (
                <div key={trf.id} className="flex flex-col gap-2.5 rounded-xl border border-alora-warning-border/80 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-0.5 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold tracking-wide text-[#14171A] tabular-nums">{trf.sjNumber}</span>
                      <span className="font-semibold text-alora-navy">{fromName} -&gt; {toName}</span>
                      <StatusBadge label={`${trf.items.length} item (${formatQty(totalItemQty)} ${primaryUnit})`} tone="gold" size="sm" />
                    </div>
                    {trf.notes ? <div className="text-[#334155]">Catatan: {trf.notes}</div> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    {canWrite && assetKind !== 'accessory' ? (
                      <MarqueeTextInput
                        id={`trf-receive-rack-${trf.id}`}
                        name={`targetRack_${trf.id}`}
                        type="text"
                        autoComplete="off"
                        aria-label={`Rak tujuan untuk ${trf.sjNumber}`}
                        value={rackByTransferId[trf.id] ?? ''}
                        onChange={(e) => setRackByTransferId((prev) => ({ ...prev, [trf.id]: e.target.value.toUpperCase() }))}
                        placeholder="Rak tujuan (opsional)"
                        wrapperClassName="w-40"
                        className="min-h-10 w-full rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-xs uppercase text-[#14171A] focus:border-alora-navy focus:outline-none"
                      />
                    ) : null}
                    {onPrintTransfer ? (
                      <button type="button" onClick={() => onPrintTransfer(trf)} className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-[#14171A] hover:border-alora-navy">
                        <Printer className="h-3.5 w-3.5 text-alora-navy" aria-hidden="true" />
                        <span>Cetak SJ A4</span>
                      </button>
                    ) : null}
                    {canWrite ? (
                      <button type="button" disabled={receiveMut.isSubmitting} onClick={() => handleReceive(trf)} className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-lg bg-alora-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-50">
                        <CheckCircle2 className="h-3.5 w-3.5 text-alora-gold-light" aria-hidden="true" />
                        <span>{isBusyThis ? 'Memproses...' : 'Terima Kiriman'}</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
};
