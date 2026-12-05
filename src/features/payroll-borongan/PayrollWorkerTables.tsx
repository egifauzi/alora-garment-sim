import React, { useEffect, useState } from 'react';
import { Check, Edit3, Lock, Users, X } from 'lucide-react';
import { EmptyState, NumericInput, StatusBadge } from '../../components/shared';
import { computePieceRateGrossRp } from '../../domain/payrollEngine';
import type {
  ActionResult,
  FabricMotif,
  MasterModel,
  PieceRateLedgerRow,
  PieceRateRoleCategory,
  ProductionSpk,
  SpkMotifItem,
  UserProfile,
  WorkerPayrollSummary,
} from '../../types';
import { formatDateWib, formatQty, formatRp } from '../../utils/formatters';
import {
  WorkerMobileLedgerCards,
  type PayrollRowDraft,
} from './WorkerMobileLedgerCards';

interface PayrollWorkerTablesProps {
  tailors: WorkerPayrollSummary[];
  buttoners: WorkerPayrollSummary[];
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  currentUser: UserProfile;
  onAdjustRow: (params: {
    rowId: string;
    unitRateRp?: number;
    adjustmentRp: number;
    adjustmentNote?: string;
  }) => ActionResult;
  onFeedback: (res: ActionResult<unknown>) => void;
}

const ROLE_CATEGORY_LABEL: Record<PieceRateRoleCategory, string> = {
  sewing: 'Jahit / CMT',
  button_lubang: 'Lubang Kancing',
  button_pasang: 'Pasang Kancing',
  button_combined: 'Lubang + Pasang',
};

const WORKER_TYPE_LABEL: Record<string, string> = {
  penjahit_internal: 'Penjahit Internal',
  cmt_maklon: 'CMT Maklon',
  operator_kancing: 'Operator Kancing',
};

