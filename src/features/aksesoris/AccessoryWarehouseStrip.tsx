import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, CheckCircle2, MapPin, Truck } from 'lucide-react';
import { ConfirmDialog, StatusBadge } from '../../components/shared';
import {
  getWarehouseNameById,
  normalizeInventoryStockByWarehouse,
  resolveDefaultWarehouseId,
  SEED_WAREHOUSES,
} from '../../data/seedWarehouses';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import type {
  ActionResult,
  InventoryItem,
  WarehouseSite,
  WarehouseTransferRecord,
} from '../../types';
import { formatQty } from '../../utils/formatters';

export interface WarehouseStockChipEntry {
  warehouseId: string;
  name: string;
  qty: number;
}

export function buildAccessoryWarehouseBreakdown(
  item: Pick<InventoryItem, 'currentStock' | 'stockByWarehouse' | 'inTransitQty'>,
  warehouses?: readonly WarehouseSite[],
): { entries: WarehouseStockChipEntry[]; inTransitQty: number } {
  const pool = warehouses && warehouses.length > 0 ? warehouses : SEED_WAREHOUSES;
  const defaultWhId = resolveDefaultWarehouseId(pool);
  const stockMap = normalizeInventoryStockByWarehouse(item, defaultWhId);
  const entries: WarehouseStockChipEntry[] = [];
  const seen = new Set<string>();

  for (const wh of pool) {
    const qty = stockMap[wh.id] ?? 0;
    if (qty > 0) {
      entries.push({ warehouseId: wh.id, name: wh.name, qty });
      seen.add(wh.id);
    }
  }
  for (const [whId, qty] of Object.entries(stockMap)) {
    if (seen.has(whId) || qty <= 0) continue;
    entries.push({ warehouseId: whId, name: getWarehouseNameById(whId, pool), qty });
  }
  const inTransitQty = Math.min(
    Math.max(0, item.currentStock),
    Math.max(0, item.inTransitQty ?? 0),
  );
  return { entries, inTransitQty };
}

