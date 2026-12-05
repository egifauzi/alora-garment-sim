import React, { useState } from 'react';
import { Printer, Scale } from 'lucide-react';
import { MetricCard, StatusBadge } from '../../components/shared';
import type {
  ActionResult,
  FabricMotif,
  FabricRoll,
  FactoryValuationReport,
  InventoryItem,
  UserProfile,
  WasteLog,
} from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';
import {
  PendingRollPriceAndPrintPanel,
  type AssetDisplayRow,
} from './PendingRollPriceAndPrintPanel';

interface ZeroDriftAssetTabProps {
  report: FactoryValuationReport;
  fabricRolls: FabricRoll[];
  fabricMotifs: FabricMotif[];
  inventoryItems: InventoryItem[];
  wasteLogs: WasteLog[];
  currentUser: UserProfile;
  onSettleRollPrice: (rollIds: string[], pricePerYardRp: number) => ActionResult;
  onFeedback: (res: ActionResult<unknown>) => void;
}

function reconcileRoundedBuckets(exactValues: number[], exactTotal: number): number[] {
  const rounded = exactValues.map((v) => Math.round(v));
  const targetTotal = Math.round(exactTotal);
  const currentSum = rounded.reduce((s, v) => s + v, 0);
  const diff = targetTotal - currentSum;
  if (diff !== 0 && rounded.length > 0) {
    let maxIdx = 0;
    for (let i = 1; i < rounded.length; i++) {
      if (Math.abs(exactValues[i]) > Math.abs(exactValues[maxIdx])) {
        maxIdx = i;
      }
    }
    rounded[maxIdx] += diff;
  }
  return rounded;
}

