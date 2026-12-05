import React from 'react';
import { Activity, ClipboardList } from 'lucide-react';
import { StatusBadge } from '../../components/shared';
import type { BadgeTone } from '../../components/shared';
import type {
  AuditLogEntry,
  FabricRoll,
  FinishedGoodsBatch,
  MasterModel,
  OutboundLog,
  ProductionSpk,
  QcInspection,
  SewingAssignment,
  SpkMotifItem,
  SpkStatus,
} from '../../types';
import { ROLE_PERMISSIONS, formatDateWib, formatQty } from '../../utils/formatters';

interface SpkPipelineAndAuditPanelProps {
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricRolls: FabricRoll[];
  sewingAssignments: SewingAssignment[];
  qcInspections: QcInspection[];
  fgBatches: FinishedGoodsBatch[];
  outboundLogs: OutboundLog[];
  auditLogs: AuditLogEntry[];
}

const SPK_STATUS_BADGE: Record<SpkStatus, { label: string; tone: BadgeTone }> = {
  planned: { label: 'Terjadwal', tone: 'neutral' },
  cutting: { label: 'Meja Gelar', tone: 'gold' },
  in_progress: { label: 'Berjalan', tone: 'navy' },
  completed: { label: 'Selesai', tone: 'success' },
  cancelled: { label: 'Batal', tone: 'danger' },
};

