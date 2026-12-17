import React from 'react';
import { AloraPrintBrandLockup } from '../../components/brand/AloraPrintBrandLockup';
import { PrintA4Modal } from '../../components/shared';
import {
  computeEffectiveRowAdjustmentRp,
  computePieceRateBaseRp,
  resolveWorkerEffectiveAdjustmentRp,
} from '../../domain/payrollEngine';
import { formatGradeBReasonText, formatPayrollGradeBReasonNote } from '../../domain/qcGradeBHelper';
import type {
  CompanySettings,
  MasterModel,
  PayrollRangeSummary,
  ProductionSpk,
  UserProfile,
  WorkerPayrollSummary,
} from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';
import {
  buildPayrollPrintSignatures,
  formatSignedAdjustmentRp,
} from './payrollPageHelpers';

export interface PayrollPrintModalProps {
  open: boolean;
  mode?: 'preview' | 'historical_run';
  documentCode: string;
  subtitle: string;
  summary: PayrollRangeSummary;
  companySettings: CompanySettings;
  spks: ProductionSpk[];
  models: MasterModel[];
  currentUser?: UserProfile | null;
  users?: readonly UserProfile[];
  onClose: () => void;
}

export const PayrollPrintModal: React.FC<PayrollPrintModalProps> = ({
  open,
  mode = 'preview',
  documentCode,
  subtitle,
  summary,
  companySettings,
  spks,
  models,
  currentUser,
  users,
  onClose,
}) => {
  const spkMap = new Map(spks.map((s) => [s.id, s]));
  const modelMap = new Map(models.map((m) => [m.id, m]));

  const allWorkers: Array<{ categoryLabel: string; worker: WorkerPayrollSummary }> = [
    ...summary.tailors.map((w) => ({ categoryLabel: 'Jahit / CMT', worker: w })),
    ...summary.buttoners.map((w) => ({ categoryLabel: 'Operator Kancing', worker: w })),
  ];

  const flatRows = allWorkers.flatMap(({ worker }) => worker.rows);
  const paidRowCount = flatRows.filter((r) => r.status === 'paid').length;
  const isPreviewWithPaidRows = mode !== 'historical_run' && paidRowCount > 0;

  const unpaidOnlyGrandTotalRp = flatRows
    .filter((r) => r.status === 'unpaid')
    .reduce((sum, r) => sum + r.grossPayRp, 0);
  const paidOnlyGrandTotalRp = flatRows
    .filter((r) => r.status === 'paid')
    .reduce((sum, r) => sum + r.grossPayRp, 0);

  const signatures = buildPayrollPrintSignatures({
    currentUser,
    users,
    companySettings,
  });

  return (
    <PrintA4Modal
      open={open}
      documentTitle="Rekap & Slip Upah Borongan Produksi"
      documentCode={documentCode}
      subtitle={subtitle}
      signatures={signatures}
      onClose={onClose}
    >
      <div className="space-y-6">
        {isPreviewWithPaidRows && (
          <div className="rounded border border-black bg-alora-linen px-3 py-2 text-xs">
            <strong>Catatan Pratinjau (Termasuk Arsip Lunas):</strong> Baris bertanda{' '}
            <strong>[Sudah Lunas]</strong> telah dibayarkan pada periode sebelumnya dan dipisahkan dari{' '}
            <strong>Total Tagihan Baru Periode Ini (Belum Lunas)</strong> agar tidak pernah ditagihkan ulang.
          </div>
        )}

        {/* 1. Master Recap Table */}
        <div>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider">
            I. Rekapitulasi Pembayaran Upah Borongan ({summary.fromDate} s/d {summary.toDate})
          </h3>
          <table className="w-full border-collapse border border-black text-xs">
            <thead>
              <tr className="border-b border-black bg-alora-linen">
                <th className="border-r border-black px-2 py-1.5 text-left">Kode</th>
                <th className="border-r border-black px-2 py-1.5 text-left">Nama Pekerja</th>
                <th className="border-r border-black px-2 py-1.5 text-left">Divisi / Mandor</th>
                <th className="border-r border-black px-2 py-1.5 text-right">Volume QC</th>
                <th className="border-r border-black px-2 py-1.5 text-right">
                  {isPreviewWithPaidRows ? 'Upah Dasar Baru (Rp)' : 'Upah Dasar (Rp)'}
                </th>
                <th className="border-r border-black px-2 py-1.5 text-right">Koreksi (+/-)</th>
                <th className="px-2 py-1.5 text-right">
                  {isPreviewWithPaidRows ? 'Tagihan Baru (Rp)' : 'Upah Bersih (Rp)'}
                </th>
              </tr>
            </thead>
            <tbody>
              {allWorkers.map(({ categoryLabel, worker }) => {
                const unpaidRows = worker.rows.filter((r) => r.status === 'unpaid');
                const workerUnpaidBaseRp = unpaidRows.reduce((s, r) => s + computePieceRateBaseRp(r), 0);
                const workerUnpaidRawAdjRp = unpaidRows.reduce((s, r) => s + r.adjustmentRp, 0);
                const workerUnpaidNetRp = unpaidRows.reduce((s, r) => s + r.grossPayRp, 0);
                const workerPaidNetRp = worker.rows
                  .filter((r) => r.status === 'paid')
                  .reduce((s, r) => s + r.grossPayRp, 0);

                const shownBaseRp = isPreviewWithPaidRows ? workerUnpaidBaseRp : worker.basePayRp;
                const shownEffectiveAdjRp = isPreviewWithPaidRows
                  ? workerUnpaidNetRp - workerUnpaidBaseRp
                  : resolveWorkerEffectiveAdjustmentRp(worker);
                const shownRawAdjRp = isPreviewWithPaidRows ? workerUnpaidRawAdjRp : worker.adjustmentRp;
                const shownNetRp = isPreviewWithPaidRows ? workerUnpaidNetRp : worker.netPayRp;
                const shownPcs = isPreviewWithPaidRows
                  ? unpaidRows.reduce((s, r) => s + r.qtyPcs, 0)
                  : worker.totalPcs;
                const shownPoints = isPreviewWithPaidRows
                  ? unpaidRows.reduce((s, r) => s + r.qtyPcs * r.titikKancing, 0)
                  : worker.totalPoints;

                const gradeBReasons = Array.from(
                  new Set(
                    worker.rows
                      .filter((r) => r.gradeAttributed === 'B')
                      .map((r) => (r.gradeBReason ? formatGradeBReasonText(r.gradeBReason, r.gradeBCustomReasonLabel) : 'Alasan belum tercatat'))
                  )
                );

                return (
                  <tr
                    key={`${categoryLabel}-${worker.workerId}`}
                    className="border-b border-alora-border"
                  >
                    <td className="alora-code-mono border-r border-black px-2 py-1 font-semibold">
                      {worker.workerCode}
                    </td>
                    <td className="border-r border-black px-2 py-1 font-medium">
                      <div>{worker.workerName}</div>
                      {gradeBReasons.length > 0 && (
                        <div className="text-xs text-[#334155]">
                          Grade B: {gradeBReasons.join(', ')}
                        </div>
                      )}
                      {isPreviewWithPaidRows && workerPaidNetRp > 0 && (
                        <div className="text-xs tabular-nums text-alora-muted">
                          {workerUnpaidNetRp === 0
                            ? '[Sudah Lunas]'
                            : `[Arsip Sudah Lunas: ${formatRp(workerPaidNetRp)}]`}
                        </div>
                      )}
                    </td>
                    <td className="border-r border-black px-2 py-1">
                      {categoryLabel} ({worker.mandorGroup})
                    </td>
                    <td className="border-r border-black px-2 py-1 text-right tabular-nums">
                      {formatQty(shownPcs, 'pcs')}
                      {categoryLabel === 'Operator Kancing' ? ` (${shownPoints} ttk)` : ''}
                    </td>
                    <td className="border-r border-black px-2 py-1 text-right tabular-nums">
                      {formatRp(shownBaseRp)}
                    </td>
                    <td className="border-r border-black px-2 py-1 text-right tabular-nums">
                      <div>{formatSignedAdjustmentRp(shownEffectiveAdjRp)}</div>
                      {shownEffectiveAdjRp !== shownRawAdjRp && (
                        <div className="text-xs text-alora-muted">
                          (klaim {formatSignedAdjustmentRp(shownRawAdjRp)})
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-1 text-right font-bold tabular-nums">
                      {formatRp(shownNetRp)}
                    </td>
                  </tr>
                );
              })}

              {isPreviewWithPaidRows ? (
                <>
                  <tr className="border-t-2 border-black bg-alora-linen font-bold">
                    <td className="border-r border-black px-2 py-1.5" colSpan={6}>
                      Total Tagihan Baru Periode Ini (Belum Lunas)
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums">
                      {formatRp(unpaidOnlyGrandTotalRp)}
                    </td>
                  </tr>
                  <tr className="border-t border-black bg-white font-medium text-[#334155]">
                    <td className="border-r border-black px-2 py-1.5" colSpan={6}>
                      Arsip Baris Sudah Lunas di Rentang Ini (Tidak Ditagihkan Ulang)
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums">
                      {formatRp(paidOnlyGrandTotalRp)}
                    </td>
                  </tr>
                </>
              ) : (
                <tr className="border-t-2 border-black bg-alora-linen font-bold">
                  <td className="border-r border-black px-2 py-1.5" colSpan={6}>
                    GRAND TOTAL PEMBAYARAN BORONGAN PERIODE INI
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums">
                    {formatRp(summary.grandTotalRp)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* 2. Individual Worker Slip Grid */}
        {allWorkers.length > 0 && (
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider">
              II. Slip Borongan Masing-Masing Pekerja (Potong Garis Putus-Putus)
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 print:grid-cols-2">
              {allWorkers.map(({ categoryLabel, worker }) => {
                const unpaidRows = worker.rows.filter((r) => r.status === 'unpaid');
                const workerUnpaidBaseRp = unpaidRows.reduce((s, r) => s + computePieceRateBaseRp(r), 0);
                const workerUnpaidNetRp = unpaidRows.reduce((s, r) => s + r.grossPayRp, 0);
                const workerPaidNetRp = worker.rows
                  .filter((r) => r.status === 'paid')
                  .reduce((s, r) => s + r.grossPayRp, 0);
                const slipBaseRp = isPreviewWithPaidRows ? workerUnpaidBaseRp : worker.basePayRp;
                const slipEffectiveAdjRp = isPreviewWithPaidRows
                  ? workerUnpaidNetRp - workerUnpaidBaseRp
                  : resolveWorkerEffectiveAdjustmentRp(worker);
                const hasAnyAdjustment = (isPreviewWithPaidRows ? unpaidRows : worker.rows).some(
                  (r) => r.adjustmentRp !== 0,
                );

                return (
                  <div
                    key={`slip-${categoryLabel}-${worker.workerId}`}
                    className="break-inside-avoid rounded border border-dashed border-black p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-black pb-1.5">
                      <AloraPrintBrandLockup
                        variant="a4-slip"
                        companyName={companySettings.companyName}
                        address={companySettings.address}
                      />
                      <div className="shrink-0 text-right text-xs tabular-nums">
                        <div className="font-semibold">SLIP BORONGAN</div>
                        <div>{summary.fromDate}..{summary.toDate}</div>
                      </div>
                    </div>

                    <div className="mt-1.5 flex justify-between font-semibold">
                      <span>
                        <span className="alora-code-mono">{worker.workerCode}</span> — {worker.workerName}
                      </span>
                      <span>{categoryLabel}</span>
                    </div>

                    <div className="mt-1.5 space-y-1 border-t border-alora-border pt-1.5">
                      {worker.rows.map((r) => {
                        const spk = spkMap.get(r.spkId);
                        const model = modelMap.get(r.modelId);
                        const rowBaseRp = computePieceRateBaseRp(r);
                        const effectiveRowAdjRp = computeEffectiveRowAdjustmentRp(r);
                        const adjPrefix = r.adjustmentRp > 0 ? '+ Koreksi' : '- Potongan';
                        const displayGradeBNote = formatPayrollGradeBReasonNote(r);
                        const gradeBReasonLabel =
                          r.gradeAttributed === 'B'
                            ? r.gradeBReason
                              ? formatGradeBReasonText(r.gradeBReason, r.gradeBCustomReasonLabel)
                              : 'Alasan belum tercatat'
                            : null;

                        return (
                          <div key={r.id} className="space-y-0.5">
                            <div className="flex items-start justify-between gap-2 text-xs tabular-nums">
                              <span className="min-w-0 flex-1 break-words pr-1 leading-snug">
                                <span className="alora-code-mono">
                                  {spk?.spkCode ?? r.spkId} ({model?.modelCode ?? '-'})
                                </span>{' '}
                                |{' '}
                                {r.roleCategory === 'sewing'
                                  ? `${r.qtyPcs} pcs x ${formatRp(r.unitRateRp)}`
                                  : `${r.qtyPcs}x${r.titikKancing}ttk x ${formatRp(r.unitRateRp)}`}
                                {r.gradeAttributed === 'B' ? ' [Grade B]' : ''}
                                {isPreviewWithPaidRows && r.status === 'paid' ? ' [Sudah Lunas]' : ''}
                              </span>
                              <span className="shrink-0 font-semibold tabular-nums">
                                {formatRp(r.adjustmentRp !== 0 ? rowBaseRp : r.grossPayRp)}
                              </span>
                            </div>
                            {gradeBReasonLabel && (
                              <div className="pl-2 text-xs text-[#334155]">
                                Alasan Grade B: {gradeBReasonLabel}
                                {displayGradeBNote ? ` — ${displayGradeBNote}` : ''}
                              </div>
                            )}
                            {r.adjustmentRp !== 0 && (
                              <div className="flex items-start justify-between gap-2 pl-2 text-xs tabular-nums text-[#334155]">
                                <span className="min-w-0 flex-1 break-words pr-1 leading-snug">
                                  {adjPrefix}
                                  {r.adjustmentNote ? `: ${r.adjustmentNote}` : ''}
                                  {effectiveRowAdjRp !== r.adjustmentRp
                                    ? ` (klaim ${formatSignedAdjustmentRp(r.adjustmentRp)})`
                                    : ''}
                                </span>
                                <span className="shrink-0 font-semibold tabular-nums">
                                  {formatSignedAdjustmentRp(effectiveRowAdjRp)}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {hasAnyAdjustment && (
                      <div className="mt-1.5 space-y-0.5 border-t border-alora-border pt-1 text-xs tabular-nums text-[#334155]">
                        <div className="flex justify-between">
                          <span>Sub-Total Upah Dasar:</span>
                          <span>{formatRp(slipBaseRp)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Koreksi / Potongan Efektif:</span>
                          <span>{formatSignedAdjustmentRp(slipEffectiveAdjRp)}</span>
                        </div>
                      </div>
                    )}

                    {isPreviewWithPaidRows ? (
                      <div className="mt-2 space-y-0.5 border-t border-black pt-1.5 tabular-nums">
                        <div className="flex items-center justify-between font-bold">
                          <span>TOTAL TAGIHAN BARU (BELUM LUNAS):</span>
                          <span>{formatRp(workerUnpaidNetRp)}</span>
                        </div>
                        {workerPaidNetRp > 0 && (
                          <div className="flex items-center justify-between text-xs text-[#334155]">
                            <span>Arsip Sudah Lunas (Tidak Ditagihkan):</span>
                            <span>{formatRp(workerPaidNetRp)}</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="mt-2 flex items-center justify-between border-t border-black pt-1.5 font-bold">
                        <span>TOTAL DITERIMA:</span>
                        <span className="text-xs tabular-nums">{formatRp(worker.netPayRp)}</span>
                      </div>
                    )}

                    <div className="mt-4 flex justify-between text-xs text-[#334155]">
                      <span>Kasir Finance</span>
                      <span>Penerima ({worker.workerName})</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </PrintA4Modal>
  );
};
