import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type {
  ActionResult,
  CustomerReturn,
  FinishedGoodsBatch,
  GarmentGrade,
  ProductionSpk,
} from '../../types';
import { formatDateWib } from '../../utils/formatters';
import { ConfirmDialog, StatusBadge } from '../../components/shared';

export interface CustomerReturnQcCardProps {
  canWrite: boolean;
  spks: ProductionSpk[];
  customerReturns: CustomerReturn[];
  fgBatches: FinishedGoodsBatch[];
  onResolveCustomerReturnQc: (params: {
    returnId: string;
    finalGrade: GarmentGrade;
  }) => ActionResult;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
}

export const CustomerReturnQcCard: React.FC<CustomerReturnQcCardProps> = ({
  canWrite,
  spks,
  customerReturns,
  fgBatches,
  onResolveCustomerReturnQc,
  onFeedback,
}) => {
  const [pendingDecision, setPendingDecision] = useState<{
    ret: CustomerReturn;
    finalGrade: GarmentGrade;
  } | null>(null);

  const pendingCount = customerReturns.filter((r) => r.status === 'pending_qc').length;

  const handleConfirm = () => {
    if (!pendingDecision) return;
    const { ret, finalGrade } = pendingDecision;
    setPendingDecision(null);
    const res = onResolveCustomerReturnQc({ returnId: ret.id, finalGrade });
    onFeedback({ ok: res.ok, text: res.message });
  };

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-5 py-3.5">
        <div className="flex items-center gap-2">
          <RotateCcw className="h-4 w-4 text-alora-navy" />
          <h3 className="font-display text-sm font-bold text-[#14171A]">Antrean QC Retur Pelanggan</h3>
        </div>
        {pendingCount > 0 && (
          <span className="rounded-full bg-amber-600 px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-white">
            {pendingCount} Menunggu
          </span>
        )}
      </div>

      {customerReturns.length === 0 ? (
        <div className="p-6 text-center text-xs text-[#5A6065]">Belum ada antrean retur pelanggan.</div>
      ) : (
        <>
          <div className="divide-y divide-alora-border md:hidden">
            {customerReturns.map((cr) => {
              const batch = fgBatches.find((b) => b.id === cr.batchId);
              const spk = spks.find((s) => s.id === cr.spkId);
              return (
                <div key={cr.id} className="space-y-2.5 p-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-alora-navy">
                      {batch?.batchQr ?? cr.batchId} ({spk?.spkCode})
                    </span>
                    <span className="font-mono font-bold tabular-nums text-[#14171A]">{cr.qtyPcs} Pcs</span>
                  </div>
                  <div className="text-[#474D52]">{cr.reason}</div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {cr.status === 'pending_qc' ? (
                      <StatusBadge label="Menunggu QC" tone="warning" />
                    ) : (
                      <StatusBadge label={`Restock Grade ${cr.finalGrade ?? cr.originalGrade}`} tone="success" />
                    )}
                    {canWrite && cr.status === 'pending_qc' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPendingDecision({ ret: cr, finalGrade: 'A' })}
                          className="min-h-10 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Grade A
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDecision({ ret: cr, finalGrade: 'B' })}
                          className="min-h-10 rounded-xl border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700"
                        >
                          Grade B
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-alora-border bg-alora-linen/50 text-[11px] font-semibold uppercase tracking-wider text-[#5A6065]">
                  <th className="px-4 py-2.5">Tanggal</th>
                  <th className="px-4 py-2.5">Batch &amp; SPK</th>
                  <th className="px-4 py-2.5">Alasan</th>
                  <th className="px-4 py-2.5 text-right">Qty</th>
                  <th className="px-4 py-2.5">Grade Awal</th>
                  <th className="px-4 py-2.5">Status</th>
                  {canWrite && <th className="px-4 py-2.5 text-right">Keputusan QC</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-alora-border">
                {customerReturns.map((cr) => {
                  const batch = fgBatches.find((b) => b.id === cr.batchId);
                  const spk = spks.find((s) => s.id === cr.spkId);
                  return (
                    <tr key={cr.id} className="hover:bg-alora-linen/40">
                      <td className="px-4 py-2.5 font-mono tabular-nums text-[#5A6065]">{formatDateWib(cr.returnedAt)}</td>
                      <td className="px-4 py-2.5 font-mono font-semibold text-[#14171A]">
                        {batch?.batchQr ?? cr.batchId} <span className="text-[#5A6065]">({spk?.spkCode})</span>
                      </td>
                      <td className="px-4 py-2.5 text-[#14171A]">{cr.reason}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-[#14171A]">{cr.qtyPcs} Pcs</td>
                      <td className="px-4 py-2.5"><StatusBadge label={`Grade ${cr.originalGrade}`} tone="navy" mono /></td>
                      <td className="px-4 py-2.5">
                        {cr.status === 'pending_qc' ? (
                          <StatusBadge label="Menunggu QC" tone="warning" />
                        ) : (
                          <StatusBadge label={`Restock Grade ${cr.finalGrade ?? cr.originalGrade}`} tone="success" />
                        )}
                      </td>
                      {canWrite && (
                        <td className="px-4 py-2.5 text-right">
                          {cr.status === 'pending_qc' ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPendingDecision({ ret: cr, finalGrade: 'A' })}
                                className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                              >
                                Layak Grade A
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDecision({ ret: cr, finalGrade: 'B' })}
                                className="rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                              >
                                Turun Grade B
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-[#8C9298]">Selesai</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <ConfirmDialog
        open={Boolean(pendingDecision)}
        title="Konfirmasi QC Retur Pelanggan"
        description="Barang retur dikembalikan ke stok Gudang Jadi sesuai grade pemeriksaan."
        details={
          pendingDecision
            ? [
                { label: 'Jumlah Retur', value: `${pendingDecision.ret.qtyPcs} Pcs` },
                { label: 'Grade Akhir', value: `Grade ${pendingDecision.finalGrade}` },
              ]
            : []
        }
        onConfirm={handleConfirm}
        onCancel={() => setPendingDecision(null)}
      />
    </div>
  );
};
