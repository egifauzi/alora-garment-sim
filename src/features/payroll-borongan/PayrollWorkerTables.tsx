import React, { useEffect, useMemo, useReducer, useState } from 'react';
import { AlertCircle, Users } from 'lucide-react';
import { EmptyState, ListLoadMoreBar, ListSearchBar, StatusBadge } from '../../components/shared';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import type {
  ActionResult,
  CompanySettings,
  FabricMotif,
  MasterModel,
  PieceRateLedgerRow,
  ProductionSpk,
  SpkMotifItem,
  UserProfile,
  WorkerPayrollSummary,
} from '../../types';
import type { AdjustPieceRateLedgerRowPayload } from '../../store/storeTypes';
import { formatQty, formatRp, toWibDateKey } from '../../utils/formatters';
import { PayrollWorkerDesktopTable } from './PayrollWorkerDesktopTable';
import { WorkerMobileLedgerCards, type PayrollRowDraft } from './WorkerMobileLedgerCards';

export const PAYROLL_WORKER_PAGE_STEP = 25;

export interface PayrollListPageState {
  query: string;
  limit: number;
}

export type PayrollListPageAction =
  | { type: 'query'; query: string }
  | { type: 'load_more' }
  | { type: 'reset_limit' };

export function reducePayrollListPageState(
  state: PayrollListPageState,
  action: PayrollListPageAction
): PayrollListPageState {
  if (action.type === 'query') return { query: action.query, limit: PAYROLL_WORKER_PAGE_STEP };
  if (action.type === 'reset_limit') {
    return state.limit === PAYROLL_WORKER_PAGE_STEP
      ? state
      : { query: state.query, limit: PAYROLL_WORKER_PAGE_STEP };
  }
  return { query: state.query, limit: state.limit + PAYROLL_WORKER_PAGE_STEP };
}

export function resolvePayrollIncludePaidFromDate(params: {
  currentFromDate: string;
  autoUnpaidFromDate: string;
  ledger: readonly PieceRateLedgerRow[];
  fromDateManuallyEdited: boolean;
}): string {
  if (params.fromDateManuallyEdited) return params.currentFromDate;
  const paidDays = params.ledger
    .filter((r) => r.status === 'paid')
    .map((r) => toWibDateKey(r.earnedAt));
  if (paidDays.length === 0) return params.currentFromDate;
  const earliestPaid = paidDays.reduce((a, b) => (a < b ? a : b));
  return params.currentFromDate > earliestPaid &&
    params.currentFromDate >= params.autoUnpaidFromDate
    ? earliestPaid
    : params.currentFromDate;
}

const WORKER_TYPE_LABEL: Record<string, string> = {
  penjahit_internal: 'Penjahit Internal',
  cmt_maklon: 'CMT Maklon',
  operator_kancing: 'Operator Kancing',
};

interface PayrollWorkerSectionProps {
  title: string;
  subtitle: string;
  groups: WorkerPayrollSummary[];
  isButtonSection: boolean;
  draft: PayrollRowDraft | null;
  spkMap: Map<string, ProductionSpk>;
  spkMotifMap: Map<string, SpkMotifItem>;
  modelMap: Map<string, MasterModel>;
  motifMap: Map<string, FabricMotif>;
  currentUser: UserProfile;
  companySettings?: CompanySettings;
  initialSearch?: string;
  isSubmitting: boolean;
  submitError: string | null;
  onBeginEdit: (row: PieceRateLedgerRow) => void;
  onChangeDraft: (next: PayrollRowDraft | null) => void;
  onSaveEdit: () => void;
}