export const ZeroDriftAssetTab: React.FC<ZeroDriftAssetTabProps> = ({
  report,
  fabricRolls,
  fabricMotifs,
  inventoryItems,
  wasteLogs,
  currentUser,
  onSettleRollPrice,
  onFeedback,
}) => {
  const [printOpen, setPrintOpen] = useState(false);

  const isBalanced = Math.abs(report.conservationDriftExactRp) < 0.01;

  const [inGrossKain, inNetAcc, inLabor] = reconcileRoundedBuckets(
    [
      report.grossFabricIssuedToSpkRp,
      report.netAllocatedSpkAccessoriesRp,
      report.totalEarnedPieceRateLaborRp,
    ],
    report.totalSpkInputsExactRp
  );

  const [outQuarantine, outPreQc, outTransit, outFgA, outFgB, outShippedCogs] =
    reconcileRoundedBuckets(
      [
        report.quarantineAndSupplierClaimRp,
        report.preQcWipRp,
        report.postQcTransitAndReturnRp,
        report.fgReadyGradeARp,
        report.fgReadyGradeBRp,
        report.netShippedCogsRp,
      ],
      report.totalSpkAccountedExactRp
    );

  const readyRolls = fabricRolls.filter(
    (r) => r.status === 'in_stock' || r.status === 'pending_scan_in'
  );
  const readyYards = readyRolls.reduce((s, r) => s + r.yardInitial, 0);
  const claimRolls = fabricRolls.filter((r) => r.yardReturned > 0);
  const claimYards = claimRolls.reduce((s, r) => s + r.yardReturned, 0);

  const storedWasteKg = wasteLogs
    .filter((w) => w.status === 'stored')
    .reduce((s, w) => s + w.weightKg, 0);
  const soldWasteKg = wasteLogs
    .filter((w) => w.status === 'sold')
    .reduce((s, w) => s + w.weightKg, 0);

  const totalOnHandAndClaimRp =
    Math.round(report.rawFabricInStockRp) +
    Math.round(report.accessoriesInStockRp) +
    outQuarantine +
    outPreQc +
    outTransit +
    outFgA +
    outFgB;

  const assetRows: AssetDisplayRow[] = [
    {
      bucket: 'Kain Ready di Rak & Area Terima',
      physicalNote: `${readyRolls.length} roll (${formatQty(readyYards, 'yd')})`,
      amountRp: Math.round(report.rawFabricInStockRp),
      category: 'Persediaan Kain',
    },
    {
      bucket: 'Kain Karantina / Klaim Retur Supplier',
      physicalNote: `${claimRolls.length} roll klaim (${formatQty(claimYards, 'yd')})`,
      amountRp: outQuarantine,
      category: 'Klaim Supplier',
    },
    {
      bucket: 'Aksesoris, Kemasan & Sparepart',
      physicalNote: `${inventoryItems.length} item aktif`,
      amountRp: Math.round(report.accessoriesInStockRp),
      category: 'Bahan Pembantu',
    },
    {
      bucket: 'WIP Lantai & Transit Uap / Retur',
      physicalNote: `Lantai ${formatRp(outPreQc)} • Transit ${formatRp(outTransit)}`,
      amountRp: outPreQc + outTransit,
      category: 'Dalam Proses',
    },
    {
      bucket: 'Barang Jadi Siap Jual (Grade A & B)',
      physicalNote: `Grade A ${formatRp(outFgA)} • Grade B ${formatRp(outFgB)}`,
      amountRp: outFgA + outFgB,
      category: 'Barang Jadi',
    },
    {
      bucket: 'HPP Pesanan Terkirim Bersih',
      physicalNote: 'Otomatis disesuaikan saat ada retur pelanggan',
      amountRp: outShippedCogs,
      category: 'Beban Pokok Terjual',
    },
  ];

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-alora-border bg-alora-linen px-4 py-4 sm:px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-alora-gold/40 bg-alora-gold-muted text-[#7A562D]">
              <Scale className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm font-bold text-[#14171A] sm:text-base">
                  Rekonsiliasi Valuasi Persediaan &amp; HPP Produksi
                </h2>
                <StatusBadge
                  label={
                    isBalanced
                      ? 'Buku Besar Seimbang: Selisih Rp 0'
                      : `Selisih: ${formatRp(report.conservationDriftExactRp)}`
                  }
                  tone={isBalanced ? 'success' : 'danger'}
                  mono
                />
              </div>
              <p className="mt-0.5 text-xs text-[#5A6065]">
                Seluruh kain keluar SPK, aksesoris seri, dan upah lolos QC tercatat seimbang hingga barang terkirim.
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
                <span className="text-xs font-bold uppercase tracking-wider text-[#474D52]">
                  Total Biaya Masuk ke SPK
                </span>
                <span className="font-mono text-sm font-bold tabular-nums text-alora-navy">
                  {formatRp(report.totalSpkInputsExactRp, currentUser)}
                </span>
              </div>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#5A6065]">1. Kain Keluar ke SPK</dt>
                  <dd className="font-mono font-medium tabular-nums text-[#14171A]">
                    {formatRp(inGrossKain, currentUser)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#5A6065]">2. Pemakaian Aksesoris Bersih SPK</dt>
                  <dd className="font-mono font-medium tabular-nums text-[#14171A]">
                    {formatRp(inNetAcc, currentUser)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#5A6065]">3. Upah Borongan Lolos QC</dt>
                  <dd className="font-mono font-medium tabular-nums text-[#14171A]">
                    {formatRp(inLabor, currentUser)}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-alora-border bg-alora-linen p-4">
              <div className="flex items-center justify-between border-b border-alora-border pb-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#474D52]">
                  Total Posisi Persediaan &amp; HPP SPK
                </span>
                <span className="font-mono text-sm font-bold tabular-nums text-emerald-800">
                  {formatRp(report.totalSpkAccountedExactRp, currentUser)}
                </span>
              </div>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#5A6065]">1. Klaim Retur Kain Cacat</dt>
                  <dd className="font-mono font-medium tabular-nums text-[#14171A]">
                    {formatRp(outQuarantine, currentUser)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#5A6065]">2. Barang Dalam Proses (WIP &amp; Transit)</dt>
                  <dd className="font-mono font-medium tabular-nums text-[#14171A]">
                    {formatRp(outPreQc + outTransit, currentUser)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#5A6065]">3. Barang Jadi Siap Jual &amp; HPP Terkirim</dt>
                  <dd className="font-mono font-medium tabular-nums text-[#14171A]">
                    {formatRp(outFgA + outFgB + outShippedCogs, currentUser)}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Mobile Asset Cards */}
          <div className="space-y-2.5 md:hidden">
            {assetRows.map((row) => (
              <div
                key={row.bucket}
                className="rounded-xl border border-alora-border bg-alora-linen/60 p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-bold text-[#14171A]">{row.bucket}</span>
                  <span className="shrink-0 rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-[#5A6065]">
                    {row.category}
                  </span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-[#5A6065]">
                  {row.physicalNote}
                </div>
                <div className="mt-2 font-mono text-sm font-bold tabular-nums text-alora-navy">
                  {formatRp(row.amountRp, currentUser)}
                </div>
              </div>
            ))}
            <div className="rounded-xl border border-alora-gold/45 bg-alora-navy p-4 text-white">
              <div className="text-xs font-medium text-slate-300">
                Total Persediaan Aktif di Pabrik &amp; Klaim Supplier
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-alora-gold-light">
                {formatRp(totalOnHandAndClaimRp, currentUser)}
              </div>
            </div>
          </div>

          {/* Desktop Asset Table */}
          <div className="hidden overflow-x-auto rounded-xl border border-alora-border md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-alora-gold/30 bg-alora-navy text-[11px] font-semibold uppercase tracking-wider text-white">
                  <th className="px-4 py-3">Pos Persediaan &amp; Beban Pokok</th>
                  <th className="px-4 py-3">Kelompok</th>
                  <th className="px-4 py-3">Rincian Fisik</th>
                  <th className="px-4 py-3 text-right">Nilai Valuasi (Rp)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-alora-border bg-white">
                {assetRows.map((row) => (
                  <tr key={row.bucket} className="hover:bg-alora-linen/50">
                    <td className="px-4 py-3 font-semibold text-[#14171A]">{row.bucket}</td>
                    <td className="px-4 py-3 text-[#5A6065]">{row.category}</td>
                    <td className="px-4 py-3 font-mono text-[11px] tabular-nums text-[#5A6065]">
                      {row.physicalNote}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#14171A]">
                      {formatRp(row.amountRp, currentUser)}
                    </td>
                  </tr>
                ))}
                <tr className="border-t-2 border-alora-border-strong bg-alora-linen font-bold">
                  <td className="px-4 py-3 text-[#14171A]" colSpan={3}>
                    Total Nilai Persediaan Aktif di Dalam Pabrik &amp; Klaim Supplier (di luar HPP Terkirim)
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm tabular-nums text-alora-navy">
                    {formatRp(totalOnHandAndClaimRp, currentUser)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Kebutuhan Umum Lantai"
          value={formatRp(report.unallocatedFloorSuppliesRp, currentUser)}
          sublabel="Jarum, oli & perlengkapan rutin"
          accent="slate"
        />
        <MetricCard
          label="Penjualan Perca / Majun"
          value={formatRp(report.wasteMajunSoldRevenueRp, currentUser)}
          sublabel={`Terjual ${formatQty(soldWasteKg, 'kg')} • Sisa ${formatQty(storedWasteKg, 'kg')}`}
          accent="emerald"
        />
        <MetricCard
          label="Upah QC Belum Dibayar"
          value={formatRp(report.unpaidPayrollLiabilityRp, currentUser)}
          sublabel="Siap direkap pada menu Payroll"
          accent={report.unpaidPayrollLiabilityRp > 0 ? 'gold' : 'slate'}
        />
        <MetricCard
          label="Upah QC Sudah Lunas"
          value={formatRp(report.paidPayrollDisbursedRp, currentUser)}
          sublabel="Terkunci pada riwayat pembayaran"
          accent="navy"
        />
      </div>

      <PendingRollPriceAndPrintPanel
        report={report}
        assetRows={assetRows}
        totalOnHandAndClaimRp={totalOnHandAndClaimRp}
        isBalanced={isBalanced}
        fabricRolls={fabricRolls}
        fabricMotifs={fabricMotifs}
        currentUser={currentUser}
        printOpen={printOpen}
        onClosePrint={() => setPrintOpen(false)}
        onSettleRollPrice={onSettleRollPrice}
        onFeedback={onFeedback}
      />
    </div>
  );
};
