import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Edit3, FileCheck2 } from 'lucide-react';
import {
  ConfirmDialog,
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  NumericInput,
  StatusBadge,
  useFilterScopedLimit,
} from '../../components/shared';
import { SEED_WAREHOUSES } from '../../data/seedWarehouses';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import {
  isMultiWarehouseEnabled, type ActionResult, type FabricMotif, type FabricRoll,
  type FabricType, type FactoryValuationReport, type SuratJalanRetur, type UserProfile,
} from '../../types';
import { formatDateWib, formatQty, formatRp } from '../../utils/formatters';
import {
  buildConfirmedRollGroups,
  buildPendingFinanceGroups,
  filterRollPriceGroups,
  GrnPrintA4Modal,
  type AssetDisplayRow,
} from './GrnPrintA4Modal';
import { RollPriceCorrectionModal, type RollPriceCorrectionTarget } from './RollPriceCorrectionModal';
import { summarizeRollWarehouseDistribution } from './rollWarehouseDistribution';

export type { AssetDisplayRow };

const ROLL_PRICE_PAGE_STEP = 25;

interface PendingRollPriceAndPrintPanelProps {
  report: FactoryValuationReport;
  assetRows: AssetDisplayRow[];
  totalOnHandAndClaimRp: number;
  isBalanced: boolean;
  fabricRolls: FabricRoll[];
  fabricMotifs: FabricMotif[];
  fabricTypes?: FabricType[];
  suratJalanReturs?: SuratJalanRetur[];
  currentUser: UserProfile;
  pendingRollRevealSeq?: number;
  printOpen: boolean;
  onClosePrint: () => void;
  onSettleRollPrice: (rollIds: string[], pricePerYardRp: number) => ActionResult;
  onCorrectRollPrice: (params: { rollIds: string[]; newPricePerYardRp: number; reason?: string }) => ActionResult;
  onFeedback: (res: ActionResult<unknown>) => void;
}

