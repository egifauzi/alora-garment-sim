import React from 'react';
import { PrintA4Modal } from '../../components/shared';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type {
  FabricMotif,
  FabricRoll,
  FabricType,
  FactoryValuationReport,
} from '../../types';
import { formatQty, formatRp, toWibDateKey } from '../../utils/formatters';

export interface AssetDisplayRow {
  bucket: string;
  physicalNote: string;
  amountRp: number;
  category: string;
}

export interface PendingRollPriceGroup {
  key: string;
  motif?: FabricMotif;
  motifLabel: string;
  supplierName: string;
  rolls: FabricRoll[];
}

export interface ConfirmedRollPriceGroup {
  key: string;
  motif?: FabricMotif;
  motifName: string;
  motifCode?: string;
  motifLabel: string;
  supplierName: string;
  pricePerYardRp: number;
  rolls: FabricRoll[];
  correctionNote?: string;
}

export function buildPendingFinanceGroups(
  fabricRolls: FabricRoll[],
  motifMap: Map<string, FabricMotif>
): PendingRollPriceGroup[] {
  const grouped = new Map<string, PendingRollPriceGroup>();
  for (const r of fabricRolls) {
    if (r.priceStatus !== 'pending_finance') continue;
    const m = motifMap.get(r.motifId);
    const key = `${r.motifId}__${r.supplierName}__${toWibDateKey(r.receivedAt)}__${r.receivedAt}`;
    const existing = grouped.get(key);
    if (existing) existing.rolls.push(r);
    else {
      grouped.set(key, {
        key,
        motif: m,
        supplierName: r.supplierName,
        rolls: [r],
        motifLabel: m ? `${m.motifCode} — ${m.motifName} (${m.colorVariant})` : r.motifId,
      });
    }
  }
  return Array.from(grouped.values());
}

