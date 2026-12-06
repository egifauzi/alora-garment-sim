import React from 'react';
import { PrintA4Modal } from '../../components/shared';
import type {
  CompanySettings,
  MasterModel,
  PayrollRangeSummary,
  ProductionSpk,
  WorkerPayrollSummary,
} from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';

interface PayrollPrintModalProps {
  open: boolean;
  documentCode: string;
  subtitle: string;
  summary: PayrollRangeSummary;
  companySettings: CompanySettings;
  spks: ProductionSpk[];
  models: MasterModel[];
  onClose: () => void;
}

export const PayrollPrintModal: React.FC<PayrollPrintModalProps> = ({
  open,
  documentCode,
  subtitle,
  summary,
  companySettings,
  spks,
  models,
  onClose,
}) => {
  const spkMap = new Map(spks.map((s) => [s.id, s]));
  const modelMap = new Map(models.map((m) => [m.id, m]));

  const allWorkers: Array<{ categoryLabel: string; worker: WorkerPayrollSummary }> = [
    ...summary.tailors.map((w) => ({ categoryLabel: 'Jahit / CMT', worker: w })),
    ...summary.buttoners.map((w) => ({ categoryLabel: 'Operator Kancing', worker: w })),
  ];

  return (
    <PrintA4Modal
      open={open}
      documentTitle="Rekap & Slip Upah Borongan Produksi"
      documentCode={documentCode}
      subtitle={subtitle}
      signatures={[
        { roleTitle: 'Disiapkan Oleh (Admin Finance)' },
        { roleTitle: 'Koordinator Produksi', personName: 'Pak Amin' },
        { roleTitle: 'Disetujui Oleh (Owner)', personName: 'Pak Salas' },
      ]}
      onClose={onClose}
    >
      <div className="space-y-6">
        {/* 1. Master Recap Table */}
        <div>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider">
            I. Rekapitulasi Pembayaran Upah Borongan ({summary.fromDate} s/d {summary.toDate})
          </h3>
          <table className="w-full border-collapse border border-black text-xs">
            <thead>
              <tr className="border-b border-black bg-slate-100">
                <th className="border-r border-black px-2 py-1.5 text-left">Kode</th>
                <th className="border-r border-black px-2 py-1.5 text-left">Nama Pekerja</th>
                <th className="border-r border-black px-2 py-1.5 text-left">Divisi / Mandor</th>
                <th className="border-r border-black px-2 py-1.5 text-right">Volume QC</th>
                <th className="border-r border-black px-2 py-1.5 text-right">Koreksi (+/-)</th>
                <th className="px-2 py-1.5 text-right">Upah Bersih (Rp)</th>
              </tr>
            </thead>
            <tbody>
              {allWorkers.map(({ categoryLabel, worker }) => (
                <tr
                  key={`${categoryLabel}-${worker.workerId}`}
                  className="border-b border-slate-300"
                >
                  <td className="border-r border-black px-2 py-1 font-mono font-semibold">
                    {worker.workerCode}
                  </td>
                  <td className="border-r border-black px-2 py-1 font-medium">
                    {worker.workerName}
                  </td>
                  <td className="border-r border-black px-2 py-1">
                    {categoryLabel} ({worker.mandorGroup})
                  </td>
                  <td className="border-r border-black px-2 py-1 text-right tabular-nums">
                    {formatQty(worker.totalPcs, 'pcs')}
                    {categoryLabel === 'Operator Kancing'
                      ? ` (${worker.totalPoints} ttk)`
                      : ''}
                  </td>
                  <td className="border-r border-black px-2 py-1 text-right tabular-nums">
                    {formatRp(worker.adjustmentRp)}
                  </td>
                  <td className="px-2 py-1 text-right font-bold tabular-nums">
                    {formatRp(worker.netPayRp)}
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-black bg-slate-100 font-bold">
                <td className="border-r border-black px-2 py-1.5" colSpan={5}>
                  GRAND TOTAL PEMBAYARAN BORONGAN PERIODE INI
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums">
                  {formatRp(summary.grandTotalRp)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 2. Individual Worker Slip Grid */}
        {allWorkers.length > 0 && (
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider">
              II. Slip Borongan Masing-Masing Pekerja (Potong Garis Putus-Putus)
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {allWorkers.map(({ categoryLabel, worker }) => (
                <div
                  key={`slip-${categoryLabel}-${worker.workerId}`}
                  className="break-inside-avoid rounded border border-dashed border-black p-3 text-xs"
                >
                  <div className="flex items-start justify-between border-b border-black pb-1.5">
                    <div>
                      <div className="font-bold uppercase">
                        {companySettings.companyName}
                      </div>
                      <div className="text-xs text-slate-700">
                        {companySettings.address}
                      </div>
                    </div>
                    <div className="text-right text-xs tabular-nums">
                      <div>SLIP BORONGAN</div>
                      <div>
                        {summary.fromDate}..{summary.toDate}
                      </div>
                    </div>
                  </div>

                  <div className="mt-1.5 flex justify-between font-semibold">
                    <span>
                      <span className="font-mono">{worker.workerCode}</span> — {worker.workerName}
                    </span>
                    <span>{categoryLabel}</span>
                  </div>

                  <div className="mt-1.5 space-y-1 border-t border-slate-300 pt-1.5">
                    {worker.rows.map((r) => {
                      const spk = spkMap.get(r.spkId);
                      const model = modelMap.get(r.modelId);
                      return (
                        <div key={r.id} className="flex justify-between text-xs tabular-nums">
                          <span className="truncate pr-2">
                            <span className="font-mono">{spk?.spkCode ?? r.spkId} ({model?.modelCode ?? '-'})</span> |{' '}
                            {r.roleCategory === 'sewing'
                              ? `${r.qtyPcs} pcs x ${formatRp(r.unitRateRp)}`
                              : `${r.qtyPcs}x${r.titikKancing}ttk x ${formatRp(r.unitRateRp)}`}
                          </span>
                          <span className="shrink-0 tabular-nums">
                            {formatRp(r.grossPayRp)}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-2 flex items-center justify-between border-t border-black pt-1.5 font-bold">
                    <span>TOTAL DITERIMA:</span>
                    <span className="text-xs tabular-nums">
                      {formatRp(worker.netPayRp)}
                    </span>
                  </div>

                  <div className="mt-4 flex justify-between text-xs text-slate-700">
                    <span>Kasir Finance</span>
                    <span>Penerima ({worker.workerName})</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </PrintA4Modal>
  );
};
