import React, { useMemo } from 'react';
import { Building2, Truck } from 'lucide-react';
import { StatusBadge } from '../../components/shared';
import { SEED_WAREHOUSES } from '../../data/seedWarehouses';
import { computeWarehouseAssetBreakdown } from '../../domain/warehouseValuationSummary';
import type { AloraDataset } from '../../store/storeTypes';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type FabricRoll, type FactoryValuationReport, type InventoryItem, type UserProfile } from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';

export interface WarehouseAssetBreakdownCardProps {
  report: FactoryValuationReport;
  currentUser: UserProfile;
  dataset?: AloraDataset;
  fabricRolls?: FabricRoll[];
  inventoryItems?: InventoryItem[];
}

function buildFallbackDataset(fabricRolls: FabricRoll[], inventoryItems: InventoryItem[]): AloraDataset {
  return {
    users: [],
    companySettings: { id: 'fallback', companyName: 'Alora Garment', address: '', phone: '', enablePayrollModule: true, updatedAt: '' },
    warehouses: SEED_WAREHOUSES, warehouseTransfers: [], models: [], workers: [], fabricTypes: [], fabricMotifs: [],
    fabricRolls, suratJalanReturs: [], spks: [], spkMotifs: [], remnantPermakStocks: [], remnantPermakTxs: [],
    wasteLogs: [], sewingAssignments: [], buttoningAssignments: [], qcInProcessLogs: [], qcInspections: [],
    rejectRecords: [], steamEntries: [], fgBatches: [], fgUnits: [], outboundLogs: [], customerReturns: [],
    inventoryItems, inventoryTransactions: [], pieceRateLedger: [], payrollRuns: [], auditLogs: [],
  };
}

