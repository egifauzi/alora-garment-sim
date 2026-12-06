import React from 'react';
import { ArrowRightLeft } from 'lucide-react';
import type {
  FabricMotif,
  ProductionSpk,
  QcInspection,
  SewingAssignment,
  SpkMotifItem,
  Worker,
} from '../../types';
import { getUninspectedAssignmentPcs } from '../../domain/quotaGuards';
import { formatDateWib } from '../../utils/formatters';
import { EmptyState, EntityThumbnail, StatusBadge } from '../../components/shared';

export interface SewingAssignmentsCardProps {
  canWrite: boolean;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  fabricMotifs: FabricMotif[];
  workers: Worker[];
  sewingAssignments: SewingAssignment[];
  qcInspections: QcInspection[];
  onOpenTransfer: (assignment: SewingAssignment) => void;
}

export const SewingAssignmentsCard: React.FC<SewingAssignmentsCardProps> = ({
  canWrite,
  spks,
  spkMotifs,
  fabricMotifs,
  workers,
  sewingAssignments,
  qcInspections,
  onOpenTransfer,
}) => (
  <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
    <div className="rounded-t-2xl border-b border-alora-border bg-alora-linen px-5 py-3.5">
      <h3 className="alora-type-subheading">
        Garapan Penjahit Aktif ({sewingAssignments.length})
      </h3>
    </div>

    {sewingAssignments.length === 0 ? (
      <div className="p-4">
        <EmptyState
          title="Belum ada pembagian garapan jahit."
          description={
            canWrite
              ? 'Alokasikan hasil cutting ke penjahit internal atau CMT pada form Bagi Garapan Jahit.'
              : 'Belum ada distribusi garapan jahit yang tercatat untuk SPK aktif.'
          }
        />
      </div>
    ) : (
      <>
        <div className="divide-y divide-alora-border md:hidden">
          {sewingAssignments.map((sa) => {
            const spk = spks.find((s) => s.id === sa.spkId);
            const sm = spkMotifs.find((m) => m.id === sa.spkMotifId);
            const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
            const worker = workers.find((w) => w.id === sa.workerId);
            const net = Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs);
            const uninspected = getUninspectedAssignmentPcs(sa, qcInspections);

            return (
              <div key={sa.id} className="flex items-center justify-between gap-3 p-4 text-xs">
                <div className="flex min-w-0 items-start gap-2.5">
                  <EntityThumbnail
                    src={mtf?.photoUrl}
                    alt={mtf?.motifName ?? sm?.motifId ?? sa.spkMotifId}
                    fallbackCode={mtf?.motifCode}
                    size="sm"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-alora-navy">{spk?.spkCode}</span>
                      <span className="font-semibold text-[#14171A]">{worker?.fullName ?? sa.workerId}</span>
                    </div>
                    <div className="text-[#334155]">{mtf ? `${mtf.motifName} (${mtf.colorVariant})` : sm?.motifId}</div>
                    <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                      <span>Net: <strong>{net} Pcs</strong></span>
                      <span className={uninspected > 0 ? 'font-bold text-alora-navy' : 'font-bold text-alora-success'}>
                        • Belum QC: {uninspected} Pcs
                      </span>
                    </div>
                  </div>
                </div>

                {canWrite && uninspected > 0 && (
                  <button
                    type="button"
                    onClick={() => onOpenTransfer(sa)}
                    className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1 rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-xs font-semibold text-[#14171A]"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" /> Oper
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left alora-type-table">
            <thead>
              <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                <th className="px-4 py-2.5">Tanggal</th>
                <th className="px-4 py-2.5">SPK &amp; Motif</th>
                <th className="px-4 py-2.5">Penjahit / CMT</th>
                <th className="px-4 py-2.5 text-right">Awal</th>
                <th className="px-4 py-2.5 text-right">Oper Keluar</th>
                <th className="px-4 py-2.5 text-right">Net Garapan</th>
                <th className="px-4 py-2.5 text-right">Belum QC</th>
                {canWrite && <th className="px-4 py-2.5 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-alora-border">
              {sewingAssignments.map((sa) => {
                const spk = spks.find((s) => s.id === sa.spkId);
                const sm = spkMotifs.find((m) => m.id === sa.spkMotifId);
                const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
                const worker = workers.find((w) => w.id === sa.workerId);
                const net = Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs);
                const uninspected = getUninspectedAssignmentPcs(sa, qcInspections);

                return (
                  <tr key={sa.id} className="hover:bg-alora-linen">
                    <td className="px-4 py-2.5 tabular-nums text-[#334155]">{formatDateWib(sa.assignedAt)}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <EntityThumbnail
                          src={mtf?.photoUrl}
                          alt={mtf?.motifName ?? sm?.motifId ?? sa.spkMotifId}
                          fallbackCode={mtf?.motifCode}
                          size="sm"
                        />
                        <div>
                          <span className="font-mono text-xs font-bold text-alora-navy">{spk?.spkCode}</span>
                          <div className="text-xs text-[#334155]">{mtf ? `${mtf.motifName} (${mtf.colorVariant})` : sm?.motifId}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-[#14171A]">{worker?.fullName ?? sa.workerId}</div>
                      <div className="text-xs text-[#334155]">
                        {worker?.mandorGroup}{sa.transferredFromId ? ' • Hasil Oper' : ''}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[#334155]">{sa.assignedPcs}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-alora-warning-ink">
                      {sa.returnedUnsewnPcs > 0 ? `-${sa.returnedUnsewnPcs}` : '0'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums text-[#14171A]">{net} Pcs</td>
                    <td className="px-4 py-2.5 text-right">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${uninspected > 0 ? 'bg-alora-linen text-alora-navy' : 'bg-alora-success-soft text-alora-success'}`}>
                        {uninspected} Pcs
                      </span>
                    </td>
                    {canWrite && (
                      <td className="px-4 py-2.5 text-right">
                        {uninspected > 0 ? (
                          <button
                            type="button"
                            onClick={() => onOpenTransfer(sa)}
                            className="inline-flex items-center gap-1 rounded-lg border border-alora-border-strong bg-white px-2.5 py-1 text-xs font-semibold text-[#14171A] hover:bg-alora-linen"
                          >
                            <ArrowRightLeft className="h-3 w-3" /> Oper Sisa
                          </button>
                        ) : (
                          <StatusBadge label="Selesai QC" tone="success" />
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
  </div>
);
