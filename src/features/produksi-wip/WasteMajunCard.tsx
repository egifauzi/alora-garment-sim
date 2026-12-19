import React, { useEffect, useMemo, useReducer, useState } from 'react';
import { Scale } from 'lucide-react';
import type {
  ActionResult,
  FabricMotif,
  MasterModel,
  ProductionSpk,
  SpkMotifItem,
  UserProfile,
  WasteLog,
} from '../../types';
import { canViewWasteMajunNominal, formatDateWib, formatQty, formatRp } from '../../utils/formatters';
import { useConfirmedMutation, type AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import {
  AloraSelect, EmptyState, EntityThumbnail, ListLoadMoreBar, ListSearchBar, MarqueeTextInput, NumericInput, StatusBadge, type AloraSelectOption,
} from '../../components/shared';
import { WasteSellModal } from './WasteSellModal';
import {
  PRODUKSI_LIST_PAGE_STEP, buildSpkThumbnailOptions, createProduksiListState, matchesProduksiSearch, reduceProduksiListState,
} from './produksiListHelpers';

export interface WasteMajunCardProps {
  canWrite: boolean;
  currentUser: UserProfile | null;
  spks: ProductionSpk[];
  models?: MasterModel[];
  spkMotifs?: SpkMotifItem[];
  fabricMotifs?: FabricMotif[];
  wasteLogs: WasteLog[];
  initialWasteSpkId?: string;
  initialQuery?: string;
  onLogWasteMajun: (params: {
    weightKg: number;
    spkId?: string;
    buyerNotes?: string;
  }) => ActionResult<WasteLog>;
  onMarkWasteSold: (params: {
    wasteId: string;
    soldDate: string;
    soldAmountRp: number;
    buyerNotes?: string;
  }) => ActionResult;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: AfterServerConfirmFn;
}

export const WasteMajunCard: React.FC<WasteMajunCardProps> = ({
  canWrite, currentUser, spks, models, spkMotifs, fabricMotifs, wasteLogs,
  initialWasteSpkId = '', initialQuery = '', onLogWasteMajun, onMarkWasteSold, onFeedback, afterServerConfirm,
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(afterServerConfirm);
  const showFinancialColumn = canViewWasteMajunNominal(currentUser);

  const [wasteWeightKg, setWasteWeightKg] = useState<number | null>(null);
  const [wasteSpkId, setWasteSpkId] = useState<string>(initialWasteSpkId);
  const [wasteNotes, setWasteNotes] = useState<string>('');
  const [sellingWaste, setSellingWaste] = useState<WasteLog | null>(null);
  const [listState, dispatchList] = useReducer(
    reduceProduksiListState,
    initialQuery,
    createProduksiListState,
  );

  const selectableSpks = useMemo(() => spks.filter((s) => s.status !== 'cancelled'), [spks]);

  useEffect(() => {
    if (wasteSpkId && !selectableSpks.some((s) => s.id === wasteSpkId)) {
      setWasteSpkId('');
    }
  }, [selectableSpks, wasteSpkId]);

  useEffect(() => {
    if (sellingWaste && !wasteLogs.some((w) => w.id === sellingWaste.id)) {
      setSellingWaste(null);
    }
  }, [wasteLogs, sellingWaste]);

  const spkSelectOptions = useMemo<AloraSelectOption[]>(
    () => buildSpkThumbnailOptions({ spks: selectableSpks, models, spkMotifs, fabricMotifs, emptyLabel: 'Tanpa SPK', includeModelInLabel: true }),
    [selectableSpks, models, spkMotifs, fabricMotifs],
  );
  const storedTotalKg = useMemo(
    () => wasteLogs.filter((w) => w.status === 'stored').reduce((s, w) => s + w.weightKg, 0),
    [wasteLogs],
  );

  const filteredWasteLogs = useMemo(
    () =>
      wasteLogs.filter((w) => {
        const spk = w.spkId ? spks.find((s) => s.id === w.spkId) : undefined;
        return matchesProduksiSearch(listState.query, [
          w.id,
          formatDateWib(w.createdAt),
          w.soldDate,
          spk?.spkCode,
          w.buyerNotes ?? 'Karung Majun',
          w.status === 'sold' ? 'Terjual' : 'Tersimpan',
        ]);
      }),
    [wasteLogs, spks, listState.query],
  );

  const visibleWasteLogs = useMemo(
    () => filteredWasteLogs.slice(0, listState.visibleLimit),
    [filteredWasteLogs, listState.visibleLimit],
  );

  const handleAddWaste = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || isSubmitting) return;
    if (wasteWeightKg === null || !Number.isFinite(wasteWeightKg) || wasteWeightKg <= 0) {
      onFeedback({ ok: false, text: 'Berat waste/majun wajib lebih dari 0 Kg.' });
      return;
    }
    const weight = wasteWeightKg;
    const targetSpkId = wasteSpkId || undefined;
    const notes = wasteNotes.trim() || undefined;
    runConfirmedMutation({
      mutate: () => onLogWasteMajun({ weightKg: weight, spkId: targetSpkId, buyerNotes: notes }),
      onConfirmed: (res) => {
        setWasteWeightKg(null);
        setWasteNotes('');
        onFeedback({ ok: true, text: res.message });
      },
      onRejected: (msg) => {
        onFeedback({ ok: false, text: msg });
      },
    });
  };

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs lg:col-span-7">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Scale className="h-4 w-4 text-alora-navy" />
          <h3 className="alora-type-subheading">Waste / Majun (Kg)</h3>
        </div>
        <span className="rounded-full border border-alora-gold/40 bg-alora-gold-muted px-3 py-0.5 text-xs font-bold tabular-nums text-alora-gold-ink">
          Karung Siap Jual: {formatQty(storedTotalKg, 'Kg')}
        </span>
      </div>

      {canWrite && (
        <form
          onSubmit={handleAddWaste}
          className="grid grid-cols-1 gap-2.5 border-b border-alora-border bg-alora-linen p-4 sm:grid-cols-12"
        >
          <div className="sm:col-span-3">
            <label htmlFor="waste-weight-kg" className="sr-only">Berat waste dalam kilogram</label>
            <NumericInput
              id="waste-weight-kg" name="wasteWeightKg"
              value={wasteWeightKg} onChange={() => undefined} onChangeNullable={(v) => { clearSubmitError(); setWasteWeightKg(v); }}
              allowEmpty allowDecimal step={0.1} min={0.1} required placeholder="Berat (Kg)"
              ariaLabel="Berat waste dalam kilogram" inputClassName="rounded-xl text-xs font-bold text-[#14171A]"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="waste-spk-select" className="sr-only">Pilih SPK untuk waste</label>
            <AloraSelect
              id="waste-spk-select"
              aria-label="Pilih SPK untuk waste"
              value={wasteSpkId}
              onChange={(e) => setWasteSpkId(e.target.value)}
              options={spkSelectOptions}
              searchable
              searchPlaceholder="Cari SPK untuk waste..."
              showSelectedThumbnail
              className="min-w-0 w-full"
            />
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="waste-notes-input" className="sr-only">Keterangan karung waste</label>
            <MarqueeTextInput
              id="waste-notes-input"
              name="wasteNotes"
              type="text"
              autoComplete="off"
              aria-label="Keterangan karung waste"
              value={wasteNotes}
              onChange={(e) => setWasteNotes(e.target.value)}
              placeholder="Keterangan karung..."
              className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A]"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-11 w-full rounded-xl bg-alora-navy px-3 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-55"
            >
              {isSubmitting ? 'Menyimpan...' : '+ Catat Kg'}
            </button>
          </div>
          {submitError ? (
            <div role="alert" className="rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3 py-2 text-xs font-medium text-alora-danger-ink sm:col-span-12">
              {submitError}
            </div>
          ) : null}
        </form>
      )}

      <ListSearchBar
        value={listState.query}
        onChange={(query) => dispatchList({ type: 'query', query })}
        placeholder="Cari tanggal/kode, SPK, keterangan, atau pembeli..."
        ariaLabel="Cari catatan waste majun"
        shownCount={filteredWasteLogs.length}
        totalCount={wasteLogs.length}
        unitLabel="Karung"
      />

      {wasteLogs.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada catatan karung Waste / Majun."
            description={
              canWrite
                ? 'Catat berat karung sisa potongan kain dalam satuan kilogram pada form di atas.'
                : 'Belum ada pencatatan sisa potongan kain (majun) dari lantai produksi.'
            }
          />
        </div>
      ) : filteredWasteLogs.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Tidak ada catatan waste yang cocok dengan pencarian."
            description="Ubah atau bersihkan kata kunci pencarian catatan Waste / Majun."
          />
        </div>
      ) : (
        <>
          <div className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto">
            <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
              {visibleWasteLogs.map((w) => {
                const spk = w.spkId ? spks.find((s) => s.id === w.spkId) : undefined;
                const mdl = spk ? models?.find((m) => m.id === spk.modelId) : undefined;
                return (
                  <div key={w.id} className="flex min-w-0 items-center justify-between gap-3 p-4 text-xs md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <EntityThumbnail
                        src={mdl?.samplePhotoUrl}
                        alt={mdl?.modelName ?? spk?.spkCode ?? 'Majun Umum'}
                        fallbackCode={mdl?.modelCode ?? (spk ? spk.spkCode : 'MJN')}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold tabular-nums text-[#14171A]">
                            {formatQty(w.weightKg, 'Kg')}
                          </span>
                          {spk && (
                            <span className="text-xs font-semibold text-alora-navy">
                              (<span className="font-mono">{spk.spkCode}</span>)
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[#334155]">{w.buyerNotes || 'Karung Majun'}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {w.status === 'sold' ? (
                            <StatusBadge label={`Terjual ${w.soldDate ?? ''}`} tone="success" />
                          ) : (
                            <StatusBadge label="Tersimpan" tone="warning" />
                          )}
                          {showFinancialColumn && w.status === 'sold' && (
                            <span className="font-semibold tabular-nums text-[#14171A]">
                              {formatRp(w.soldAmountRp)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    {canWrite && w.status === 'stored' && (
                      <button
                        type="button"
                        onClick={() => setSellingWaste(w)}
                        className="min-h-11 sm:min-h-10 shrink-0 rounded-xl border border-alora-navy bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy"
                      >
                        Catat Terjual
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="hidden lg:block lg:overflow-x-auto">
              <table className="w-full border-collapse text-left alora-type-table">
                <thead className="sticky top-0 z-10 bg-alora-navy">
                  <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                    <th className="px-2.5 xl:px-4 py-2.5">Tanggal</th>
                    <th className="px-2.5 xl:px-4 py-2.5">SPK / Catatan</th>
                    <th className="px-2.5 xl:px-4 py-2.5 text-right">Berat</th>
                    <th className="px-2.5 xl:px-4 py-2.5">Status</th>
                    {showFinancialColumn && <th className="px-2.5 xl:px-4 py-2.5 text-right">Nilai Jual</th>}
                    {canWrite && <th className="px-2.5 xl:px-4 py-2.5 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-alora-border">
                  {visibleWasteLogs.map((w) => {
                    const spk = w.spkId ? spks.find((s) => s.id === w.spkId) : undefined;
                    const mdl = spk ? models?.find((m) => m.id === spk.modelId) : undefined;
                    return (
                      <tr key={w.id} className="hover:bg-alora-linen">
                        <td className="px-2.5 xl:px-4 py-2.5 tabular-nums text-[#334155]">
                          {formatDateWib(w.createdAt)}
                        </td>
                        <td className="px-2.5 xl:px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <EntityThumbnail
                              src={mdl?.samplePhotoUrl}
                              alt={mdl?.modelName ?? spk?.spkCode ?? 'Majun Umum'}
                              fallbackCode={mdl?.modelCode ?? (spk ? spk.spkCode : 'MJN')}
                              size="xs"
                            />
                            <div>
                              {spk && (
                                <span className="mr-1.5 font-mono text-xs font-semibold text-alora-navy">
                                  {spk.spkCode}
                                </span>
                              )}
                              <span className="text-[#14171A]">{w.buyerNotes || 'Karung Majun'}</span>
                            </div>
                          </div>
                        </td>
                        <td className="px-2.5 xl:px-4 py-2.5 text-right font-bold tabular-nums text-[#14171A]">
                          {formatQty(w.weightKg, 'Kg')}
                        </td>
                        <td className="px-2.5 xl:px-4 py-2.5">
                          {w.status === 'sold' ? (
                            <StatusBadge label={`Terjual (${w.soldDate ?? '-'})`} tone="success" />
                          ) : (
                            <StatusBadge label="Tersimpan" tone="warning" />
                          )}
                        </td>
                        {showFinancialColumn && (
                          <td className="px-2.5 xl:px-4 py-2.5 text-right font-semibold tabular-nums text-[#14171A]">
                            {w.status === 'sold' ? formatRp(w.soldAmountRp) : '—'}
                          </td>
                        )}
                        {canWrite && (
                          <td className="px-2.5 xl:px-4 py-2.5 text-right">
                            {w.status === 'stored' ? (
                              <button
                                type="button"
                                onClick={() => setSellingWaste(w)}
                                className="min-h-10 rounded-lg border border-alora-navy bg-white px-2.5 py-1 text-xs font-semibold text-alora-navy hover:bg-alora-linen"
                              >
                                Catat Terjual
                              </button>
                            ) : (
                              <span className="text-xs text-[#526071]">Selesai</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <ListLoadMoreBar
            shownCount={visibleWasteLogs.length}
            totalCount={filteredWasteLogs.length}
            step={PRODUKSI_LIST_PAGE_STEP}
            unitLabel="Karung"
            onLoadMore={() => dispatchList({ type: 'load_more' })}
          />
        </>
      )}

      <WasteSellModal
        sellingWaste={sellingWaste}
        onClose={() => setSellingWaste(null)}
        onMarkWasteSold={onMarkWasteSold}
        onFeedback={onFeedback}
        afterServerConfirm={afterServerConfirm}
      />
    </div>
  );
};
