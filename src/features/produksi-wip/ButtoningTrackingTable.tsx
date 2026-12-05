import React from 'react';
import type {
  ButtoningAssignment,
  FabricMotif,
  ProductionSpk,
  QcInspection,
  SpkMotifItem,
  Worker,
} from '../../types';
import { StatusBadge } from '../../components/shared';

export interface ButtoningTrackingTableProps {
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  fabricMotifs: FabricMotif[];
  workers: Worker[];
  buttoningAssignments: ButtoningAssignment[];
  qcInspections: QcInspection[];
}

export const ButtoningTrackingTable: React.FC<ButtoningTrackingTableProps> = ({
  spks,
  spkMotifs,
  fabricMotifs,
  workers,
  buttoningAssignments,
  qcInspections,
}) => (
  <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
    <div className="rounded-t-2xl border-b border-alora-border bg-alora-linen px-5 py-3.5">
      <h3 className="font-display text-sm font-bold text-[#14171A]">
        Riwayat Proses Kancing ({buttoningAssignments.length})
      </h3>
    </div>

    {buttoningAssignments.length === 0 ? (
      <div className="p-6 text-center text-xs text-[#5A6065]">Belum ada pencatatan Proses Kancing.</div>
    ) : (
      <>
        <div className="divide-y divide-alora-border md:hidden">
          {buttoningAssignments.map((ba) => {
            const spk = spks.find((s) => s.id === ba.spkId);
            const sm = spkMotifs.find((m) => m.id === ba.spkMotifId);
            const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
            const opLubang = workers.find((w) => w.id === ba.lubangWorkerId);
            const opPasang = workers.find((w) => w.id === ba.pasangWorkerId);
            const passedQcMotif = qcInspections
              .filter((q) => q.spkMotifId === ba.spkMotifId)
              .reduce((s, q) => s + q.passedGradeAPcs + q.gradeBKainPcs + q.gradeBJahitPcs, 0);
            const stillAtButtoning = passedQcMotif < ba.qtyPcs;

            return (
              <div key={ba.id} className="space-y-1.5 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-alora-navy">
                    {spk?.spkCode} — {mtf?.motifName}
                  </span>
                  <StatusBadge
                    label={stillAtButtoning ? 'Sedang di Proses Kancing' : 'Lanjut QC'}
                    tone={stillAtButtoning ? 'warning' : 'success'}
                  />
                </div>
                <div className="text-[#474D52]">
                  {ba.mode === 'combined'
                    ? opLubang?.fullName
                    : `Lubang: ${opLubang?.fullName} • Pasang: ${opPasang?.fullName}`}
                </div>
                <div className="font-mono font-bold tabular-nums text-[#14171A]">
                  {ba.qtyPcs} Pcs • {ba.qtyPcs * ba.titikKancing} Titik
                </div>
              </div>
            );
          })}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-alora-border bg-alora-linen/50 text-[11px] font-semibold uppercase tracking-wider text-[#5A6065]">
                <th className="px-4 py-2.5">SPK &amp; Motif</th>
                <th className="px-4 py-2.5">Mode</th>
                <th className="px-4 py-2.5">Operator</th>
                <th className="px-4 py-2.5 text-right">Qty</th>
                <th className="px-4 py-2.5 text-right">Total Titik</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-alora-border">
              {buttoningAssignments.map((ba) => {
                const spk = spks.find((s) => s.id === ba.spkId);
                const sm = spkMotifs.find((m) => m.id === ba.spkMotifId);
                const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
                const opLubang = workers.find((w) => w.id === ba.lubangWorkerId);
                const opPasang = workers.find((w) => w.id === ba.pasangWorkerId);
                const passedQcMotif = qcInspections
                  .filter((q) => q.spkMotifId === ba.spkMotifId)
                  .reduce((s, q) => s + q.passedGradeAPcs + q.gradeBKainPcs + q.gradeBJahitPcs, 0);
                const stillAtButtoning = passedQcMotif < ba.qtyPcs;

                return (
                  <tr key={ba.id} className="hover:bg-alora-linen/40">
                    <td className="px-4 py-2.5">
                      <span className="font-mono font-bold text-alora-navy">{spk?.spkCode}</span>{' '}
                      <span className="text-[#14171A]">{mtf?.motifName}</span>
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge
                        label={ba.mode === 'combined' ? '1 Op Gabungan' : '2 Op Split'}
                        tone={ba.mode === 'combined' ? 'navy' : 'gold'}
                      />
                    </td>
                    <td className="px-4 py-2.5 text-[#14171A]">
                      {ba.mode === 'combined'
                        ? opLubang?.fullName ?? ba.lubangWorkerId
                        : `Lubang: ${opLubang?.fullName ?? '-'} • Pasang: ${opPasang?.fullName ?? '-'}`}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-[#14171A]">
                      {ba.qtyPcs} Pcs
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-alora-navy">
                      {ba.qtyPcs * ba.titikKancing} Titik
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge
                        label={stillAtButtoning ? 'Sedang di Proses Kancing' : 'Lanjut QC'}
                        tone={stillAtButtoning ? 'warning' : 'success'}
                      />
                    </td>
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