export const PendingRollPriceAndPrintPanel: React.FC<PendingRollPriceAndPrintPanelProps> = ({
  report, assetRows, totalOnHandAndClaimRp, isBalanced, fabricRolls, fabricMotifs,
  fabricTypes = [], suratJalanReturs = [], currentUser, pendingRollRevealSeq = 0, printOpen, onClosePrint,
  onSettleRollPrice, onCorrectRollPrice, onFeedback,
}) => {
  const optionalStore = useOptionalAloraStore();
  const showWh = optionalStore ? isMultiWarehouseEnabled(optionalStore.companySettings) : true;
  const warehouses = optionalStore?.warehouses ?? SEED_WAREHOUSES;
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(optionalStore?.afterServerConfirm);
  const pendingSectionRef = useRef<HTMLElement | null>(null);
  useFormRevealAndFocus({
    targetRef: pendingSectionRef,
    revealSeq: pendingRollRevealSeq,
    firstFieldSelector: '#alora-first-pending-roll-price-input, input[role="spinbutton"]:not([disabled])',
  });
  const [priceInputs, setPriceInputs] = useState<Record<string, string>>({});
  const [showConfirmedList, setShowConfirmedList] = useState(true);
  const [pendingSearch, setPendingSearch] = useState('');
  const [confirmedSearch, setConfirmedSearch] = useState('');
  const [pendingLimit, loadMorePending] = useFilterScopedLimit(pendingSearch, ROLL_PRICE_PAGE_STEP);
  const [confirmedLimit, loadMoreConfirmed] = useFilterScopedLimit(confirmedSearch, ROLL_PRICE_PAGE_STEP);
  const [correctionTarget, setCorrectionTarget] = useState<RollPriceCorrectionTarget | null>(null);
  const [pendingSettlement, setPendingSettlement] = useState<{
    groupKey: string; label: string; arrivalDateLabel: string; rollIds: string[]; pricePerYardRp: number; locationSummary?: string;
  } | null>(null);

  const motifMap = useMemo(() => new Map(fabricMotifs.map((m) => [m.id, m])), [fabricMotifs]);
  const fabricTypeMap = useMemo(() => new Map(fabricTypes.map((f) => [f.id, f])), [fabricTypes]);
  const sjMap = useMemo(() => new Map(suratJalanReturs.map((sj) => [sj.id, sj.sjNumber])), [suratJalanReturs]);

  const pendingFinanceGroups = useMemo(() => buildPendingFinanceGroups(fabricRolls, motifMap), [fabricRolls, motifMap]);
  const confirmedGroups = useMemo(() => buildConfirmedRollGroups(fabricRolls, motifMap), [fabricRolls, motifMap]);

  const filteredPending = useMemo(
    () => filterRollPriceGroups(pendingFinanceGroups, pendingSearch, fabricTypeMap, sjMap),
    [pendingFinanceGroups, pendingSearch, fabricTypeMap, sjMap]
  );
  const filteredConfirmed = useMemo(
    () => filterRollPriceGroups(confirmedGroups, confirmedSearch, fabricTypeMap, sjMap),
    [confirmedGroups, confirmedSearch, fabricTypeMap, sjMap]
  );

  const visiblePending = useMemo(() => filteredPending.slice(0, pendingLimit), [filteredPending, pendingLimit]);
  const visibleConfirmed = useMemo(() => filteredConfirmed.slice(0, confirmedLimit), [filteredConfirmed, confirmedLimit]);

  useEffect(() => {
    if (
      pendingSettlement &&
      !isSubmitting &&
      !submitError &&
      !pendingFinanceGroups.some((g) => g.key === pendingSettlement.groupKey)
    ) {
      setPendingSettlement(null);
    }
  }, [pendingFinanceGroups, pendingSettlement, isSubmitting, submitError]);

  const handleConfirmSettlePrice = () => {
    if (!pendingSettlement) return;
    const { groupKey, rollIds, pricePerYardRp } = pendingSettlement;
    runConfirmedMutation({
      mutate: () => onSettleRollPrice(rollIds, pricePerYardRp),
      onConfirmed: (res) => {
        setPriceInputs((prev) => {
          const next = { ...prev };
          delete next[groupKey];
          return next;
        });
        onFeedback(res);
        setPendingSettlement(null);
      },
      onRejected: (message) => {
        onFeedback({ ok: false, message });
      },
    });
  };

  return (
    <>
      <section id="alora-pending-roll-price" ref={pendingSectionRef} className="alora-tactile-surface scroll-mt-28 overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <FileCheck2 className="h-4 w-4 text-alora-navy" />
            <div>
              <h3 className="alora-type-subheading">Konfirmasi Harga Faktur Kain Supplier</h3>
              <p className="alora-type-caption mt-0.5">
                {showWh
                  ? 'Lengkapi harga per yard bagi kiriman kain; otomatis memperbarui seluruh roll lintas gudang & SPK terkait.'
                  : 'Lengkapi harga per yard bagi kiriman kain; otomatis memperbarui seluruh roll & SPK terkait.'}
              </p>
            </div>
          </div>
          <StatusBadge
            label={pendingFinanceGroups.length > 0 ? `${pendingFinanceGroups.length} Kiriman Menunggu` : 'Semua Terkonfirmasi'}
            tone={pendingFinanceGroups.length > 0 ? 'warning' : 'success'}
          />
        </div>

        {pendingFinanceGroups.length === 0 ? (
          <div className="p-4 sm:p-5">
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5 text-alora-success" />}
              title="Semua Harga Faktur Terkonfirmasi"
              description="Seluruh roll kain di gudang telah memiliki harga faktur resmi."
            />
          </div>
        ) : (
          <>
            <ListSearchBar
              value={pendingSearch}
              onChange={setPendingSearch}
              placeholder="Cari supplier, motif, jenis bahan, nomor SJ, atau QR roll..."
              ariaLabel="Cari kiriman kain menunggu harga faktur"
              shownCount={filteredPending.length}
              totalCount={pendingFinanceGroups.length}
              unitLabel="kiriman"
            />
            {filteredPending.length === 0 ? (
              <div className="p-4 sm:p-5">
                <EmptyState
                  title="Tidak ada kiriman menunggu konfirmasi sesuai pencarian."
                  description="Ubah atau bersihkan kata kunci pencarian."
                />
              </div>
            ) : (
              <>
                <div className="md:max-h-[65vh] md:overflow-y-auto px-4 sm:px-5">
                  <div className="divide-y divide-alora-border">
                    {visiblePending.map((grp, idx) => {
                      const totalYards = grp.rolls.reduce((s, r) => s + r.yardInitial, 0);
                      const arrivalDateLabel = formatDateWib(grp.rolls[0].receivedAt);
                      const locDist = summarizeRollWarehouseDistribution(grp.rolls, warehouses);
                      const rawVal = priceInputs[grp.key] ?? '';
                      const priceInputId = idx === 0 ? 'alora-first-pending-roll-price-input' : `alora-pending-roll-price-${idx}`;
                      return (
                        <div key={grp.key} className="flex flex-col gap-3 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-start gap-2.5">
                            <EntityThumbnail src={grp.motif?.photoUrl} alt={grp.motif?.motifName ?? grp.motifLabel} fallbackCode={grp.motif?.motifCode} size="sm" />
                            <div className="min-w-0">
                              <div className="font-semibold text-[#14171A]">{grp.motifLabel}</div>
                              <div className="mt-0.5 text-xs tabular-nums text-[#334155]">
                                Supplier: {grp.supplierName} • Tgl Masuk: {arrivalDateLabel} • {grp.rolls.length} roll ({formatQty(totalYards, 'yd')})
                              </div>
                              {showWh && locDist.summaryText ? (
                                <div className="mt-1 inline-flex flex-wrap items-center gap-1 rounded-md border border-alora-border bg-alora-linen px-2 py-0.5 text-xs font-medium tabular-nums text-[#14171A]">
                                  <span>{locDist.summaryText}</span>
                                </div>
                              ) : null}
                            </div>
                          </div>
                          <div className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 sm:flex sm:w-auto sm:flex-row sm:gap-2">
                            <label htmlFor={priceInputId} className="sr-only">{`Harga faktur per yard Rp untuk ${grp.motifLabel}`}</label>
                            <NumericInput
                              id={priceInputId} name={`pendingRollPrice_${idx}`}
                              value={rawVal === '' ? null : Number(rawVal)} allowEmpty formatThousands min={1} placeholder="Harga / Yard (Rp)"
                              ariaLabel={`Harga faktur per yard Rp untuk ${grp.motifLabel}`}
                              onChange={(next) => setPriceInputs((prev) => ({ ...prev, [grp.key]: String(next) }))}
                              onChangeNullable={(next) => setPriceInputs((prev) => ({ ...prev, [grp.key]: next === null ? '' : String(next) }))}
                              className="w-full min-w-0 sm:w-44" inputClassName="rounded-xl bg-white px-3 text-xs sm:px-3.5"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const parsed = Number(rawVal);
                                if (!Number.isFinite(parsed) || parsed <= 0) {
                                  onFeedback({ ok: false, message: 'Masukkan harga faktur per yard lebih dari Rp 0.' });
                                  return;
                                }
                                clearSubmitError();
                                setPendingSettlement({
                                  groupKey: grp.key, label: grp.motifLabel, arrivalDateLabel,
                                  rollIds: grp.rolls.map((r) => r.id), pricePerYardRp: parsed,
                                  locationSummary: locDist.summaryText || undefined,
                                });
                              }}
                              className="inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-navy px-2.5 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light sm:px-4 sm:text-xs"
                            >
                              Simpan Harga Faktur
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <ListLoadMoreBar
                  shownCount={visiblePending.length} totalCount={filteredPending.length} step={ROLL_PRICE_PAGE_STEP} unitLabel="kiriman"
                  onLoadMore={loadMorePending}
                />
              </>
            )}
          </>
        )}

        {confirmedGroups.length > 0 && (
          <div className="border-t border-alora-border">
            <button
              type="button" aria-expanded={showConfirmedList}
              onClick={() => setShowConfirmedList((prev) => !prev)}
              className="flex min-h-11 w-full items-center justify-between gap-2 bg-alora-linen px-4 py-3 text-left transition-colors hover:bg-alora-stone sm:px-5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#14171A]">Koreksi Harga Faktur Terkonfirmasi</span>
                <StatusBadge label={`${confirmedGroups.length} Lot Kiriman`} tone="neutral" />
              </div>
              {showConfirmedList ? <ChevronUp className="h-4 w-4 text-[#334155]" /> : <ChevronDown className="h-4 w-4 text-[#334155]" />}
            </button>

            {showConfirmedList && (
              <>
                <ListSearchBar
                  value={confirmedSearch} onChange={setConfirmedSearch}
                  placeholder="Cari supplier, motif, jenis bahan, nomor SJ, atau QR roll..."
                  ariaLabel="Cari lot kiriman kain terkonfirmasi"
                  shownCount={filteredConfirmed.length} totalCount={confirmedGroups.length}
                  unitLabel="lot" className="border-t border-alora-border"
                />
                {filteredConfirmed.length === 0 ? (
                  <div className="p-4 sm:p-5">
                    <EmptyState
                      title="Tidak ada lot kiriman terkonfirmasi sesuai pencarian."
                      description="Ubah atau bersihkan kata kunci pencarian."
                    />
                  </div>
                ) : (
                  <>
                    <div className="md:max-h-[65vh] md:overflow-y-auto px-4 py-1 sm:px-5">
                      <div className="divide-y divide-alora-border">
                        {visibleConfirmed.map((grp) => {
                          const totalYards = grp.rolls.reduce((s, r) => s + r.yardInitial, 0);
                          const arrivalDateLabel = formatDateWib(grp.rolls[0].receivedAt);
                          const locDist = summarizeRollWarehouseDistribution(grp.rolls, warehouses);
                          return (
                            <div key={grp.key} className="flex flex-col gap-2.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                              <div className="flex min-w-0 items-start gap-2.5">
                                <EntityThumbnail size="sm" src={grp.motif?.photoUrl} alt={grp.motifName} fallbackCode={grp.motifCode} />
                                <div className="min-w-0">
                                  <div className="font-semibold text-[#14171A]">{grp.motifLabel}</div>
                                  <div className="mt-0.5 text-xs tabular-nums text-[#334155]">
                                    Supplier: {grp.supplierName} • Tgl Masuk: {arrivalDateLabel} • {grp.rolls.length} roll ({formatQty(totalYards, 'yd')})
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                    {showWh && locDist.summaryText ? (
                                      <span className="inline-flex rounded-md border border-alora-border bg-alora-linen px-2 py-0.5 text-xs font-medium tabular-nums text-[#14171A]">
                                        {locDist.summaryText}
                                      </span>
                                    ) : null}
                                    {grp.correctionNote ? (
                                      <span className="inline-flex rounded-lg border border-alora-warning-border bg-alora-warning-soft px-2 py-0.5 text-xs font-medium text-alora-warning-ink">
                                        {grp.correctionNote}
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                                <span className="text-xs font-bold tabular-nums text-alora-navy">
                                  {formatRp(grp.pricePerYardRp, currentUser)} / yd
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCorrectionTarget({
                                      label: grp.motifLabel, supplierName: grp.supplierName, arrivalDateLabel,
                                      rollIds: grp.rolls.map((r) => r.id), currentPriceRp: grp.pricePerYardRp,
                                      photoUrl: grp.motif?.photoUrl, motifCode: grp.motifCode,
                                      locationSummary: showWh && locDist.summaryText ? locDist.summaryText : undefined, totalYards,
                                    })
                                  }
                                  className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-linen"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                  <span>Koreksi Harga</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <ListLoadMoreBar
                      shownCount={visibleConfirmed.length} totalCount={filteredConfirmed.length} step={ROLL_PRICE_PAGE_STEP} unitLabel="lot"
                      onLoadMore={loadMoreConfirmed}
                    />
                  </>
                )}
              </>
            )}
          </div>
        )}
      </section>

      <RollPriceCorrectionModal
        target={correctionTarget} currentUser={currentUser} showWarehouse={showWh}
        onCorrect={onCorrectRollPrice} onFeedback={onFeedback} onClose={() => setCorrectionTarget(null)}
      />

      <ConfirmDialog
        open={pendingSettlement !== null}
        title="Simpan Harga Faktur Kain?"
        description={showWh ? 'Harga per yard ini akan langsung diterapkan serentak pada seluruh roll lintas gudang dan perhitungan HPP seri terkait.' : 'Harga per yard ini akan langsung diterapkan serentak pada seluruh roll terkait dan perhitungan HPP seri terkait.'}
        confirmLabel="Simpan Harga"
        details={
          pendingSettlement
            ? [
                { label: 'Motif Kain', value: pendingSettlement.label },
                { label: 'Tgl Masuk', value: pendingSettlement.arrivalDateLabel },
                { label: 'Jumlah Roll', value: `${pendingSettlement.rollIds.length} Roll` },
                ...(showWh && pendingSettlement.locationSummary ? [{ label: 'Sebaran Lokasi', value: pendingSettlement.locationSummary }] : []),
                { label: 'Harga / Yard', value: formatRp(pendingSettlement.pricePerYardRp, currentUser) },
              ]
            : undefined
        }
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        onConfirm={handleConfirmSettlePrice}
        onCancel={() => {
          if (isSubmitting) return;
          clearSubmitError();
          setPendingSettlement(null);
        }}
      />

      <GrnPrintA4Modal
        open={printOpen} report={report} assetRows={assetRows}
        totalOnHandAndClaimRp={totalOnHandAndClaimRp} isBalanced={isBalanced} onClose={onClosePrint}
      />
    </>
  );
};
