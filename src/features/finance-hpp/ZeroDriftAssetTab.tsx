import React, { useState } from 'react';
import { Banknote, CheckCircle2, Printer, Recycle, Scale, Wallet, Wrench } from 'lucide-react';
import { MetricCard, StatusBadge } from '../../components/shared';
import { getReconciledAssetDisplayBuckets } from '../../domain/valuationEngine';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import {
  isMultiWarehouseEnabled,
  type ActionResult,
  FabricMotif,
  FabricRoll,
  FabricType,
  FactoryValuationReport,
  InventoryItem,
  SuratJalanRetur,
  UserProfile,
  WasteLog,
} from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';
import { DefectiveRollRemovalCard } from './DefectiveRollRemovalCard';
import { PendingAccessoryPricePanel } from './PendingAccessoryPricePanel';
import { PendingRollPriceAndPrintPanel, type AssetDisplayRow } from './PendingRollPriceAndPrintPanel';
import { WarehouseAssetBreakdownCard } from './WarehouseAssetBreakdownCard';

interface ZeroDriftAssetTabProps {
  report: FactoryValuationReport;
  fabricRolls: FabricRoll[];
  fabricMotifs: FabricMotif[];
  fabricTypes?: FabricType[];
  suratJalanReturs?: SuratJalanRetur[];
  inventoryItems: InventoryItem[];
  wasteLogs: WasteLog[];
  currentUser: UserProfile;
  pendingRollRevealSeq?: number;
  pendingAccRevealSeq?: number;
  onSettleRollPrice: (rollIds: string[], pricePerYardRp: number) => ActionResult;
  onCorrectRollPrice: (params: { rollIds: string[]; newPricePerYardRp: number; reason?: string }) => ActionResult;
  onSetInventoryItemPrice?: (params: { itemId: string; unitPriceRp: number; reason?: string; applyToPendingOnly?: boolean }) => ActionResult<InventoryItem>;
  onFeedback: (res: ActionResult<unknown>) => void;
}