export function buildConfirmedRollGroups(
  fabricRolls: FabricRoll[],
  motifMap: Map<string, FabricMotif>
): ConfirmedRollPriceGroup[] {
  const grouped = new Map<string, ConfirmedRollPriceGroup>();
  for (const r of fabricRolls) {
    if (r.priceStatus !== 'confirmed') continue;
    const m = motifMap.get(r.motifId);
    const key = `${r.motifId}__${r.supplierName}__${toWibDateKey(r.receivedAt)}__${r.pricePerYardRp}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.rolls.push(r);
      if (!existing.correctionNote && r.priceCorrectionNote) {
        existing.correctionNote = r.priceCorrectionNote;
      }
    } else {
      grouped.set(key, {
        key,
        motif: m,
        motifName: m?.motifName ?? r.motifId,
        motifCode: m?.motifCode,
        supplierName: r.supplierName,
        pricePerYardRp: r.pricePerYardRp,
        rolls: [r],
        motifLabel: m ? `${m.motifCode} — ${m.motifName} (${m.colorVariant})` : r.motifId,
        correctionNote: r.priceCorrectionNote,
      });
    }
  }
  return Array.from(grouped.values()).sort((a, b) =>
    b.rolls[0].receivedAt.localeCompare(a.rolls[0].receivedAt)
  );
}

export function filterRollPriceGroups<
  T extends { motif?: FabricMotif; motifLabel: string; supplierName: string; rolls: FabricRoll[] }
>(
  groups: T[],
  query: string,
  fabricTypeMap: Map<string, FabricType>,
  sjMap: Map<string, string>
): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return groups;
  return groups.filter((g) => {
    const ft = g.motif ? fabricTypeMap.get(g.motif.fabricTypeId) : undefined;
    return Boolean(
      g.supplierName.toLowerCase().includes(q) ||
        g.motifLabel.toLowerCase().includes(q) ||
        g.motif?.motifCode.toLowerCase().includes(q) ||
        g.motif?.motifName.toLowerCase().includes(q) ||
        g.motif?.colorVariant.toLowerCase().includes(q) ||
        ft?.name.toLowerCase().includes(q) ||
        ft?.code.toLowerCase().includes(q) ||
        g.rolls.some((r) => {
          const sjNo = r.sjReturId ? sjMap.get(r.sjReturId) ?? '' : '';
          return (
            r.qrCode.toLowerCase().includes(q) ||
            sjNo.toLowerCase().includes(q) ||
            (r.priceCorrectionNote ?? '').toLowerCase().includes(q)
          );
        })
    );
  });
}

export interface GrnPrintA4ModalProps {
  open: boolean;
  report: FactoryValuationReport;
  assetRows: AssetDisplayRow[];
  totalOnHandAndClaimRp: number;
  isBalanced: boolean;
  onClose: () => void;
}

export const GrnPrintA4Modal: React.FC<GrnPrintA4ModalProps> = ({
  open,
  report,
  assetRows,
  totalOnHandAndClaimRp,
  isBalanced,
  onClose,
}) => {
  const optionalStore = useOptionalAloraStore();
  if (!open) return null;

  const enablePayroll = optionalStore ? Boolean(optionalStore.companySettings.enablePayrollModule) : true;
  const currentUser = optionalStore?.currentUser ?? null;
  const users = optionalStore?.users ?? [];
  const preparerName =
    currentUser?.role === 'admin_finance'
      ? currentUser.fullName
      : users.find((u) => u.role === 'admin_finance' && u.isActive)?.fullName;
  const ownerName =
    users.find((u) => u.role === 'owner' && u.isActive)?.fullName ??
    users.find((u) => u.role === 'owner')?.fullName;

  return (
    <PrintA4Modal
      open={open}
      documentTitle="Laporan Valuasi Persediaan & HPP Pabrik"
      documentCode={`VAL-${toWibDateKey(new Date().toISOString()).replace(/-/g, '')}`}
      subtitle="Rekonsiliasi Nilai Persediaan & Beban Pokok Produksi"
      signatures={[
        { roleTitle: 'Disusun Oleh (Admin Finance)', personName: preparerName },
        { roleTitle: 'Diperiksa Oleh' },
        { roleTitle: 'Disetujui Oleh (Owner)', personName: ownerName },
      ]}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between border border-black px-3 py-2 text-xs font-semibold">
          <span>Status Keseimbangan Buku Besar SPK:</span>
          <span className="tabular-nums">
            {isBalanced
              ? 'COCOK (SELISIH RP 0)'
              : `SELISIH: ${formatRp(report.conservationDriftExactRp)}`}
          </span>
        </div>

        <table className="w-full border-collapse border border-black text-xs">
          <thead>
            <tr className="border-b border-black bg-alora-linen">
              <th className="border-r border-black px-2.5 py-1.5 text-left">Pos Persediaan</th>
              <th className="border-r border-black px-2.5 py-1.5 text-left">Rincian Fisik</th>
              <th className="px-2.5 py-1.5 text-right">Nilai (Rp)</th>
            </tr>
          </thead>
          <tbody>
            {assetRows.map((r) => (
              <tr key={r.bucket} className="border-b border-alora-border">
                <td className="border-r border-black px-2.5 py-1.5 font-medium">{r.bucket}</td>
                <td className="border-r border-black px-2.5 py-1.5 text-xs tabular-nums">
                  {r.physicalNote}
                </td>
                <td className="px-2.5 py-1.5 text-right tabular-nums">{formatRp(r.amountRp)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-black font-bold">
              <td className="border-r border-black px-2.5 py-2" colSpan={2}>
                Total Nilai Persediaan Aktif di Dalam Pabrik
              </td>
              <td className="px-2.5 py-2 text-right tabular-nums">
                {formatRp(totalOnHandAndClaimRp)}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="border border-black p-2.5 text-xs">
          <div className="flex items-center justify-between font-bold">
            <span>Catatan Pengeluaran Nilai Kain Cacat dari Buku (Non-Aset)</span>
            <span className="tabular-nums">Total: {formatRp(report.removedDefectiveRollsRp)}</span>
          </div>
          {report.removedDefectiveRollEvents.length === 0 ? (
            <div className="mt-1 text-alora-muted">Tidak ada pengeluaran kain cacat pada periode ini.</div>
          ) : (
            <table className="mt-2 w-full border-collapse border border-black text-xs tabular-nums">
              <thead>
                <tr className="border-b border-black bg-alora-linen text-left">
                  <th className="border-r border-black px-2 py-1">QR Roll</th>
                  <th className="border-r border-black px-2 py-1">Motif &amp; Supplier</th>
                  <th className="border-r border-black px-2 py-1">SPK</th>
                  <th className="border-r border-black px-2 py-1 text-right">Yard</th>
                  <th className="border-r border-black px-2 py-1 text-right">Nilai Dikeluarkan</th>
                  <th className="px-2 py-1">Alasan</th>
                </tr>
              </thead>
              <tbody>
                {report.removedDefectiveRollEvents.map((ev) => (
                  <tr key={ev.rollId} className="border-b border-alora-border">
                    <td className="border-r border-black px-2 py-1 font-semibold">{ev.qrCode}</td>
                    <td className="border-r border-black px-2 py-1">
                      {ev.motifName} ({ev.supplierName})
                    </td>
                    <td className="border-r border-black px-2 py-1">{ev.spkCode ?? '-'}</td>
                    <td className="border-r border-black px-2 py-1 text-right">
                      {formatQty(ev.yardRemoved, 'yd')}
                    </td>
                    <td className="border-r border-black px-2 py-1 text-right font-semibold">
                      {formatRp(ev.removedValueRp)}
                    </td>
                    <td className="px-2 py-1">{ev.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className={`grid gap-3 text-xs ${enablePayroll ? 'grid-cols-2' : 'grid-cols-1'}`}>
          <div className="border border-black p-2.5">
            <div className="font-bold uppercase">Pos Operasional Non-SPK</div>
            <div className="mt-1 flex justify-between">
              <span>Kebutuhan Umum Lantai:</span>
              <span className="tabular-nums">{formatRp(report.unallocatedFloorSuppliesRp)}</span>
            </div>
            <div className="flex justify-between">
              <span>Penjualan Waste / Majun:</span>
              <span className="tabular-nums">{formatRp(report.wasteMajunSoldRevenueRp)}</span>
            </div>
            <div className="flex justify-between">
              <span>Uang Masuk Refund Supplier:</span>
              <span className="tabular-nums">{formatRp(report.supplierRefundReceivedRp)}</span>
            </div>
          </div>
          {enablePayroll ? (
            <div className="border border-black p-2.5">
              <div className="font-bold uppercase">Rekap Upah Borongan</div>
              <div className="mt-1 flex justify-between">
                <span>Upah QC Belum Dibayar:</span>
                <span className="tabular-nums">{formatRp(report.unpaidPayrollLiabilityRp)}</span>
              </div>
              <div className="flex justify-between">
                <span>Upah QC Sudah Dibayar:</span>
                <span className="tabular-nums">{formatRp(report.paidPayrollDisbursedRp)}</span>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </PrintA4Modal>
  );
};
