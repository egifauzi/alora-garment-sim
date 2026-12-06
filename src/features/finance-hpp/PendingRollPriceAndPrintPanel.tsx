import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Edit3, FileCheck2 } from 'lucide-react';
import { ConfirmDialog, EmptyState, EntityThumbnail, NumericInput, PrintA4Modal, StatusBadge } from '../../components/shared';
import type { ActionResult, FabricMotif, FabricRoll, FactoryValuationReport, UserProfile } from '../../types';
import { formatDateWib, formatQty, formatRp, toWibDateKey } from '../../utils/formatters';
import { RollPriceCorrectionModal, type RollPriceCorrectionTarget } from './RollPriceCorrectionModal';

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
  onCorrectRollPrice: (params: { rollIds: string[]; newPricePerYardRp: number; reason?: string }) => ActionResult;
  onFeedback: (res: ActionResult<unknown>) => void;
}

export const PendingRollPriceAndPrintPanel: React.FC<PendingRollPriceAndPrintPanelProps> = ({
  report, assetRows, totalOnHandAndClaimRp, isBalanced, fabricRolls, fabricMotifs,
  currentUser, printOpen, onClosePrint, onSettleRollPrice, onCorrectRollPrice, onFeedback,
}) => {
  const [priceInputs, setPriceInputs] = useState<Record<string, string>>({});
  const [showConfirmedList, setShowConfirmedList] = useState(true);
  const [correctionTarget, setCorrectionTarget] = useState<RollPriceCorrectionTarget | null>(null);
  const [pendingSettlement, setPendingSettlement] = useState<{
    groupKey: string;
    label: string;
    arrivalDateLabel: string;
    rollIds: string[];
    pricePerYardRp: number;
  } | null>(null);

  const motifMap = useMemo(() => new Map(fabricMotifs.map((m) => [m.id, m])), [fabricMotifs]);

  const pendingFinanceGroups = useMemo(() => {
    const grouped = new Map<
      string,
      { key: string; motif?: FabricMotif; motifLabel: string; supplierName: string; rolls: FabricRoll[] }
    >();
    for (const r of fabricRolls) {
      if (r.priceStatus !== 'pending_finance') continue;
      const m = motifMap.get(r.motifId);
      const key = `${r.motifId}__${r.supplierName}__${toWibDateKey(r.receivedAt)}`;
      const existing = grouped.get(key);
      if (existing) existing.rolls.push(r);
      else {
        grouped.set(key, {
          key, motif: m, supplierName: r.supplierName, rolls: [r],
          motifLabel: m ? `${m.motifCode} — ${m.motifName} (${m.colorVariant})` : r.motifId,
        });
      }
    }
    return Array.from(grouped.values());
  }, [fabricRolls, motifMap]);

  const confirmedGroups = useMemo(() => {
    const grouped = new Map<
      string,
      {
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
    >();
    for (const r of fabricRolls) {
      if (r.priceStatus !== 'confirmed') continue;
      const m = motifMap.get(r.motifId);
      const key = `${r.motifId}__${r.supplierName}__${toWibDateKey(r.receivedAt)}__${r.pricePerYardRp}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.rolls.push(r);
        if (!existing.correctionNote && r.priceCorrectionNote) existing.correctionNote = r.priceCorrectionNote;
      } else {
        grouped.set(key, {
          key, motif: m, motifName: m?.motifName ?? r.motifId, motifCode: m?.motifCode,
          supplierName: r.supplierName, pricePerYardRp: r.pricePerYardRp, rolls: [r],
          motifLabel: m ? `${m.motifCode} — ${m.motifName} (${m.colorVariant})` : r.motifId,
          correctionNote: r.priceCorrectionNote,
        });
      }
    }
    return Array.from(grouped.values()).sort((a, b) => b.rolls[0].receivedAt.localeCompare(a.rolls[0].receivedAt));
  }, [fabricRolls, motifMap]);

  useEffect(() => {
    if (pendingSettlement && !pendingFinanceGroups.some((g) => g.key === pendingSettlement.groupKey)) {
      setPendingSettlement(null);
    }
  }, [pendingFinanceGroups, pendingSettlement]);

  const handleConfirmSettlePrice = () => {
    if (!pendingSettlement) return;
    onFeedback(onSettleRollPrice(pendingSettlement.rollIds, pendingSettlement.pricePerYardRp));
    setPendingSettlement(null);
  };

  return (
    <>
      <section id="alora-pending-roll-price" className="scroll-mt-24 overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <FileCheck2 className="h-4 w-4 text-alora-navy" />
            <div>
              <h3 className="alora-type-subheading">Konfirmasi Harga Faktur Kain Supplier</h3>
              <p className="alora-type-caption mt-0.5">
                Lengkapi harga per yard bagi kiriman kain yang masuk sebelum nota tagihan tiba.
              </p>
            </div>
          </div>
          <StatusBadge
            label={pendingFinanceGroups.length > 0 ? `${pendingFinanceGroups.length} Kiriman Menunggu` : 'Semua Terkonfirmasi'}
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
                const arrivalDateLabel = formatDateWib(grp.rolls[0].receivedAt);
                const rawVal = priceInputs[grp.key] ?? '';
                return (
                  <div key={grp.key} className="flex flex-col gap-3 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <EntityThumbnail src={grp.motif?.photoUrl} alt={grp.motif?.motifName ?? grp.motifLabel} fallbackCode={grp.motif?.motifCode} size="sm" />
                      <div className="min-w-0">
                        <div className="font-semibold text-[#14171A]">{grp.motifLabel}</div>
                        <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#334155]">
                          Supplier: {grp.supplierName} • Tgl Masuk: {arrivalDateLabel} • {grp.rolls.length} roll ({formatQty(totalYards, 'yd')})
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <NumericInput
                        value={rawVal === '' ? null : Number(rawVal)}
                        allowEmpty formatThousands min={1}
                        placeholder="Harga / Yard (Rp)"
                        ariaLabel={`Harga faktur per yard Rp untuk ${grp.motifLabel}`}
                        onChange={(next) => setPriceInputs((prev) => ({ ...prev, [grp.key]: String(next) }))}
                        onChangeNullable={(next) => setPriceInputs((prev) => ({ ...prev, [grp.key]: next === null ? '' : String(next) }))}
                        className="w-full sm:w-44"
                        inputClassName="rounded-xl bg-white px-3.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const parsed = Number(rawVal);
                          if (!Number.isFinite(parsed) || parsed <= 0) {
                            onFeedback({ ok: false, message: 'Masukkan harga faktur per yard lebih dari Rp 0.' });
                            return;
                          }
                          setPendingSettlement({
                            groupKey: grp.key, label: grp.motifLabel, arrivalDateLabel,
                            rollIds: grp.rolls.map((r) => r.id), pricePerYardRp: parsed,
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

        {confirmedGroups.length > 0 && (
          <div className="border-t border-alora-border">
            <button
              type="button"
              aria-expanded={showConfirmedList}
              onClick={() => setShowConfirmedList((prev) => !prev)}
              className="flex min-h-11 w-full items-center justify-between gap-2 bg-alora-linen px-4 py-3 text-left transition-colors hover:bg-alora-stone sm:px-5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#14171A]">Koreksi Harga Faktur Terkonfirmasi</span>
                <StatusBadge label={`${confirmedGroups.length} Lot Kiriman`} tone="neutral" mono />
              </div>
              {showConfirmedList ? <ChevronUp className="h-4 w-4 text-[#334155]" /> : <ChevronDown className="h-4 w-4 text-[#334155]" />}
            </button>

            {showConfirmedList && (
              <div className="divide-y divide-alora-border px-4 py-1 sm:px-5">
                {confirmedGroups.map((grp) => {
                  const totalYards = grp.rolls.reduce((s, r) => s + r.yardInitial, 0);
                  const arrivalDateLabel = formatDateWib(grp.rolls[0].receivedAt);
                  return (
                    <div key={grp.key} className="flex flex-col gap-2.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <EntityThumbnail
                          size="sm"
                          src={grp.motif?.photoUrl}
                          alt={grp.motifName}
                          fallbackCode={grp.motifCode}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#14171A]">{grp.motifLabel}</div>
                          <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#334155]">
                            Supplier: {grp.supplierName} • Tgl Masuk: {arrivalDateLabel} • {grp.rolls.length} roll ({formatQty(totalYards, 'yd')})
                          </div>
                          {grp.correctionNote && (
                            <div className="mt-1 inline-flex rounded-lg border border-alora-warning-border bg-alora-warning-soft px-2 py-0.5 text-[11px] font-medium text-alora-warning-ink">
                              {grp.correctionNote}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                        <span className="font-mono text-xs font-bold tabular-nums text-alora-navy">
                          {formatRp(grp.pricePerYardRp, currentUser)} / yd
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setCorrectionTarget({
                              label: grp.motifLabel, supplierName: grp.supplierName, arrivalDateLabel,
                              rollIds: grp.rolls.map((r) => r.id), currentPriceRp: grp.pricePerYardRp,
                            })
                          }
                          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-linen"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Koreksi Harga</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      <RollPriceCorrectionModal
        target={correctionTarget}
        currentUser={currentUser}
        onCorrect={onCorrectRollPrice}
        onFeedback={onFeedback}
        onClose={() => setCorrectionTarget(null)}
      />

      <ConfirmDialog
        open={pendingSettlement !== null}
        title="Simpan Harga Faktur Kain?"
        description="Harga per yard ini akan langsung diterapkan pada nilai stok kain dan perhitungan HPP seri terkait."
        confirmLabel="Simpan Harga"
        details={
          pendingSettlement
            ? [
                { label: 'Motif Kain', value: pendingSettlement.label },
                { label: 'Tgl Masuk', value: pendingSettlement.arrivalDateLabel },
                { label: 'Jumlah Roll', value: `${pendingSettlement.rollIds.length} Roll` },
                { label: 'Harga / Yard', value: formatRp(pendingSettlement.pricePerYardRp, currentUser) },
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
              {isBalanced ? 'SEIMBANG PENUH (SELISIH RP 0)' : `SELISIH: ${formatRp(report.conservationDriftExactRp)}`}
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
                  <td className="border-r border-black px-2.5 py-1.5 font-mono text-[11px]">{r.physicalNote}</td>
                  <td className="px-2.5 py-1.5 text-right font-mono tabular-nums">{formatRp(r.amountRp)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-black font-bold">
                <td className="border-r border-black px-2.5 py-2" colSpan={2}>
                  Total Nilai Persediaan Aktif di Pabrik &amp; Klaim Supplier
                </td>
                <td className="px-2.5 py-2 text-right font-mono tabular-nums">{formatRp(totalOnHandAndClaimRp)}</td>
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