export const ZeroDriftAssetTab: React.FC<ZeroDriftAssetTabProps> = ({
  report, fabricRolls, fabricMotifs, fabricTypes, suratJalanReturs, inventoryItems, wasteLogs,
  currentUser, pendingRollRevealSeq = 0, pendingAccRevealSeq = 0,
  onSettleRollPrice, onCorrectRollPrice, onSetInventoryItemPrice, onFeedback,
}) => {
  const store = useOptionalAloraStore();
  const enablePayroll = store ? Boolean(store.companySettings.enablePayrollModule) : true;
  const enableMultiWh = store ? isMultiWarehouseEnabled(store.companySettings) : true;
  const [printOpen, setPrintOpen] = useState(false);

  const absDriftRp = Math.abs(report.conservationDriftExactRp);
  const isBalanced = absDriftRp < 0.01;
  const formattedDriftRp =
    absDriftRp >= 1 ? formatRp(Math.round(absDriftRp), currentUser) : `Rp ${absDriftRp.toFixed(2)}`;
  const display = getReconciledAssetDisplayBuckets(report);

  const readyRolls = fabricRolls.filter(
    (r) =>
      r.status === 'in_stock' ||
      r.status === 'pending_scan_in' ||
      r.status === 'menunggu_kembali_rak' ||
      r.status === 'ditahan_meja_gelar' ||
      r.status === 'in_transit_warehouse'
  );
  const readyYards = readyRolls.reduce((s, r) => s + r.yardInitial, 0);

  const storedWasteKg = wasteLogs
    .filter((w) => w.status === 'stored')
    .reduce((s, w) => s + w.weightKg, 0);
  const soldWasteKg = wasteLogs
    .filter((w) => w.status === 'sold')
    .reduce((s, w) => s + w.weightKg, 0);

  const totalOnHandAndClaimRp = display.totalFactoryAssetRp;

  const assetRows: AssetDisplayRow[] = [
    {
      bucket: 'Kain Ready di Rak & Area Terima',
      physicalNote: `${readyRolls.length} roll (${formatQty(readyYards, 'yd')})`,
      amountRp: display.rawFabricInStockRp,
      category: 'Persediaan Kain',
    },
    {
      bucket: 'Aksesoris, Kemasan & Sparepart',
      physicalNote: `${inventoryItems.length} item aktif`,
      amountRp: display.accessoriesInStockRp,
      category: 'Bahan Pembantu',
    },
    {
      bucket: 'WIP Lantai & Transit Uap / Retur',
      physicalNote: `Lantai ${formatRp(display.preQcWipRp)} • Transit ${formatRp(display.postQcTransitRp)}`,
      amountRp: display.wipAssetRp,
      category: 'Dalam Proses',
    },
    {
      bucket: 'Barang Jadi Siap Jual (Grade A & B)',
      physicalNote: `Grade A ${formatRp(display.fgReadyGradeARp)} • Grade B ${formatRp(display.fgReadyGradeBRp)}`,
      amountRp: display.fgAssetRp,
      category: 'Barang Jadi',
    },
    {
      bucket: 'HPP Pesanan Terkirim Bersih',
      physicalNote: 'Otomatis disesuaikan saat ada retur pelanggan',
      amountRp: display.shippedCogsRp,
      category: 'Beban Pokok Terjual',
    },
  ];

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-alora-border bg-alora-linen px-4 py-4 sm:px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-alora-gold/40 bg-alora-gold-muted text-alora-gold-ink">
              <Scale className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="alora-type-subheading">
                  Rekonsiliasi Valuasi Persediaan &amp; HPP Produksi
                </h2>
                <StatusBadge
                  label={
                    isBalanced
                      ? 'Buku Besar Seimbang: Selisih Rp 0'
                      : `Selisih: ${formatRp(report.conservationDriftExactRp, currentUser)}`
                  }
                  tone={isBalanced ? 'success' : 'danger'}
                />
              </div>
              <p
                role={isBalanced ? undefined : 'alert'}
                className={`alora-type-caption mt-0.5 ${isBalanced ? '' : 'font-semibold text-alora-danger-ink'}`}
              >
                {isBalanced
                  ? 'Seluruh kain keluar SPK, aksesoris seri, dan upah lolos QC tercatat seimbang hingga barang terkirim.'
                  : `Terdapat selisih rekonsiliasi sebesar ${formattedDriftRp}. Periksa mutasi kain, aksesoris, atau upah.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPrintOpen(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
          >
            <Printer className="h-3.5 w-3.5 text-alora-gold-light" />
            Cetak Laporan A4 / PDF
          </button>
        </div>

        <div className="space-y-5 p-4 sm:p-5">
          {/* Two-Sided Cost Balance */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-alora-border bg-alora-linen p-4">
              <div className="flex items-center justify-between border-b border-alora-border pb-2.5">
                <span className="text-xs font-bold tracking-[0.01em] text-alora-muted">
                  Total Biaya Bersih Masuk ke SPK
                </span>
                <span className="font-display text-sm font-bold tabular-nums text-[#14171A]">
                  {formatRp(display.totalSpkInputsRp, currentUser)}
                </span>
              </div>
              <dl className="mt-3 space-y-2 text-xs">
                <div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-alora-muted">1. Kain Bersih Masuk SPK</dt>
                    <dd className="font-medium tabular-nums text-[#14171A]">
                      {formatRp(display.inNetKainRp, currentUser)}
                    </dd>
                  </div>
                  {display.removedDefectiveKainRp > 0 && (
                    <div className="mt-0.5 text-xs tabular-nums text-[#526071]">
                      Keluar {formatRp(display.inGrossKainRp, currentUser)} − Cacat dikeluarkan{' '}
                      {formatRp(display.removedDefectiveKainRp, currentUser)}
                    </div>
                  )}
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-alora-muted">2. Pemakaian Aksesoris Bersih SPK</dt>
                  <dd className="font-medium tabular-nums text-[#14171A]">
                    {formatRp(display.inNetAccRp, currentUser)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-alora-muted">3. Upah Borongan Lolos QC</dt>
                  <dd className="font-medium tabular-nums text-[#14171A]">
                    {formatRp(display.inLaborRp, currentUser)}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-alora-border bg-alora-linen p-4">
              <div className="flex items-center justify-between border-b border-alora-border pb-2.5">
                <span className="text-xs font-bold tracking-[0.01em] text-alora-muted">
                  Total Posisi Persediaan &amp; HPP SPK
                </span>
                <span className={`font-display text-sm font-bold tabular-nums ${isBalanced ? 'text-alora-success-ink' : 'text-alora-danger-ink'}`}>
                  {formatRp(display.totalSpkAccountedRp, currentUser)}
                </span>
              </div>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-alora-muted">1. Barang Dalam Proses (WIP &amp; Transit)</dt>
                  <dd className="font-medium tabular-nums text-[#14171A]">
                    {formatRp(display.wipAssetRp, currentUser)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-alora-muted">2. Barang Jadi Siap Jual (Grade A &amp; B)</dt>
                  <dd className="font-medium tabular-nums text-[#14171A]">
                    {formatRp(display.fgAssetRp, currentUser)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-alora-muted">3. HPP Pesanan Terkirim Bersih</dt>
                  <dd className="font-medium tabular-nums text-[#14171A]">
                    {formatRp(display.shippedCogsRp, currentUser)}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Mobile Asset Cards */}
          <div className="space-y-2.5 lg:hidden">
            <div className="alora-odd-last-full grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {assetRows.map((row) => (
              <div
                key={row.bucket}
                className="min-w-0 rounded-xl border border-alora-border bg-alora-linen p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-bold text-[#14171A]">{row.bucket}</span>
                  <span className="shrink-0 rounded bg-white px-2 py-0.5 text-xs font-semibold text-[#334155]">
                    {row.category}
                  </span>
                </div>
                <div className="mt-1 text-xs tabular-nums text-[#334155]">
                  {row.physicalNote}
                </div>
                <div className="mt-2 text-sm font-bold tabular-nums text-alora-navy">
                  {formatRp(row.amountRp, currentUser)}
                </div>
              </div>
            ))}
            </div>
            <div className="rounded-xl border border-alora-gold/45 bg-alora-navy p-4 text-white">
              <div className="text-xs font-medium text-[#E6DEC8]">
                Total Persediaan Aktif di Dalam Pabrik
              </div>
              <div className="mt-1 font-display text-lg font-bold tabular-nums text-alora-gold-light">
                {formatRp(totalOnHandAndClaimRp, currentUser)}
              </div>
            </div>
          </div>

          {/* Desktop Asset Table */}
          <div className="hidden overflow-x-auto rounded-xl border border-alora-border lg:block">
            <table className="w-full border-collapse text-left alora-type-table tabular-nums">
              <thead>
                <tr className="border-b border-alora-gold/30 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                  <th className="px-4 py-3">Pos Persediaan &amp; Beban Pokok</th>
                  <th className="px-4 py-3">Kelompok</th>
                  <th className="px-4 py-3">Rincian Fisik</th>
                  <th className="px-4 py-3 text-right">Nilai Valuasi (Rp)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-alora-border bg-white">
                {assetRows.map((row) => (
                  <tr key={row.bucket} className="transition-colors duration-150 hover:bg-alora-linen">
                    <td className="px-4 py-3 font-semibold text-[#14171A]">{row.bucket}</td>
                    <td className="px-4 py-3 text-[#334155]">{row.category}</td>
                    <td className="px-4 py-3 text-xs tabular-nums text-[#334155]">
                      {row.physicalNote}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-[#14171A]">
                      {formatRp(row.amountRp, currentUser)}
                    </td>
                  </tr>
                ))}
                <tr className="border-t-2 border-alora-border-strong bg-alora-linen font-bold">
                  <td className="px-4 py-3 text-[#14171A]" colSpan={3}>
                    Total Nilai Persediaan Aktif di Dalam Pabrik (di luar HPP Terkirim)
                  </td>
                  <td className="px-4 py-3 text-right font-display text-sm tabular-nums text-alora-navy">
                    {formatRp(totalOnHandAndClaimRp, currentUser)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {enableMultiWh ? (
        <WarehouseAssetBreakdownCard
          report={report}
          currentUser={currentUser}
          fabricRolls={fabricRolls}
          inventoryItems={inventoryItems}
        />
      ) : null}

      <DefectiveRollRemovalCard
        events={report.removedDefectiveRollEvents}
        totalRemovedRp={report.removedDefectiveRollsRp}
        currentUser={currentUser}
      />

      <div className="alora-stagger alora-odd-last-full grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-6 lg:gap-4">
        <MetricCard
          label="Kebutuhan Umum Lantai"
          value={formatRp(report.unallocatedFloorSuppliesRp, currentUser)}
          sublabel="Jarum, oli & perlengkapan rutin"
          accent="neutral"
          icon={<Wrench className="h-4 w-4" />}
          className="lg:col-span-2"
        />
        <MetricCard
          label="Penjualan Perca / Majun"
          value={formatRp(report.wasteMajunSoldRevenueRp, currentUser)}
          sublabel={`Terjual ${formatQty(soldWasteKg, 'kg')} • Sisa ${formatQty(storedWasteKg, 'kg')}`}
          accent="emerald"
          icon={<Recycle className="h-4 w-4" />}
          className="lg:col-span-2"
        />
        <MetricCard
          label="Uang Masuk Refund Supplier"
          value={formatRp(report.supplierRefundReceivedRp, currentUser)}
          sublabel="Kas masuk pengembalian dana retur"
          accent={report.supplierRefundReceivedRp > 0 ? 'emerald' : 'neutral'}
          icon={<Banknote className="h-4 w-4" />}
          className="lg:col-span-2"
        />
        {enablePayroll ? (
          <>
            <MetricCard
              label="Upah QC Belum Dibayar"
              value={formatRp(report.unpaidPayrollLiabilityRp, currentUser)}
              sublabel="Siap direkap pada menu Payroll"
              accent={report.unpaidPayrollLiabilityRp > 0 ? 'gold' : 'neutral'}
              icon={<Wallet className="h-4 w-4" />}
              className="lg:col-span-3"
            />
            <MetricCard
              label="Upah QC Sudah Lunas"
              value={formatRp(report.paidPayrollDisbursedRp, currentUser)}
              sublabel="Terkunci pada riwayat pembayaran"
              accent="navy"
              icon={<CheckCircle2 className="h-4 w-4" />}
              className="col-span-2 lg:col-span-3"
            />
          </>
        ) : null}
      </div>

      <PendingRollPriceAndPrintPanel
        report={report}
        assetRows={assetRows}
        totalOnHandAndClaimRp={totalOnHandAndClaimRp}
        isBalanced={isBalanced}
        fabricRolls={fabricRolls}
        fabricMotifs={fabricMotifs}
        fabricTypes={fabricTypes}
        suratJalanReturs={suratJalanReturs}
        currentUser={currentUser}
        pendingRollRevealSeq={pendingRollRevealSeq}
        printOpen={printOpen}
        onClosePrint={() => setPrintOpen(false)}
        onSettleRollPrice={onSettleRollPrice}
        onCorrectRollPrice={onCorrectRollPrice}
        onFeedback={onFeedback}
      />

      {onSetInventoryItemPrice ? (
        <PendingAccessoryPricePanel
          inventoryItems={inventoryItems}
          currentUser={currentUser}
          revealSeq={pendingAccRevealSeq}
          onSetInventoryItemPrice={onSetInventoryItemPrice}
          onFeedback={onFeedback}
        />
      ) : null}
    </div>
  );
};
