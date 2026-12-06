import React from 'react';
import type {
  FabricMotif,
  MasterModel,
  ProductionSpk,
  QcInspection,
  SewingAssignment,
  SpkMotifItem,
  Worker,
} from '../../types';
import { buildSpkMotifSwatchStack, EmptyState, EntityThumbnail } from '../../components/shared';
import { formatDateWib, formatQty } from '../../utils/formatters';

export interface InspectableAssignmentRow {
  assignment: SewingAssignment;
  uninspectedPcs: number;
}

export interface QcQueueSidebarProps {
  canWrite?: boolean;
  rows: InspectableAssignmentRow[];
  selectedId?: string;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  workers: Worker[];
  onSelect: (assignmentId: string) => void;
}

export const QcQueueSidebar: React.FC<QcQueueSidebarProps> = ({
  canWrite = true,
  rows,
  selectedId,
  spks,
  spkMotifs,
  models,
  fabricMotifs,
  workers,
  onSelect,
}) => (
  <div
    className={`rounded-2xl border border-alora-border bg-white shadow-2xs ${
      canWrite ? 'lg:col-span-5' : 'lg:col-span-12'
    }`}
  >
    <div className="rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
      <h2 className="alora-type-subheading">
        {canWrite ? 'Pilih Garapan Penjahit' : 'Antrean Garapan Menunggu Final QC'}
      </h2>
    </div>
    {rows.length === 0 ? (
      <div className="p-4">
        <EmptyState
          title="Belum ada garapan jahit untuk diperiksa."
          description={
            canWrite
              ? 'Bagikan garapan penjahit terlebih dahulu agar muncul di antrean Final QC.'
              : 'Belum ada garapan penjahit yang menunggu pemeriksaan Final QC.'
          }
        />
      </div>
    ) : (
      <div className="max-h-60 divide-y divide-alora-border overflow-y-auto lg:max-h-[460px]">
        {rows.map(({ assignment, uninspectedPcs }) => {
          const s = spks.find((x) => x.id === assignment.spkId);
          const sm = spkMotifs.find((x) => x.id === assignment.spkMotifId);
          const mtf = sm ? fabricMotifs.find((x) => x.id === sm.motifId) : undefined;
          const mdl = s ? models.find((x) => x.id === s.modelId) : undefined;
          const motifStack = mdl
            ? buildSpkMotifSwatchStack({
                spkId: assignment.spkId,
                spkMotifs,
                fabricMotifs,
                activeSpkMotifId: assignment.spkMotifId,
              })
            : undefined;
          const wrk = workers.find((x) => x.id === assignment.workerId);
          const isSelected = assignment.id === selectedId;
          const rowContent = (
            <>
              <div className="flex min-w-0 items-center gap-2.5">
                <EntityThumbnail
                  src={mdl?.samplePhotoUrl}
                  alt={mdl?.modelName ?? s?.spkCode ?? ''}
                  secondarySrc={mtf?.photoUrl}
                  secondaryAlt={mtf?.motifName}
                  secondaryItems={motifStack}
                  fallbackCode={mdl?.modelCode}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-bold text-alora-navy">{s?.spkCode}</span>
                    <span className="font-semibold text-[#14171A]">{mdl?.modelName}</span>
                  </div>
                  <div className="mt-0.5 text-[#334155]">{mtf?.motifName} ({mtf?.colorVariant})</div>
                  <div className="mt-0.5 text-xs tabular-nums text-[#334155]">
                    {wrk?.fullName} • {(s?.titikKancing ?? 0) > 0 ? `${s?.titikKancing} Titik` : 'Tanpa Kancing'}
                    {!canWrite ? ` • ${formatDateWib(assignment.assignedAt)}` : ''}
                  </div>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <span
                  className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                    uninspectedPcs > 0 ? 'bg-alora-navy text-white' : 'bg-alora-success-soft text-alora-success-ink'
                  }`}
                >
                  {uninspectedPcs} Pcs
                </span>
                <div className="mt-0.5 text-xs text-[#334155]">Belum QC</div>
              </div>
            </>
          );

          if (!canWrite) {
            return (
              <div
                key={assignment.id}
                className="flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs"
              >
                {rowContent}
              </div>
            );
          }

          return (
            <button
              key={assignment.id}
              type="button"
              onClick={() => onSelect(assignment.id)}
              className={`alora-card-interactive flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs ${
                isSelected ? 'border-l-4 border-l-alora-navy bg-alora-stone' : 'hover:bg-alora-linen'
              }`}
            >
              {rowContent}
            </button>
          );
        })}
      </div>
    )}
  </div>
);

export const QcInspectionHistoryTable: React.FC<{
  qcInspections: QcInspection[];
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  fabricMotifs: FabricMotif[];
  sewingAssignments: SewingAssignment[];
  workers: Worker[];
}> = ({ qcInspections, spks, spkMotifs, fabricMotifs, sewingAssignments, workers }) => (
  <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
    <div className="rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
      <h3 className="alora-type-subheading">
        Riwayat Pemeriksaan QC ({qcInspections.length})
      </h3>
    </div>

    {qcInspections.length === 0 ? (
      <div className="p-4">
        <EmptyState
          title="Belum ada riwayat pemeriksaan QC."
          description="Hasil sortir Grade A, Rework, dan Grade B akan tercatat di riwayat ini."
        />
      </div>
    ) : (
      <>
        <div className="divide-y divide-alora-border md:hidden">
          {qcInspections.map((q) => {
            const spk = spks.find((s) => s.id === q.spkId);
            const sm = spkMotifs.find((m) => m.id === q.spkMotifId);
            const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
            const sa = sewingAssignments.find((s) => s.id === q.sewingAssignmentId);
            const wrk = sa ? workers.find((w) => w.id === sa.workerId) : undefined;
            return (
              <div key={q.id} className="space-y-1.5 p-4 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <EntityThumbnail
                      src={mtf?.photoUrl}
                      alt={mtf?.motifName ?? spk?.spkCode ?? ''}
                      fallbackCode={mtf?.motifCode}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[#14171A]">
                        <span className="font-mono font-bold text-alora-navy">{spk?.spkCode}</span> — {mtf?.motifName}
                      </div>
                      <div className="font-medium text-[#14171A]">{wrk?.fullName ?? '-'}</div>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs tabular-nums text-[#334155]">
                    {formatDateWib(q.inspectedAt)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 text-xs tabular-nums">
                  <span className="font-bold text-alora-success">Grade A: {q.passedGradeAPcs}</span>
                  <span className="text-alora-warning-ink">• Rwk: {q.reworkSeamPcs + q.reworkPanelPcs}</span>
                  <span className="font-bold text-alora-danger">• Grade B: {q.gradeBKainPcs + q.gradeBJahitPcs}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left alora-type-table">
            <thead>
              <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                <th className="px-4 py-2.5">Waktu</th>
                <th className="px-4 py-2.5">SPK &amp; Motif</th>
                <th className="px-4 py-2.5">Penjahit</th>
                <th className="px-4 py-2.5 text-right">Grade A</th>
                <th className="px-4 py-2.5 text-right">Rework (0m / Panel)</th>
                <th className="px-4 py-2.5 text-right">Grade B (Kain / Jahit)</th>
                <th className="px-4 py-2.5">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-alora-border">
              {qcInspections.map((q) => {
                const spk = spks.find((s) => s.id === q.spkId);
                const sm = spkMotifs.find((m) => m.id === q.spkMotifId);
                const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
                const sa = sewingAssignments.find((s) => s.id === q.sewingAssignmentId);
                const wrk = sa ? workers.find((w) => w.id === sa.workerId) : undefined;

                return (
                  <tr key={q.id} className="hover:bg-alora-linen">
                    <td className="px-4 py-2.5 tabular-nums text-[#334155]">{formatDateWib(q.inspectedAt, true)}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <EntityThumbnail
                          src={mtf?.photoUrl}
                          alt={mtf?.motifName ?? spk?.spkCode ?? ''}
                          fallbackCode={mtf?.motifCode}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <span className="font-mono text-xs font-semibold text-alora-navy">{spk?.spkCode}</span>{' '}
                          <span className="text-[#14171A]">{mtf?.motifName}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-[#14171A]">{wrk?.fullName ?? '-'}</td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums text-alora-success">{q.passedGradeAPcs}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-alora-warning-ink">
                      {q.reworkSeamPcs} / {q.reworkPanelPcs} {q.permakMetersUsed > 0 ? `(${formatQty(q.permakMetersUsed, 'm')})` : ''}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-alora-danger">
                      {q.gradeBKainPcs} / {q.gradeBJahitPcs}
                    </td>
                    <td className="px-4 py-2.5 text-[#334155]">{q.notes || '—'}</td>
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
