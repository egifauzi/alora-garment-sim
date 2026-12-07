import React from 'react';
import { Activity, ClipboardList } from 'lucide-react';
import { EmptyState, EntityThumbnail, StatusBadge, buildSpkMotifSwatchStack } from '../../components/shared';
import type { BadgeTone } from '../../components/shared';
import type {
  AuditLogEntry,
  ButtoningAssignment,
  FabricMotif,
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
  fabricMotifs?: FabricMotif[];
  fabricRolls: FabricRoll[];
  sewingAssignments: SewingAssignment[];
  buttoningAssignments?: ButtoningAssignment[];
  qcInspections: QcInspection[];
  fgBatches: FinishedGoodsBatch[];
  outboundLogs: OutboundLog[];
  auditLogs: AuditLogEntry[];
}

const SPK_STATUS_BADGE: Record<SpkStatus, { label: string; tone: BadgeTone }> = {
  planned: { label: 'Terjadwal', tone: 'neutral' },
  cutting: { label: 'Proses Cutting', tone: 'gold' },
  ditunda_kain_cacat: { label: 'Ditunda (Kain Cacat)', tone: 'warning' },
  in_progress: { label: 'Berjalan', tone: 'navy' },
  partial_warehouse: { label: 'Sebagian Gudang', tone: 'info' },
  completed: { label: 'Selesai', tone: 'success' },
  cancelled: { label: 'Batal', tone: 'danger' },
};

const SPK_STATUS_ACCENT: Record<SpkStatus, string> = {
  planned: 'border-l-alora-planned',
  cutting: 'border-l-alora-gold',
  ditunda_kain_cacat: 'border-l-alora-warning',
  in_progress: 'border-l-alora-navy',
  partial_warehouse: 'border-l-alora-info',
  completed: 'border-l-alora-success',
  cancelled: 'border-l-alora-danger',
};

const countTone = (val: number, activeCls: string, passiveCls = 'text-[#526071]') =>
  val > 0 ? activeCls : passiveCls;

const SpkPipelineColGroup: React.FC = () => (
  <colgroup>
    <col className="w-[24%]" />
    <col className="w-[11%]" />
    <col className="w-[8%]" />
    <col className="w-[8%]" />
    <col className="w-[11%]" />
    <col className="w-[9%]" />
    <col className="w-[11%]" />
    <col className="w-[18%]" />
  </colgroup>
);

