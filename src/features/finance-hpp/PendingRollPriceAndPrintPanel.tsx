import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileCheck2 } from 'lucide-react';
import { ConfirmDialog, EmptyState, EntityThumbnail, NumericInput, PrintA4Modal, StatusBadge } from '../../components/shared';
import type {
  ActionResult,
  FabricMotif,
  FabricRoll,
  FactoryValuationReport,
  UserProfile,
} from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';

export interface AssetDisplayRow {
  bucket: string;
  physicalNote: string;
  amountRp: number;
  category: string;
}

interface PendingRollPriceAndPrintPanelProps {
  report: FactoryValuationReport;
  assetRows: AssetDisplayRow[];
  totalOnHandAndClaimRp: number;
  isBalanced: boolean;
  fabricRolls: FabricRoll[];
  fabricMotifs: FabricMotif[];
  currentUser: UserProfile;
  printOpen: boolean;
  onClosePrint: () => void;
  onSettleRollPrice: (rollIds: string[], pricePerYardRp: number) => ActionResult;
  onFeedback: (res: ActionResult<unknown>) => void;
}

export const PendingRollPriceAndPrintPanel: React.FC<PendingRollPriceAndPrintPanelProps> = ({
  report,
  assetRows,
  totalOnHandAndClaimRp,
  isBalanced,
  fabricRolls,
  fabricMotifs,
  currentUser,
  printOpen,
  onClosePrint,
  onSettleRollPrice,
  onFeedback,
}) => {
  const [priceInputs, setPriceInputs] = useState<Record<string, string>>({});
  const [pendingSettlement, setPendingSettlement] = useState<{
    groupKey: string;
    label: string;
    rollIds: string[];
    pricePerYardRp: number;
  } | null>(null);

  const motifMap = useMemo(
    () => new Map(fabricMotifs.map((m) => [m.id, m])),
    [fabricMotifs]
  );

  const pendingFinanceGroups = useMemo(() => {
    const pending = fabricRolls.filter((r) => r.priceStatus === 'pending_finance');
    const grouped = new Map<
      string,
      { key: string; motif?: FabricMotif; motifLabel: string; supplierName: string; rolls: FabricRoll[] }
    >();
    for (const r of pending) {
      const m = motifMap.get(r.motifId);
      const key = `${r.motifId}__${r.supplierName}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.rolls.push(r);
      } else {
        grouped.set(key, {
          key,
          motif: m,
          motifLabel: m ? `${m.motifCode} — ${m.motifName} (${m.colorVariant})` : r.motifId,
          supplierName: r.supplierName,
          rolls: [r],
        });
      }
    }
    return Array.from(grouped.values());
  }, [fabricRolls, motifMap]);

  useEffect(() => {
    if (
      pendingSettlement &&
      !pendingFinanceGroups.some((g) => g.key === pendingSettlement.groupKey)
    ) {
      setPendingSettlement(null);
    }
  }, [pendingFinanceGroups, pendingSettlement]);

  const handleConfirmSettlePrice = () => {
    if (!pendingSettlement) return;
    const res = onSettleRollPrice(
      pendingSettlement.rollIds,
      pendingSettlement.pricePerYardRp
    );
    onFeedback(res);
    setPendingSettlement(null);
  };

  return (
    <>
      <section
        id="alora-pending-roll-price"
        className="scroll-mt-24 overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <FileCheck2 className="h-4 w-4 text-alora-navy" />
            <div>
              <h3 className="alora-type-subheading">
                Konfirmasi Harga Faktur Kain Supplier
              </h3>
              <p className="alora-type-caption mt-0.5">
                Lengkapi harga per yard bagi kiriman kain yang masuk sebelum nota tagihan tiba.
              </p>
            </div>
          </div>
          <StatusBadge
            label={
              pendingFinanceGroups.length > 0
                ? `${pendingFinanceGroups.length} Kiriman Menunggu`
                : 'Semua Terkonfirmasi'
            }
            tone={pendingFinanceGroups.length > 0 ? 'warning' : 'success'}
            mono
          />
        </div>

        <div className="p-4 sm:p-5">
          {pendingFinanceGroups.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5 text-alora-success" />}
              title="Semua Harga Faktur Terkonfirmasi"
              description="Seluruh roll kain di gudang telah memiliki harga faktur resmi."
            />
          ) : (
            <div className="divide-y divide-alora-border">
              {pendingFinanceGroups.map((grp) => {
                const totalYards = grp.rolls.reduce((s, r) => s + r.yardInitial, 0);
                const rawVal = priceInputs[grp.key] ?? '';

                return (
                  <div
                    key={grp.key}
                    className="flex flex-col gap-3 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <EntityThumbnail
                        src={grp.motif?.photoUrl}
                        alt={grp.motif?.motifName ?? grp.motifLabel}
                        fallbackCode={grp.motif?.motifCode}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-[#14171A]">{grp.motifLabel}</div>
                        <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#334155]">
                          Supplier: {grp.supplierName} • {grp.rolls.length} roll (
                          {formatQty(totalYards, 'yd')})
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <NumericInput
                        value={rawVal === '' ? null : Number(rawVal)}
                        allowEmpty
                        min={1}
                        placeholder="Harga / Yard (Rp)"
                        ariaLabel={`Harga faktur per yard Rp untuk ${grp.motifLabel}`}
                        onChange={(next) =>
                          setPriceInputs((prev) => ({ ...prev, [grp.key]: String(next) }))
                        }
                        onChangeNullable={(next) =>
                          setPriceInputs((prev) => ({
                            ...prev,
                            [grp.key]: next === null ? '' : String(next),
                          }))
                        }
                        className="w-full sm:w-44"
                        inputClassName="rounded-xl bg-white px-3.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const parsed = Number(rawVal);
                          if (!Number.isFinite(parsed) || parsed <= 0) {
                            onFeedback({
                              ok: false,
                              message: 'Masukkan harga faktur per yard lebih dari Rp 0.',
                            });
                            return;
                          }
                          setPendingSettlement({
                            groupKey: grp.key,
                            label: grp.motifLabel,
                            rollIds: grp.rolls.map((r) => r.id),
                            pricePerYardRp: parsed,
                          });
                        }}
                        className="min-h-11 shrink-0 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
                      >
                        Simpan Harga Faktur
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={pendingSettlement !== null}
        title="Simpan Harga Faktur Kain?"
        description="Harga per yard ini akan langsung diterapkan pada nilai stok kain dan perhitungan HPP seri terkait."
        confirmLabel="Simpan Harga"
        details={
          pendingSettlement
            ? [
                { label: 'Motif Kain', value: pendingSettlement.label },
                { label: 'Jumlah Roll', value: `${pendingSettlement.rollIds.length} Roll` },
                {
                  label: 'Harga / Yard',
                  value: formatRp(pendingSettlement.pricePerYardRp, currentUser),
                },
              ]
            : undefined
        }
        onConfirm={handleConfirmSettlePrice}
        onCancel={() => setPendingSettlement(null)}
      />

      <PrintA4Modal
        open={printOpen}
        documentTitle="Laporan Valuasi Persediaan & HPP Pabrik"
        documentCode={`VAL-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`}
        subtitle="Rekonsiliasi Nilai Persediaan & Beban Pokok Produksi"
        signatures={[
          { roleTitle: 'Disusun Oleh (Admin Finance)' },
          { roleTitle: 'Diperiksa Oleh' },
          { roleTitle: 'Disetujui Oleh (Owner)', personName: 'Pak Salas' },
        ]}
        onClose={onClosePrint}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between border border-black px-3 py-2 text-xs font-semibold">
            <span>Status Keseimbangan Buku Besar SPK:</span>
            <span className="font-mono">
              {isBalanced
                ? 'SEIMBANG PENUH (SELISIH RP 0)'
                : `SELISIH: ${formatRp(report.conservationDriftExactRp)}`}
            </span>
          </div>

          <table className="w-full border-collapse border border-black text-xs">
            <thead>
              <tr className="border-b border-black bg-slate-100">
                <th className="border-r border-black px-2.5 py-1.5 text-left">Pos Persediaan</th>
                <th className="border-r border-black px-2.5 py-1.5 text-left">Rincian Fisik</th>
                <th className="px-2.5 py-1.5 text-right">Nilai (Rp)</th>
              </tr>
            </thead>
            <tbody>
              {assetRows.map((r) => (
                <tr key={r.bucket} className="border-b border-slate-300">
                  <td className="border-r border-black px-2.5 py-1.5 font-medium">{r.bucket}</td>
                  <td className="border-r border-black px-2.5 py-1.5 font-mono text-[11px]">
                    {r.physicalNote}
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-mono tabular-nums">
                    {formatRp(r.amountRp)}
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-black font-bold">
                <td className="border-r border-black px-2.5 py-2" colSpan={2}>
                  Total Nilai Persediaan Aktif di Pabrik &amp; Klaim Supplier
                </td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                  {formatRp(totalOnHandAndClaimRp)}
                </td>
              </tr>
            </tbody>
          </table>

          <div className="grid grid-cols-2 gap-3 text-[11px]">
            <div className="border border-black p-2.5">
              <div className="font-bold uppercase">Pos Operasional Non-SPK</div>
              <div className="mt-1 flex justify-between">
                <span>Kebutuhan Umum Lantai:</span>
                <span className="font-mono">{formatRp(report.unallocatedFloorSuppliesRp)}</span>
              </div>
              <div className="flex justify-between">
                <span>Penjualan Waste / Majun:</span>
                <span className="font-mono">{formatRp(report.wasteMajunSoldRevenueRp)}</span>
              </div>
            </div>
            <div className="border border-black p-2.5">
              <div className="font-bold uppercase">Rekap Upah Borongan</div>
              <div className="mt-1 flex justify-between">
                <span>Upah QC Belum Dibayar:</span>
                <span className="font-mono">{formatRp(report.unpaidPayrollLiabilityRp)}</span>
              </div>
              <div className="flex justify-between">
                <span>Upah QC Sudah Dibayar:</span>
                <span className="font-mono">{formatRp(report.paidPayrollDisbursedRp)}</span>
              </div>
            </div>
          </div>
        </div>
      </PrintA4Modal>
    </>
  );
};