const PayrollWorkerSection: React.FC<PayrollWorkerSectionProps> = ({
  title, subtitle, groups, isButtonSection, draft, spkMap, spkMotifMap,
  modelMap, motifMap, currentUser, companySettings, initialSearch = '',
  isSubmitting, submitError, onBeginEdit, onChangeDraft, onSaveEdit,
}) => {
  const [pageState, dispatchPage] = useReducer(reducePayrollListPageState, {
    query: initialSearch,
    limit: PAYROLL_WORKER_PAGE_STEP,
  });

  useEffect(() => {
    dispatchPage({ type: 'reset_limit' });
  }, [pageState.query, groups]);

  const filteredGroups = useMemo(() => {
    const q = pageState.query.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((worker) => {
      const typeLabel = WORKER_TYPE_LABEL[worker.workerType] ?? worker.workerType;
      if (
        worker.workerCode.toLowerCase().includes(q) ||
        worker.workerName.toLowerCase().includes(q) ||
        worker.mandorGroup.toLowerCase().includes(q) ||
        typeLabel.toLowerCase().includes(q)
      ) {
        return true;
      }
      return worker.rows.some((row) => {
        const spk = spkMap.get(row.spkId);
        const sm = spkMotifMap.get(row.spkMotifId);
        const model = modelMap.get(row.modelId);
        const motif = sm ? motifMap.get(sm.motifId) : undefined;
        return Boolean(
          spk?.spkCode.toLowerCase().includes(q) ||
            model?.modelCode.toLowerCase().includes(q) ||
            model?.modelName.toLowerCase().includes(q) ||
            motif?.motifCode.toLowerCase().includes(q) ||
            motif?.motifName.toLowerCase().includes(q)
        );
      });
    });
  }, [groups, pageState.query, spkMap, spkMotifMap, modelMap, motifMap]);

  const visibleGroups = useMemo(() => filteredGroups.slice(0, pageState.limit), [filteredGroups, pageState.limit]);

  return (
    <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <div>
          <h2 className="alora-type-subheading">{title}</h2>
          <p className="alora-type-caption mt-0.5">{subtitle}</p>
        </div>
        <StatusBadge label={`${groups.length} Pekerja`} tone="navy" />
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
        <>
          <ListSearchBar
            value={pageState.query}
            onChange={(q) => dispatchPage({ type: 'query', query: q })}
            placeholder="Cari kode/nama pekerja, mandor, spesialisasi, atau SPK/model/motif..."
            ariaLabel={`Cari pekerja pada ${title}`}
            shownCount={filteredGroups.length}
            totalCount={groups.length}
            unitLabel="pekerja"
          />

          {filteredGroups.length === 0 ? (
            <div className="p-4 sm:p-5">
              <EmptyState
                title="Tidak ada pekerja sesuai pencarian."
                description="Ubah atau bersihkan kata kunci pencarian pekerja atau seri SPK."
              />
            </div>
          ) : (
            <>
              <div className="md:max-h-[65vh] md:overflow-y-auto md:overflow-x-auto">
                <div className="divide-y divide-alora-border">
                  {visibleGroups.map((worker) => {
                    const hasActiveDraft = Boolean(draft && worker.rows.some((r) => r.id === draft.rowId));
                    const isWorkerBusy = isSubmitting && hasActiveDraft;
                    return (
                    <div key={worker.workerId} className="space-y-3 p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-alora-navy">{worker.workerCode}</span>
                          <span className="text-sm font-bold text-[#14171A]">{worker.workerName}</span>
                          <StatusBadge
                            label={WORKER_TYPE_LABEL[worker.workerType] ?? worker.workerType}
                            tone={worker.workerType === 'cmt_maklon' ? 'gold' : 'neutral'}
                          />
                          <span className="text-xs text-[#334155]">({worker.mandorGroup})</span>
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                          <span className="tabular-nums text-[#334155]">
                            {formatQty(worker.totalPcs, 'pcs')}
                            {isButtonSection ? ` • ${formatQty(worker.totalPoints, 'titik')}` : ''}
                          </span>
                          <span className="font-display text-sm font-bold tabular-nums text-alora-navy">
                            {formatRp(worker.netPayRp, currentUser)}
                          </span>
                        </div>
                      </div>

                      {isWorkerBusy && (
                        <div role="status" className="rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs font-medium text-alora-navy">
                          Menyimpan perubahan tarif ke server...
                        </div>
                      )}

                      {hasActiveDraft && submitError && (
                        <div role="alert" className="flex items-start gap-2 rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3 py-2 text-xs font-medium text-alora-danger-ink">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-alora-danger" aria-hidden="true" />
                          <span>{submitError}</span>
                        </div>
                      )}

                      <fieldset
                        disabled={isWorkerBusy}
                        aria-busy={isWorkerBusy || undefined}
                        className="m-0 min-w-0 border-0 p-0 disabled:opacity-65"
                      >
                        <WorkerMobileLedgerCards
                          rows={worker.rows} isButtonSection={isButtonSection} draft={draft}
                          spkMap={spkMap} spkMotifMap={spkMotifMap} modelMap={modelMap} motifMap={motifMap}
                          currentUser={currentUser} companySettings={companySettings}
                          onBeginEdit={onBeginEdit} onChangeDraft={onChangeDraft} onSaveEdit={onSaveEdit}
                        />

                        <PayrollWorkerDesktopTable
                          rows={worker.rows} isButtonSection={isButtonSection} draft={draft}
                          spkMap={spkMap} spkMotifMap={spkMotifMap} modelMap={modelMap} motifMap={motifMap}
                          currentUser={currentUser} companySettings={companySettings}
                          onBeginEdit={onBeginEdit} onChangeDraft={onChangeDraft} onSaveEdit={onSaveEdit}
                        />
                      </fieldset>
                    </div>
                    );
                  })}
                </div>
              </div>

              <ListLoadMoreBar
                shownCount={visibleGroups.length} totalCount={filteredGroups.length}
                step={PAYROLL_WORKER_PAGE_STEP} unitLabel="pekerja"
                onLoadMore={() => dispatchPage({ type: 'load_more' })}
              />
            </>
          )}
        </>
      )}
    </section>
  );
};