export const SpkPipelineAndAuditPanel: React.FC<SpkPipelineAndAuditPanelProps> = ({
  spks,
  spkMotifs,
  models,
  fabricRolls,
  sewingAssignments,
  qcInspections,
  fgBatches,
  outboundLogs,
  auditLogs,
}) => {
  const modelMap = new Map(models.map((m) => [m.id, m]));
  const recentLogs = auditLogs.slice(0, 10);

  const enrichedSpks = spks.map((spk) => {
    const model = modelMap.get(spk.modelId);
    const motifs = spkMotifs.filter((sm) => sm.spkId === spk.id);
    const rollsOut = fabricRolls.filter((r) => r.spkId === spk.id).length;
    const cutPcs = motifs.reduce((s, m) => s + m.totalCutPcs, 0);
    const sewnPcs = sewingAssignments
      .filter((sa) => sa.spkId === spk.id)
      .reduce((s, sa) => s + Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs), 0);
    const qcs = qcInspections.filter((q) => q.spkId === spk.id);
    const qcGradeA = qcs.reduce((s, q) => s + q.passedGradeAPcs, 0);
    const qcGradeB = qcs.reduce((s, q) => s + q.gradeBKainPcs + q.gradeBJahitPcs, 0);
    const fgReady = fgBatches
      .filter((b) => b.spkId === spk.id && b.status === 'in_stock')
      .reduce((s, b) => s + b.inStockPcs, 0);
    const shipped = outboundLogs
      .filter((o) => o.spkId === spk.id)
      .reduce((s, o) => s + o.qtyPcs, 0);

    return {
      spk,
      modelName: model?.modelName ?? spk.modelId,
      motifCount: motifs.length,
      rollsOut,
      cutPcs,
      sewnPcs,
      qcGradeA,
      qcGradeB,
      fgReady,
      shipped,
      statusSpec: SPK_STATUS_BADGE[spk.status],
    };
  });

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      {/* Live SPK Pipeline */}
      <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs xl:col-span-7">
        <div className="flex items-center justify-between border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <ClipboardList className="h-4 w-4 text-alora-navy" />
            <div>
              <h2 className="font-display text-sm font-bold text-[#14171A]">
                Pantauan Progres SPK Produksi
              </h2>
              <p className="text-xs text-[#5A6065]">
                Alur fisik dari potong kain, jahit, lolos QC hingga siap jual.
              </p>
            </div>
          </div>
          <StatusBadge label={`${spks.length} SPK`} tone="navy" mono />
        </div>

        {enrichedSpks.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-[#5A6065]">
            Belum ada SPK produksi yang diterbitkan.
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-alora-border md:hidden">
              {enrichedSpks.map((row) => (
                <div key={row.spk.id} className="space-y-2.5 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-alora-navy">
                      {row.spk.spkCode}
                    </span>
                    <StatusBadge label={row.statusSpec.label} tone={row.statusSpec.tone} />
                  </div>
                  <div className="text-sm font-bold text-[#14171A]">
                    {row.modelName}{' '}
                    <span className="font-normal text-xs text-[#5A6065]">
                      ({row.motifCount} motif • {row.rollsOut} roll)
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 rounded-xl border border-alora-border bg-alora-linen p-2.5 text-center text-xs">
                    <div>
                      <div className="text-[10px] text-[#5A6065]">Potong</div>
                      <div className="font-mono font-bold tabular-nums">{row.cutPcs}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#5A6065]">Jahit</div>
                      <div className="font-mono font-semibold tabular-nums">{row.sewnPcs}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#5A6065]">QC A/B</div>
                      <div className="font-mono font-semibold tabular-nums">
                        {row.qcGradeA}/{row.qcGradeB}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#5A6065]">Ready/Kirim</div>
                      <div className="font-mono font-semibold tabular-nums">
                        {row.fgReady}/{row.shipped}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-alora-border bg-alora-linen/60 text-[11px] font-semibold uppercase tracking-wider text-[#5A6065]">
                    <th className="px-4 py-2.5">Kode SPK &amp; Model</th>
                    <th className="px-4 py-2.5 text-right">Motif / Roll</th>
                    <th className="px-4 py-2.5 text-right">Potong</th>
                    <th className="px-4 py-2.5 text-right">Jahit</th>
                    <th className="px-4 py-2.5 text-right">QC (A / B)</th>
                    <th className="px-4 py-2.5 text-right">Ready / Kirim</th>
                    <th className="px-4 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-alora-border">
                  {enrichedSpks.map((row) => (
                    <tr key={row.spk.id} className="hover:bg-alora-linen/50">
                      <td className="px-4 py-2.5">
                        <div className="font-mono font-bold tabular-nums text-[#14171A]">
                          {row.spk.spkCode}
                        </div>
                        <div className="text-[11px] text-[#5A6065]">{row.modelName}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#474D52]">
                        {row.motifCount} mtf / {row.rollsOut} roll
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-[#14171A]">
                        {formatQty(row.cutPcs, 'pcs')}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#474D52]">
                        {formatQty(row.sewnPcs, 'pcs')}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        <span className="font-semibold text-emerald-800">{row.qcGradeA}</span>
                        <span className="text-slate-400"> / </span>
                        <span className="text-amber-800">{row.qcGradeB}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#474D52]">
                        {row.fgReady} / {row.shipped} pcs
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <StatusBadge label={row.statusSpec.label} tone={row.statusSpec.tone} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Recent Activity Log */}
      <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs xl:col-span-5">
        <div className="flex items-center justify-between border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <Activity className="h-4 w-4 text-alora-navy" />
            <div>
              <h2 className="font-display text-sm font-bold text-[#14171A]">
                Aktivitas Terbaru Pabrik
              </h2>
              <p className="text-xs text-[#5A6065]">Catatan waktu Indonesia Barat (WIB).</p>
            </div>
          </div>
          <StatusBadge label={`${auditLogs.length} Catatan`} tone="neutral" mono />
        </div>

        {recentLogs.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-[#5A6065]">
            Belum ada aktivitas operasional tercatat.
          </div>
        ) : (
          <div className="divide-y divide-alora-border">
            {recentLogs.map((log) => (
              <div key={log.id} className="space-y-1 px-4 py-3 hover:bg-alora-linen/50 sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#14171A]">
                      {log.actorName}
                    </span>
                    <StatusBadge
                      label={ROLE_PERMISSIONS[log.actorRole]?.shortBadge ?? log.actorRole}
                      tone="neutral"
                      mono
                    />
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[#5A6065]">
                    {formatDateWib(log.createdAt, true)}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#474D52]">{log.summary}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