export const SpkPipelineAndAuditPanel: React.FC<SpkPipelineAndAuditPanelProps> = ({
  spks,
  spkMotifs,
  models,
  fabricMotifs = [],
  fabricRolls,
  sewingAssignments,
  buttoningAssignments = [],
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
    const buttonedPcs = buttoningAssignments
      .filter((ba) => ba.spkId === spk.id)
      .reduce((s, ba) => s + ba.qtyPcs, 0);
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
      modelCode: model?.modelCode,
      modelName: model?.modelName ?? spk.modelId,
      samplePhotoUrl: model?.samplePhotoUrl,
      swatchStack: buildSpkMotifSwatchStack({ spkId: spk.id, spkMotifs, fabricMotifs }),
      motifCount: motifs.length,
      rollsOut,
      cutPcs,
      sewnPcs,
      buttonedPcs,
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
              <h2 className="alora-type-subheading">Pantauan Progres SPK Produksi</h2>
              <p className="alora-type-caption mt-0.5">
                Alur fisik dari potong kain, jahit, lolos QC hingga siap jual.
              </p>
            </div>
          </div>
          <StatusBadge label={`${spks.length} SPK`} tone="navy" />
        </div>

        {enrichedSpks.length === 0 ? (
          <div className="p-4 sm:p-5">
            <EmptyState
              icon={<ClipboardList className="h-5 w-5 text-alora-navy" />}
              title="Belum Ada SPK Produksi"
              description="Belum ada SPK produksi yang diterbitkan."
            />
          </div>
        ) : (
          <>
            {/* Mobile Cards — Recessed Warm Stone tray with independent SPK cards */}
            <div className="space-y-3.5 bg-alora-stone/85 p-3.5 md:hidden">
              {enrichedSpks.map((row) => (
                <div
                  key={row.spk.id}
                  data-spk-card={row.spk.spkCode}
                  className={`space-y-2.5 overflow-hidden rounded-2xl border border-alora-border-strong border-l-4 ${SPK_STATUS_ACCENT[row.spk.status]} bg-white p-3.5 shadow-sm`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <EntityThumbnail
                        src={row.samplePhotoUrl}
                        fallbackSrc={row.swatchStack[0]?.src}
                        secondaryItems={row.swatchStack}
                        alt={row.modelName}
                        fallbackCode={row.modelCode ?? row.spk.spkCode}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-bold text-alora-navy">{row.spk.spkCode}</div>
                        <div className="text-sm font-bold text-[#14171A]">
                          {row.modelName}{' '}
                          <span className="text-xs font-normal tabular-nums text-[#334155]">
                            ({row.motifCount} motif • {row.rollsOut} roll)
                          </span>
                        </div>
                      </div>
                    </div>
                    <StatusBadge label={row.statusSpec.label} tone={row.statusSpec.tone} />
                  </div>
                  <div className="grid grid-cols-4 divide-x divide-alora-border rounded-xl border border-alora-border bg-alora-linen py-2 text-center text-xs">
                    <div className="px-1">
                      <div className="text-xs font-medium text-alora-muted">Potong</div>
                      <div className={`mt-0.5 tabular-nums ${countTone(row.cutPcs, 'font-bold text-alora-navy', 'font-medium text-[#526071]')}`}>
                        {row.cutPcs}
                      </div>
                    </div>
                    <div className="px-1">
                      <div className="text-xs font-medium text-alora-muted">Jahit</div>
                      <div className={`mt-0.5 tabular-nums ${countTone(row.sewnPcs, 'font-semibold text-[#14171A]', 'font-medium text-[#526071]')}`}>
                        {row.sewnPcs}
                      </div>
                    </div>
                    <div className="px-1">
                      <div className="text-xs font-medium text-alora-muted">QC A/B</div>
                      <div className="mt-0.5 tabular-nums">
                        <span className={countTone(row.qcGradeA, 'font-semibold text-alora-success-ink', 'font-medium text-[#526071]')}>{row.qcGradeA}</span>
                        <span className="text-[#526071]">/</span>
                        <span className={countTone(row.qcGradeB, 'font-semibold text-alora-warning-ink', 'font-medium text-[#526071]')}>{row.qcGradeB}</span>
                      </div>
                    </div>
                    <div className="px-1">
                      <div className="text-xs font-medium text-alora-muted">Siap/Kirim</div>
                      <div className="mt-0.5 tabular-nums">
                        <span className={countTone(row.fgReady, 'font-semibold text-[#14171A]', 'font-medium text-[#526071]')}>{row.fgReady}</span>
                        <span className="text-[#526071]">/</span>
                        <span className={countTone(row.shipped, 'font-semibold text-[#14171A]', 'font-medium text-[#526071]')}>{row.shipped}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-alora-border bg-alora-linen/75 px-2.5 py-1.5 text-xs tabular-nums">
                    <span className="font-medium text-alora-muted">Kancing</span>
                    {row.spk.titikKancing > 0 ? (
                      <span className={countTone(row.buttonedPcs, 'font-semibold text-[#14171A]')}>
                        {row.buttonedPcs}/{row.sewnPcs} Pcs{' '}
                        <span className="font-normal text-alora-passive">({row.spk.titikKancing} titik)</span>
                      </span>
                    ) : (
                      <span className="text-alora-passive">—</span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Card-Table — Shared Deep Navy header + independent SPK cards */}
            <div className="hidden overflow-x-auto bg-alora-stone/85 p-4 md:block">
              <div className="min-w-[720px] space-y-3">
                <div className="overflow-hidden rounded-xl border border-alora-navy bg-alora-navy">
                  <table className="w-full table-fixed border-collapse text-left text-xs">
                    <SpkPipelineColGroup />
                    <thead>
                      <tr className="border-b border-alora-gold/40 text-xs font-semibold tracking-[0.01em] text-white">
                        <th className="px-3.5 py-2.5">Kode SPK &amp; Model</th>
                        <th className="px-2.5 py-2.5 text-right">Motif / Roll</th>
                        <th className="px-2.5 py-2.5 text-right">Potong</th>
                        <th className="px-2.5 py-2.5 text-right">Jahit</th>
                        <th className="px-2.5 py-2.5 text-right">Kancing</th>
                        <th className="px-2.5 py-2.5 text-right">QC (A / B)</th>
                        <th className="px-2.5 py-2.5 text-right">Ready / Kirim</th>
                        <th className="px-3 py-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                  </table>
                </div>

                <div className="space-y-3">
                  {enrichedSpks.map((row) => (
                    <div
                      key={row.spk.id}
                      data-spk-card={row.spk.spkCode}
                      className={`overflow-hidden rounded-xl border border-alora-border-strong border-l-4 ${SPK_STATUS_ACCENT[row.spk.status]} bg-white shadow-sm`}
                    >
                      <table className="alora-type-table w-full table-fixed border-collapse text-left">
                        <SpkPipelineColGroup />
                        <tbody>
                          <tr className="transition-colors duration-150 hover:bg-alora-linen/70">
                            <td className="px-3.5 py-3">
                              <div className="flex items-center gap-2.5">
                                <EntityThumbnail
                                  src={row.samplePhotoUrl}
                                  fallbackSrc={row.swatchStack[0]?.src}
                                  secondaryItems={row.swatchStack}
                                  alt={row.modelName}
                                  fallbackCode={row.modelCode ?? row.spk.spkCode}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="font-mono text-xs font-bold text-alora-navy">{row.spk.spkCode}</div>
                                  <div className="text-xs text-[#334155]">{row.modelName}</div>
                                </div>
                              </div>
                            </td>
                            <td className="px-2.5 py-3 text-right tabular-nums">
                              <span className={countTone(row.motifCount, 'text-[#334155]')}>{row.motifCount} mtf</span>
                              <span className="text-[#526071]"> / </span>
                              <span className={countTone(row.rollsOut, 'text-[#334155]')}>{row.rollsOut} roll</span>
                            </td>
                            <td className={`px-2.5 py-3 text-right tabular-nums ${countTone(row.cutPcs, 'font-semibold text-[#14171A]')}`}>
                              {formatQty(row.cutPcs, 'pcs')}
                            </td>
                            <td className={`px-2.5 py-3 text-right tabular-nums ${countTone(row.sewnPcs, 'font-semibold text-[#14171A]')}`}>
                              {formatQty(row.sewnPcs, 'pcs')}
                            </td>
                            <td className="px-2.5 py-3 text-right tabular-nums">
                              {row.spk.titikKancing > 0 ? (
                                <div className="leading-tight">
                                  <div className={countTone(row.buttonedPcs, 'font-semibold text-[#14171A]')}>
                                    {row.buttonedPcs}/{row.sewnPcs} Pcs
                                  </div>
                                  <div className="text-xs text-alora-passive">{row.spk.titikKancing} titik</div>
                                </div>
                              ) : (
                                <span className="text-alora-passive">—</span>
                              )}
                            </td>
                            <td className="px-2.5 py-3 text-right tabular-nums">
                              <span className={countTone(row.qcGradeA, 'font-semibold text-alora-success-ink')}>{row.qcGradeA}</span>
                              <span className="text-[#526071]"> / </span>
                              <span className={countTone(row.qcGradeB, 'font-semibold text-alora-warning-ink')}>{row.qcGradeB}</span>
                            </td>
                            <td className="px-2.5 py-3 text-right tabular-nums">
                              <span className={countTone(row.fgReady, 'font-semibold text-[#14171A]')}>{row.fgReady}</span>
                              <span className="text-[#526071]"> / </span>
                              <span className={countTone(row.shipped, 'font-semibold text-[#14171A]')}>{row.shipped}</span>
                              <span className={row.fgReady > 0 || row.shipped > 0 ? ' text-[#334155]' : ' text-[#526071]'}> pcs</span>
                            </td>
                            <td className="px-3 py-3 text-right">
                              <StatusBadge label={row.statusSpec.label} tone={row.statusSpec.tone} />
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              </div>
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
              <h2 className="alora-type-subheading">Aktivitas Terbaru Pabrik</h2>
              <p className="alora-type-caption mt-0.5">Catatan waktu Indonesia Barat (WIB).</p>
            </div>
          </div>
          <StatusBadge label={`${auditLogs.length} Catatan`} tone="neutral" />
        </div>

        {recentLogs.length === 0 ? (
          <div className="p-4 sm:p-5">
            <EmptyState
              icon={<Activity className="h-5 w-5 text-alora-navy" />}
              title="Belum Ada Aktivitas Tercatat"
              description="Belum ada aktivitas operasional tercatat."
            />
          </div>
        ) : (
          <div className="divide-y divide-alora-border">
            {recentLogs.map((log) => (
              <div key={log.id} className="space-y-1 px-4 py-3 transition-colors duration-150 hover:bg-alora-linen sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#14171A]">{log.actorName}</span>
                    <StatusBadge
                      label={ROLE_PERMISSIONS[log.actorRole]?.shortBadge ?? log.actorRole}
                      tone="neutral"
                    />
                  </div>
                  <span className="text-xs tabular-nums text-[#334155]">
                    {formatDateWib(log.createdAt, true)}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#334155]">{log.summary}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