interface PayrollWorkerTablesProps {
  tailors: WorkerPayrollSummary[];
  buttoners: WorkerPayrollSummary[];
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  currentUser: UserProfile;
  companySettings?: CompanySettings;
  initialSearch?: string;
  pendingEditDraft?: PayrollRowDraft | null;
  onConsumePendingEditDraft?: () => void;
  onAdjustRow: (params: AdjustPieceRateLedgerRowPayload) => ActionResult;
  onFeedback: (res: ActionResult<unknown>) => void;
}

export const PayrollWorkerTables: React.FC<PayrollWorkerTablesProps> = ({
  tailors, buttoners, spks, spkMotifs, models, fabricMotifs, currentUser, companySettings, initialSearch = '',
  pendingEditDraft, onConsumePendingEditDraft, onAdjustRow, onFeedback,
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } = useConfirmedMutation();
  const [draft, setDraft] = useState<PayrollRowDraft | null>(null);

  useEffect(() => {
    if (!pendingEditDraft) return;
    clearSubmitError();
    setDraft(pendingEditDraft);
    onConsumePendingEditDraft?.();
  }, [pendingEditDraft, onConsumePendingEditDraft, clearSubmitError]);

  useEffect(() => {
    if (!draft || isSubmitting) return;
    const stillUnpaid = [...tailors, ...buttoners].some((w) =>
      w.rows.some((r) => r.id === draft.rowId && r.status === 'unpaid')
    );
    if (!stillUnpaid) setDraft(null);
  }, [tailors, buttoners, draft, isSubmitting]);

  const spkMap = useMemo(() => new Map(spks.map((s) => [s.id, s])), [spks]);
  const spkMotifMap = useMemo(() => new Map(spkMotifs.map((sm) => [sm.id, sm])), [spkMotifs]);
  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const motifMap = useMemo(() => new Map(fabricMotifs.map((fm) => [fm.id, fm])), [fabricMotifs]);

  const beginEdit = (row: PieceRateLedgerRow) => {
    if (isSubmitting) return;
    clearSubmitError();
    setDraft({
      rowId: row.id,
      unitRateRp: String(row.unitRateRp),
      adjustmentRp: String(row.adjustmentRp),
      adjustmentNote: row.adjustmentNote ?? '',
    });
  };

  const handleChangeDraft = (next: PayrollRowDraft | null) => {
    if (isSubmitting) return;
    clearSubmitError();
    setDraft(next);
  };

  const saveEdit = () => {
    if (!draft || isSubmitting) return;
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
    const currentDraft = draft;
    runConfirmedMutation({
      mutate: () =>
        onAdjustRow({
          rowId: currentDraft.rowId,
          unitRateRp: parsedRate,
          adjustmentRp: parsedAdj,
          adjustmentNote: cleanNote.length > 0 ? cleanNote : undefined,
          linkedRejectQcId: currentDraft.linkedRejectQcId,
        }),
      onConfirmed: (res) => {
        onFeedback(res);
        setDraft(null);
      },
      onRejected: (message) => {
        onFeedback({ ok: false, message });
      },
    });
  };

  const shared = {
    draft, spkMap, spkMotifMap, modelMap, motifMap, currentUser, companySettings, initialSearch,
    isSubmitting, submitError, onBeginEdit: beginEdit, onChangeDraft: handleChangeDraft, onSaveEdit: saveEdit,
  };

  return (
    <div className="space-y-6">
      <PayrollWorkerSection
        title="Daftar Upah Penjahit Internal & Mitra CMT"
        subtitle="Otomatis dihitung dari baju lolos QC. Tarif satuan maupun koreksi dapat disesuaikan langsung per baris."
        groups={tailors} isButtonSection={false} {...shared}
      />
      <PayrollWorkerSection
        title="Daftar Upah Operator Kancing (Pcs x Titik Kancing)"
        subtitle="Mendukung pengerjaan lubang + pasang 1 orang maupun dibagi ke dua operator terpisah."
        groups={buttoners} isButtonSection={true} {...shared}
      />
    </div>
  );
};