export const AccessoryWarehouseStockChips: React.FC<{
  item: Pick<InventoryItem, 'currentStock' | 'stockByWarehouse' | 'inTransitQty' | 'unit'>;
  warehouses?: readonly WarehouseSite[];
  highlightWarehouseId?: string;
  compact?: boolean;
}> = ({ item, warehouses, highlightWarehouseId, compact = false }) => {
  const { entries, inTransitQty } = useMemo(
    () => buildAccessoryWarehouseBreakdown(item, warehouses),
    [item, warehouses],
  );
  if (entries.length === 0 && inTransitQty <= 0) return null;

  return (
    <div className={`flex flex-wrap items-center gap-1 ${compact ? 'mt-1' : 'mt-1.5'}`}>
      {entries.map((entry) => {
        const isHighlighted =
          Boolean(highlightWarehouseId) &&
          highlightWarehouseId !== 'ALL' &&
          entry.warehouseId === highlightWarehouseId;
        return (
          <span
            key={entry.warehouseId}
            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium tabular-nums ${
              isHighlighted
                ? 'border-alora-navy bg-alora-navy text-white'
                : 'border-alora-border bg-alora-linen text-[#14171A]'
            }`}
          >
            <span>{entry.name}:</span>
            <span className="font-semibold">{entry.qty.toLocaleString('id-ID')}</span>
          </span>
        );
      })}
      {inTransitQty > 0 ? (
        <span className="inline-flex items-center gap-1 rounded-md border border-alora-warning-border bg-alora-warning-soft px-1.5 py-0.5 text-xs font-semibold tabular-nums text-alora-warning-ink">
          <Truck className="h-3 w-3 shrink-0" />
          <span>Transit: {formatQty(inTransitQty, item.unit)}</span>
        </span>
      ) : null}
    </div>
  );
};

interface AccessoryWarehouseFilterBarProps {
  warehouses: readonly WarehouseSite[];
  inventoryItems: readonly InventoryItem[];
  selectedWarehouseId: string;
  onSelectWarehouse: (warehouseId: string) => void;
  canWrite: boolean;
  onOpenTransfer: () => void;
}

export const AccessoryWarehouseFilterBar: React.FC<AccessoryWarehouseFilterBarProps> = ({
  warehouses,
  inventoryItems,
  selectedWarehouseId,
  onSelectWarehouse,
  canWrite,
  onOpenTransfer,
}) => {
  const activeAccWarehouses = useMemo(
    () => warehouses.filter((w) => w.isActive && w.supportsAccessories),
    [warehouses],
  );
  const defaultWhId = useMemo(() => resolveDefaultWarehouseId(warehouses), [warehouses]);

  const skuCountByWh = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of inventoryItems) {
      const map = normalizeInventoryStockByWarehouse(item, defaultWhId);
      for (const [whId, qty] of Object.entries(map)) {
        if (qty > 0) counts.set(whId, (counts.get(whId) ?? 0) + 1);
      }
    }
    return counts;
  }, [inventoryItems, defaultWhId]);

  if (activeAccWarehouses.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-alora-border bg-white px-4 py-3 shadow-2xs">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter lokasi gudang aksesoris">
        <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold text-alora-muted">
          <MapPin className="h-3.5 w-3.5 text-alora-navy" />
          <span>Lokasi Gudang:</span>
        </span>
        <button
          type="button"
          aria-pressed={selectedWarehouseId === 'ALL'}
          onClick={() => onSelectWarehouse('ALL')}
          className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
            selectedWarehouseId === 'ALL'
              ? 'border-alora-navy bg-alora-navy text-white'
              : 'border-alora-border-strong bg-alora-linen text-[#14171A] hover:border-alora-navy hover:bg-white'
          }`}
        >
          <span>Semua Gudang</span>
          <span className="tabular-nums opacity-85">({inventoryItems.length})</span>
        </button>
        {activeAccWarehouses.map((wh) => {
          const active = selectedWarehouseId === wh.id;
          const count = skuCountByWh.get(wh.id) ?? 0;
          return (
            <button
              key={wh.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectWarehouse(wh.id)}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? 'border-alora-navy bg-alora-navy text-white'
                  : 'border-alora-border-strong bg-alora-linen text-[#14171A] hover:border-alora-navy hover:bg-white'
              }`}
            >
              <span>{wh.name}</span>
              <span className="tabular-nums opacity-85">({count})</span>
            </button>
          );
        })}
      </div>

      {canWrite && activeAccWarehouses.length >= 2 ? (
        <button
          type="button"
          onClick={onOpenTransfer}
          className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-xl border border-alora-gold/60 bg-alora-gold-muted px-3.5 py-2 text-xs font-semibold text-alora-gold-ink hover:border-alora-navy"
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          <span>Transfer Antar Gudang</span>
        </button>
      ) : null}
    </div>
  );
};

interface IncomingAccessoryTransfersBannerProps {
  transfers: readonly WarehouseTransferRecord[];
  warehouses: readonly WarehouseSite[];
  selectedWarehouseId: string;
  canWrite: boolean;
  onReceiveTransfer: (params: { transferId: string }) => ActionResult<WarehouseTransferRecord>;
  afterServerConfirm?: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
  onNotify: (ok: boolean, text: string) => void;
}

export const IncomingAccessoryTransfersBanner: React.FC<IncomingAccessoryTransfersBannerProps> = ({
  transfers,
  warehouses,
  selectedWarehouseId,
  canWrite,
  onReceiveTransfer,
  afterServerConfirm,
  onNotify,
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(afterServerConfirm);
  const [confirmTarget, setConfirmTarget] = useState<WarehouseTransferRecord | null>(null);

  const pendingTransfers = useMemo(
    () =>
      transfers.filter(
        (t) =>
          t.assetKind === 'accessory' &&
          t.status === 'in_transit' &&
          (selectedWarehouseId === 'ALL' ||
            t.toWarehouseId === selectedWarehouseId ||
            t.fromWarehouseId === selectedWarehouseId),
      ),
    [transfers, selectedWarehouseId],
  );

  if (pendingTransfers.length === 0) return null;

  const handleConfirmReceive = () => {
    if (!confirmTarget) return;
    runConfirmedMutation({
      mutate: () => onReceiveTransfer({ transferId: confirmTarget.id }),
      onConfirmed: (res) => {
        setConfirmTarget(null);
        onNotify(true, res.message);
      },
      onRejected: (message) => {
        onNotify(false, message);
      },
    });
  };

  return (
    <>
      <div className="rounded-2xl border border-alora-warning-border bg-alora-warning-soft p-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 shrink-0 text-alora-warning-ink" />
            <h3 className="font-display text-sm font-bold text-alora-warning-ink">
              Kiriman Aksesoris Dalam Perjalanan ({pendingTransfers.length})
            </h3>
          </div>
          <StatusBadge label="Menunggu Penerimaan Gudang Tujuan" tone="warning" size="sm" />
        </div>

        <div className="mt-3 space-y-2">
          {pendingTransfers.map((trf) => {
            const fromName = getWarehouseNameById(trf.fromWarehouseId, warehouses);
            const toName = getWarehouseNameById(trf.toWarehouseId, warehouses);
            const firstItem = trf.items[0];
            return (
              <div
                key={trf.id}
                className="flex flex-col gap-2.5 rounded-xl border border-alora-border bg-white px-3.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge label={trf.sjNumber} tone="gold" size="sm" />
                    <span className="font-semibold text-[#14171A]">
                      {firstItem ? `${firstItem.label} (${formatQty(firstItem.qty, firstItem.unit)})` : 'Aksesoris'}
                    </span>
                  </div>
                  <div className="text-xs text-alora-muted tabular-nums">
                    Dari <strong className="text-[#14171A]">{fromName}</strong> ke{' '}
                    <strong className="text-[#14171A]">{toName}</strong>
                    {trf.notes ? ` • ${trf.notes}` : ''}
                  </div>
                </div>

                {canWrite ? (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      clearSubmitError();
                      setConfirmTarget(trf);
                    }}
                    className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-alora-gold-light" />
                    <span>Terima Kiriman</span>
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      <ConfirmDialog
        open={confirmTarget !== null}
        title="Konfirmasi Terima Kiriman Aksesoris?"
        description="Stok akan dipindahkan dari status Dalam Perjalanan menjadi stok tersedia di gudang tujuan."
        confirmLabel="Terima Kiriman"
        details={
          confirmTarget
            ? [
                { label: 'Nomor SJ', value: confirmTarget.sjNumber },
                {
                  label: 'Rute Gudang',
                  value: `${getWarehouseNameById(confirmTarget.fromWarehouseId, warehouses)} -> ${getWarehouseNameById(confirmTarget.toWarehouseId, warehouses)}`,
                },
                {
                  label: 'Barang & Jumlah',
                  value: confirmTarget.items
                    .map((it) => `${it.label} (${formatQty(it.qty, it.unit)})`)
                    .join(', '),
                },
              ]
            : undefined
        }
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        onConfirm={handleConfirmReceive}
        onCancel={() => {
          if (isSubmitting) return;
          clearSubmitError();
          setConfirmTarget(null);
        }}
      />
    </>
  );
};