export const PayrollWorkerTables: React.FC<PayrollWorkerTablesProps> = ({
  tailors,
  buttoners,
  spks,
  spkMotifs,
  models,
  fabricMotifs,
  currentUser,
  onAdjustRow,
  onFeedback,
}) => {
  const [draft, setDraft] = useState<PayrollRowDraft | null>(null);

  useEffect(() => {
    if (!draft) return;
    const stillUnpaid = [...tailors, ...buttoners].some((w) =>
      w.rows.some((r) => r.id === draft.rowId && r.status === 'unpaid')
    );
    if (!stillUnpaid) setDraft(null);
  }, [tailors, buttoners, draft]);

  const spkMap = new Map(spks.map((s) => [s.id, s]));
  const spkMotifMap = new Map(spkMotifs.map((sm) => [sm.id, sm]));
  const modelMap = new Map(models.map((m) => [m.id, m]));
  const motifMap = new Map(fabricMotifs.map((fm) => [fm.id, fm]));

  const beginEdit = (row: PieceRateLedgerRow) => {
    setDraft({
      rowId: row.id,
      unitRateRp: String(row.unitRateRp),
      adjustmentRp: String(row.adjustmentRp),
      adjustmentNote: row.adjustmentNote ?? '',
    });
  };

  const saveEdit = () => {
    if (!draft) return;
    const trimmedRate = draft.unitRateRp.trim();
    const parsedRate = Number(trimmedRate);
    if (trimmedRate === '' || !Number.isFinite(parsedRate) || parsedRate < 0) {
      onFeedback({ ok: false, message: 'Masukkan angka tarif satuan yang valid.' });
      return;
    }
    const trimmedAdj = draft.adjustmentRp.trim();
    const parsedAdj = trimmedAdj === '' ? 0 : Number(trimmedAdj);
    if (!Number.isFinite(parsedAdj)) {
      onFeedback({ ok: false, message: 'Masukkan angka penyesuaian upah yang valid.' });
      return;
    }
    const cleanNote = draft.adjustmentNote.trim();
    if (parsedAdj === 0 && cleanNote.length > 0) {
      onFeedback({ ok: false, message: 'Catatan penyesuaian wajib disertai nominal (bukan Rp 0).' });
      return;
    }
    const res = onAdjustRow({
      rowId: draft.rowId,
      unitRateRp: parsedRate,
      adjustmentRp: parsedAdj,
      adjustmentNote: cleanNote.length > 0 ? cleanNote : undefined,
    });
    onFeedback(res);
    if (res.ok) setDraft(null);
  };

  const renderSection = (
    title: string,
    subtitle: string,
    groups: WorkerPayrollSummary[],
    isButtonSection: boolean
  ) => (
    <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <div>
          <h2 className="alora-type-subheading">{title}</h2>
          <p className="alora-type-caption mt-0.5">{subtitle}</p>
        </div>
        <StatusBadge label={`${groups.length} Pekerja`} tone="navy" mono />
      </div>

      {groups.length === 0 ? (
        <div className="p-4 sm:p-5">
          <EmptyState
            icon={<Users className="h-5 w-5 text-alora-navy" />}
            title="Tidak Ada Catatan Upah"
            description="Tidak ada catatan upah pada kategori dan rentang tanggal ini."
          />
        </div>
      ) : (
        <div className="divide-y divide-alora-border">
          {groups.map((worker) => (
            <div key={worker.workerId} className="space-y-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-alora-navy">
                    {worker.workerCode}
                  </span>
                  <span className="text-sm font-bold text-[#14171A]">
                    {worker.workerName}
                  </span>
                  <StatusBadge
                    label={WORKER_TYPE_LABEL[worker.workerType] ?? worker.workerType}
                    tone={worker.workerType === 'cmt_maklon' ? 'gold' : 'neutral'}
                  />
                  <span className="text-xs text-[#334155]">({worker.mandorGroup})</span>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <span className="font-mono tabular-nums text-[#334155]">
                    {formatQty(worker.totalPcs, 'pcs')}
                    {isButtonSection ? ` • ${formatQty(worker.totalPoints, 'titik')}` : ''}
                  </span>
                  <span className="font-mono text-sm font-bold tabular-nums text-alora-navy">
                    {formatRp(worker.netPayRp, currentUser)}
                  </span>
                </div>
              </div>

              <WorkerMobileLedgerCards
                rows={worker.rows}
                isButtonSection={isButtonSection}
                draft={draft}
                spkMap={spkMap}
                spkMotifMap={spkMotifMap}
                modelMap={modelMap}
                motifMap={motifMap}
                currentUser={currentUser}
                onBeginEdit={beginEdit}
                onChangeDraft={setDraft}
                onSaveEdit={saveEdit}
              />

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto rounded-xl border border-alora-border md:block">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-alora-gold/40 bg-alora-navy text-[11px] font-semibold uppercase tracking-wider text-white">
                      <th className="px-3.5 py-2.5">Tgl QC</th>
                      <th className="px-3.5 py-2.5">SPK / Model / Motif</th>
                      <th className="px-3.5 py-2.5">Peran &amp; Grade</th>
                      <th className="px-3.5 py-2.5 text-right">
                        {isButtonSection ? 'Pcs x Titik' : 'Qty Pcs'}
                      </th>
                      <th className="px-3.5 py-2.5 text-right">
                        {isButtonSection ? 'Tarif / Titik' : 'Tarif / Pcs'}
                      </th>
                      <th className="px-3.5 py-2.5 text-right">Penyesuaian (+/-)</th>
                      <th className="px-3.5 py-2.5 text-right">Total Upah</th>
                      <th className="px-3.5 py-2.5 text-right">Status / Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-alora-border bg-white">
                    {worker.rows.map((row) => {
                      const spk = spkMap.get(row.spkId);
                      const sm = spkMotifMap.get(row.spkMotifId);
                      const model = modelMap.get(row.modelId);
                      const motif = sm ? motifMap.get(sm.motifId) : undefined;
                      const isEditing = draft?.rowId === row.id;
                      const isPaid = row.status === 'paid';
                      const previewGross = isEditing
                        ? computePieceRateGrossRp({
                            roleCategory: row.roleCategory,
                            qtyPcs: row.qtyPcs,
                            titikKancing: row.titikKancing,
                            unitRateRp: Math.max(0, Number(draft.unitRateRp) || 0),
                            adjustmentRp: Number(draft.adjustmentRp) || 0,
                          })
                        : row.grossPayRp;

                      return (
                        <tr key={row.id} className="transition-colors duration-150 hover:bg-alora-linen">
                          <td className="whitespace-nowrap px-3.5 py-2.5 align-top font-mono text-[11px] tabular-nums text-[#334155]">
                            {formatDateWib(row.earnedAt)}
                          </td>
                          <td className="px-3.5 py-2.5 align-top">
                            <div className="font-mono font-semibold text-[#14171A]">
                              {spk?.spkCode ?? row.spkId}
                            </div>
                            <div className="text-[11px] text-[#334155]">
                              {model?.modelName ?? '-'} — {motif?.motifName ?? '-'}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 align-top">
                            <div className="font-medium text-[#14171A]">
                              {ROLE_CATEGORY_LABEL[row.roleCategory]}
                            </div>
                            <div className="font-mono text-[11px] text-[#334155]">
                              Grade {row.gradeAttributed}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 align-top text-right font-mono tabular-nums text-[#14171A]">
                            {isButtonSection
                              ? `${row.qtyPcs} x ${row.titikKancing} (${row.qtyPcs * row.titikKancing} ttk)`
                              : formatQty(row.qtyPcs, 'pcs')}
                          </td>
                          <td className="px-3.5 py-2.5 align-top text-right font-mono tabular-nums">
                            {isEditing ? (
                              <NumericInput
                                allowEmpty
                                formatThousands
                                min={0}
                                align="right"
                                ariaLabel="Tarif satuan Rp"
                                value={draft.unitRateRp === '' || !Number.isFinite(Number(draft.unitRateRp)) ? null : Number(draft.unitRateRp)}
                                onChange={(next) => setDraft({ ...draft, unitRateRp: String(next) })}
                                onChangeNullable={(next) =>
                                  setDraft({ ...draft, unitRateRp: next === null ? '' : String(next) })
                                }
                                className="ml-auto w-28"
                                inputClassName="min-h-9 rounded-lg border-alora-navy px-2 py-1 text-xs"
                              />
                            ) : (
                              formatRp(row.unitRateRp, currentUser)
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 align-top text-right">
                            {isEditing ? (
                              <div className="flex flex-col items-end gap-1">
                                <NumericInput
                                  allowEmpty
                                  allowNegative
                                  formatThousands
                                  align="right"
                                  ariaLabel="Penyesuaian upah Rp"
                                  value={draft.adjustmentRp === '' || !Number.isFinite(Number(draft.adjustmentRp)) ? null : Number(draft.adjustmentRp)}
                                  onChange={(next) => setDraft({ ...draft, adjustmentRp: String(next) })}
                                  onChangeNullable={(next) =>
                                    setDraft({ ...draft, adjustmentRp: next === null ? '' : String(next) })
                                  }
                                  placeholder="+/- Rp"
                                  className="w-28"
                                  inputClassName="min-h-9 rounded-lg px-2 py-1 text-xs"
                                />
                                <input
                                  type="text"
                                  aria-label="Catatan penyesuaian"
                                  value={draft.adjustmentNote}
                                  onChange={(e) =>
                                    setDraft({ ...draft, adjustmentNote: e.target.value })
                                  }
                                  placeholder="Catatan singkat"
                                  className="min-h-9 w-36 rounded-lg border border-alora-border-strong bg-white px-2 py-1 text-[11px]"
                                />
                              </div>
                            ) : (
                              <div>
                                <div
                                  className={`font-mono tabular-nums ${
                                    row.adjustmentRp > 0
                                      ? 'font-semibold text-alora-success'
                                      : row.adjustmentRp < 0
                                        ? 'font-semibold text-alora-danger'
                                        : 'text-[#526071]'
                                  }`}
                                >
                                  {row.adjustmentRp === 0
                                    ? 'Rp 0'
                                    : `${row.adjustmentRp > 0 ? '+' : ''}${formatRp(row.adjustmentRp, currentUser)}`}
                                </div>
                                {row.adjustmentRp !== 0 && row.adjustmentNote && (
                                  <div className="text-[11px] text-[#334155]">
                                    {row.adjustmentNote}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 align-top text-right font-mono font-bold tabular-nums text-[#14171A]">
                            {formatRp(previewGross, currentUser)}
                          </td>
                          <td className="px-3.5 py-2.5 align-top text-right">
                            {isPaid ? (
                              <span className="inline-flex items-center gap-1 rounded-lg border border-alora-success-border bg-alora-success-soft px-2.5 py-0.5 font-mono text-[11px] font-semibold text-alora-success-ink">
                                <Lock className="h-3 w-3" /> Lunas
                              </span>
                            ) : isEditing ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={saveEdit}
                                  className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-alora-navy px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-alora-navy-light"
                                >
                                  <Check className="h-3 w-3" /> Simpan
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDraft(null)}
                                  aria-label="Batal ubah tarif"
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-alora-border-strong bg-white text-[#334155]"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => beginEdit(row)}
                                className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-2.5 py-1 text-[11px] font-semibold text-alora-navy hover:bg-alora-linen"
                              >
                                <Edit3 className="h-3 w-3" /> Tarif / Koreksi
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-6">
      {renderSection(
        'Daftar Upah Penjahit Internal & Mitra CMT',
        'Otomatis dihitung dari baju lolos QC. Tarif satuan maupun koreksi dapat disesuaikan langsung per baris.',
        tailors,
        false
      )}
      {renderSection(
        'Daftar Upah Operator Kancing (Pcs x Titik Kancing)',
        'Mendukung pengerjaan lubang + pasang 1 orang maupun dibagi ke dua operator terpisah.',
        buttoners,
        true
      )}
    </div>
  );
};