export const WarehouseAssetBreakdownCard: React.FC<WarehouseAssetBreakdownCardProps> = ({
  report, currentUser, dataset, fabricRolls = [], inventoryItems = [],
}) => {
  const optionalStore = useOptionalAloraStore();
  const effectiveDataset = useMemo(
    () => dataset ?? optionalStore ?? buildFallbackDataset(fabricRolls, inventoryItems),
    [dataset, optionalStore, fabricRolls, inventoryItems],
  );
  const breakdown = useMemo(() => computeWarehouseAssetBreakdown(effectiveDataset, report), [effectiveDataset, report]);
  const showWh = dataset || optionalStore ? isMultiWarehouseEnabled((dataset ?? optionalStore)!.companySettings) : true;
  if (optionalStore && !isMultiWarehouseEnabled(optionalStore.companySettings)) return null;
  const { inTransit } = breakdown;
  const hasTransit =
    inTransit.activeTransferCount > 0 || inTransit.totalInTransitRp > 0 ||
    inTransit.rawFabricRollCount > 0 || inTransit.fgPcs > 0 || inTransit.accessoryUnits > 0;
  const rp = (val: number) => formatRp(Math.round(val), currentUser);

  return (
    <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-alora-border bg-white text-alora-navy">
            <Building2 className="h-4 w-4" />
          </div>
          <div>
            <h3 className="alora-type-subheading">Sebaran Aset &amp; Stok per Lokasi Gudang</h3>
            <p className="alora-type-caption mt-0.5">
              {showWh
                ? 'Posisi kain roll, barang jadi siap jual, aksesoris, dan stok transit lintas gudang.'
                : 'Posisi kain roll, barang jadi siap jual, dan aksesoris di gudang.'}
            </p>
          </div>
        </div>
        <StatusBadge
          label={breakdown.reconcilesWithReport ? 'Terekonsiliasi Rp 0' : `Selisih ${rp(breakdown.reconciliationDriftRp)}`}
          tone={breakdown.reconcilesWithReport ? 'success' : 'danger'}
        />
      </div>

      {/* Mobile Cards */}
      <div className="alora-odd-last-full grid grid-cols-1 gap-2.5 p-3.5 pb-2.5 md:grid-cols-2 lg:hidden">
        {breakdown.sites.map((site) => (
          <div key={site.warehouseId} className="min-w-0 rounded-xl border border-alora-border bg-alora-linen p-3.5 text-xs tabular-nums">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-display text-sm font-bold text-[#14171A]">{site.warehouseName}</span>
                <StatusBadge label={site.warehouseCode} tone="neutral" size="sm" />
                {site.isDefault ? <StatusBadge label="Utama" tone="gold" size="sm" /> : null}
                {!site.isActive ? <StatusBadge label="Nonaktif" tone="warning" size="sm" /> : null}
              </div>
              <span className="font-display text-sm font-bold text-alora-navy">{rp(site.totalWarehouseAssetRp)}</span>
            </div>
            <dl className="mt-2.5 space-y-1.5 border-t border-alora-border pt-2">
              <div className="flex justify-between gap-2">
                <dt className="text-alora-muted">Kain Roll ({site.rawFabricRollCount} roll • {formatQty(site.rawFabricYards, 'yd')})</dt>
                <dd className="shrink-0 font-semibold text-[#14171A]">{rp(site.rawFabricRp)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-alora-muted">Barang Jadi ({site.fgReadyPcs} pcs • A:{site.fgReadyGradeAPcs} / B:{site.fgReadyGradeBPcs})</dt>
                <dd className="shrink-0 font-semibold text-[#14171A]">{rp(site.fgReadyRp)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-alora-muted">Aksesoris ({site.accessorySkuCount} SKU • {site.accessoryTotalUnits.toLocaleString('id-ID')} unit)</dt>
                <dd className="shrink-0 font-semibold text-[#14171A]">{rp(site.accessoryRp)}</dd>
              </div>
            </dl>
          </div>
        ))}
      </div>

      <div className="space-y-2.5 px-3.5 pb-3.5 lg:hidden">
        {hasTransit ? (
          <div className="min-w-0 rounded-xl border border-alora-warning-border bg-alora-warning-soft p-3.5 text-xs tabular-nums">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 font-display text-sm font-bold text-alora-warning-ink">
                <Truck className="h-4 w-4 shrink-0" />
                <span>Transit Antar Gudang ({inTransit.activeTransferCount} SJ)</span>
              </div>
              <span className="font-display text-sm font-bold text-alora-warning-ink">{rp(inTransit.totalInTransitRp)}</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-alora-warning-ink">
              <span>Kain: {inTransit.rawFabricRollCount} roll ({rp(inTransit.rawFabricRp)})</span>
              <span>FG: {inTransit.fgPcs} pcs ({rp(inTransit.fgRp)})</span>
              <span>Aksesoris: {inTransit.accessoryUnits.toLocaleString('id-ID')} unit ({rp(inTransit.accessoryRp)})</span>
            </div>
          </div>
        ) : null}

        <div className="flex items-center justify-between rounded-xl border border-alora-border-strong bg-alora-linen px-3.5 py-2.5 text-xs font-bold tabular-nums">
          <span className="text-[#14171A]">Total Aset Gudang &amp; Transit</span>
          <span className="font-display text-sm text-alora-navy">{rp(breakdown.totalWarehouseAndTransitAssetsRp)}</span>
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full border-collapse text-left alora-type-table tabular-nums">
          <thead>
            <tr className="border-b border-alora-gold/30 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
              <th className="px-4 py-3">Lokasi Gudang</th>
              <th className="px-4 py-3 text-right">Kain Roll</th>
              <th className="px-4 py-3 text-right">Barang Jadi (FG)</th>
              <th className="px-4 py-3 text-right">Aksesoris &amp; Part</th>
              <th className="px-4 py-3 text-right">Total Aset (Rp)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-alora-border bg-white">
            {breakdown.sites.map((site) => (
              <tr key={site.warehouseId} className="hover:bg-alora-linen">
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[#14171A]">{site.warehouseName}</span>
                    <StatusBadge label={site.warehouseCode} tone="neutral" size="sm" />
                    {site.isDefault ? <StatusBadge label="Utama" tone="gold" size="sm" /> : null}
                    {!site.isActive ? <StatusBadge label="Nonaktif" tone="warning" size="sm" /> : null}
                  </div>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="font-semibold text-[#14171A]">{rp(site.rawFabricRp)}</div>
                  <div className="text-xs text-alora-muted">{site.rawFabricRollCount} roll • {formatQty(site.rawFabricYards, 'yd')}</div>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="font-semibold text-[#14171A]">{rp(site.fgReadyRp)}</div>
                  <div className="text-xs text-alora-muted">{site.fgReadyPcs} pcs (A:{site.fgReadyGradeAPcs} / B:{site.fgReadyGradeBPcs})</div>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="font-semibold text-[#14171A]">{rp(site.accessoryRp)}</div>
                  <div className="text-xs text-alora-muted">{site.accessorySkuCount} SKU • {site.accessoryTotalUnits.toLocaleString('id-ID')} unit</div>
                </td>
                <td className="px-4 py-3 text-right font-bold text-alora-navy">{rp(site.totalWarehouseAssetRp)}</td>
              </tr>
            ))}

            {hasTransit ? (
              <tr className="bg-alora-warning-soft">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5 font-semibold text-alora-warning-ink">
                    <Truck className="h-3.5 w-3.5 shrink-0" />
                    <span>Transit Antar Gudang</span>
                    <StatusBadge label={`${inTransit.activeTransferCount} Aktif`} tone="warning" size="sm" />
                  </div>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="font-semibold text-alora-warning-ink">{rp(inTransit.rawFabricRp)}</div>
                  <div className="text-xs text-alora-warning-ink">{inTransit.rawFabricRollCount} roll • {formatQty(inTransit.rawFabricYards, 'yd')}</div>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="font-semibold text-alora-warning-ink">{rp(inTransit.fgRp)}</div>
                  <div className="text-xs text-alora-warning-ink">{inTransit.fgPcs} pcs ({inTransit.fgBatchCount} batch)</div>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="font-semibold text-alora-warning-ink">{rp(inTransit.accessoryRp)}</div>
                  <div className="text-xs text-alora-warning-ink">{inTransit.accessoryItemCount} SKU • {inTransit.accessoryUnits.toLocaleString('id-ID')} unit</div>
                </td>
                <td className="px-4 py-3 text-right font-bold text-alora-warning-ink">{rp(inTransit.totalInTransitRp)}</td>
              </tr>
            ) : null}

            <tr className="border-t-2 border-alora-border-strong bg-alora-linen font-bold">
              <td className="px-4 py-3 text-[#14171A]" colSpan={4}>Total Aset Tersimpan per Gudang &amp; Dalam Perjalanan</td>
              <td className="px-4 py-3 text-right font-display text-sm text-alora-navy">{rp(breakdown.totalWarehouseAndTransitAssetsRp)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
};
