import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Plus, Recycle, X } from 'lucide-react';
import type { ActionResult, FabricMotif, MasterModel, ProductionSpk, RemnantPermakStock, SpkMotifItem } from '../../types';
import {
  AloraSelect, EmptyState, EntityThumbnail, ListLoadMoreBar, ListSearchBar, MarqueeTextInput, NumericInput, type AloraSelectOption,
} from '../../components/shared';
import { useConfirmedMutation, type AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { formatQty } from '../../utils/formatters';
import {
  PRODUKSI_LIST_PAGE_STEP, buildSpkThumbnailOptions, createProduksiListState, matchesProduksiSearch, reduceProduksiListState,
} from './produksiListHelpers';

export interface PermakStockCardProps {
  canWrite: boolean;
  spks: ProductionSpk[];
  models?: MasterModel[];
  spkMotifs?: SpkMotifItem[];
  fabricMotifs: FabricMotif[];
  remnantPermakStocks: RemnantPermakStock[];
  initialQuery?: string;
  defaultModalOpen?: boolean;
  initialSpkId?: string;
  onLogPermakManual: (params: { motifId: string; meters: number; spkId?: string; notes?: string }) => ActionResult;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: AfterServerConfirmFn;
}

export const PermakStockCard: React.FC<PermakStockCardProps> = ({
  canWrite, spks, models, spkMotifs, fabricMotifs, remnantPermakStocks,
  initialQuery = '', defaultModalOpen = false, initialSpkId = '', onLogPermakManual, onFeedback, afterServerConfirm,
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } = useConfirmedMutation(afterServerConfirm);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const [modalOpen, setModalOpen] = useState(defaultModalOpen);
  const [motifId, setMotifId] = useState(fabricMotifs[0]?.id ?? '');
  const [meters, setMeters] = useState<number>(1);
  const [spkId, setSpkId] = useState<string>(initialSpkId);
  const [notes, setNotes] = useState('');
  const [listState, dispatchList] = useReducer(reduceProduksiListState, initialQuery, createProduksiListState);

  const handleCloseModal = () => {
    if (isSubmitting) return;
    clearSubmitError();
    setModalOpen(false);
  };
  useModalDialogA11y({ open: modalOpen, containerRef: modalRef, onClose: handleCloseModal, locked: isSubmitting });

  useEffect(() => {
    if (!fabricMotifs.some((m) => m.id === motifId)) {
      setMotifId(fabricMotifs[0]?.id ?? '');
    }
  }, [fabricMotifs, motifId]);

  const selectableSpks = useMemo(() => spks.filter((s) => s.status !== 'cancelled'), [spks]);

  useEffect(() => {
    if (spkId && !selectableSpks.some((s) => s.id === spkId)) {
      setSpkId('');
    }
  }, [selectableSpks, spkId]);

  const motifRows = useMemo(
    () =>
      fabricMotifs.map((motif) => ({
        motif,
        balanceMeters:
          remnantPermakStocks.find((r) => r.motifId === motif.id)?.balanceMeters ?? 0,
      })),
    [fabricMotifs, remnantPermakStocks],
  );

  const filteredMotifRows = useMemo(
    () =>
      motifRows.filter(({ motif }) =>
        matchesProduksiSearch(listState.query, [
          motif.motifCode,
          motif.motifName,
          motif.colorVariant,
        ]),
      ),
    [motifRows, listState.query],
  );

  const visibleMotifRows = useMemo(
    () => filteredMotifRows.slice(0, listState.visibleLimit),
    [filteredMotifRows, listState.visibleLimit],
  );

  const motifSelectOptions = useMemo<AloraSelectOption[]>(() => {
    if (fabricMotifs.length === 0) {
      return [{ value: '', label: '— Belum ada motif tersedia —', disabled: true }];
    }
    return motifRows.map(({ motif: m, balanceMeters: bal }) => ({
      value: m.id,
      label: `${m.motifCode} - ${m.motifName}`,
      sublabel: `${m.colorVariant} • Saldo: ${formatQty(bal, 'm')}`,
      thumbnailSrc: m.photoUrl,
      thumbnailAlt: m.motifName,
      thumbnailColorHint: m.colorVariant,
      thumbnailInitials: m.motifCode,
      showThumbnail: true,
    }));
  }, [fabricMotifs.length, motifRows]);

  const spkSelectOptions = useMemo<AloraSelectOption[]>(
    () =>
      buildSpkThumbnailOptions({
        spks: selectableSpks,
        models,
        spkMotifs,
        fabricMotifs,
        emptyLabel: 'Tanpa SPK',
        includeModelInLabel: true,
      }),
    [selectableSpks, models, spkMotifs, fabricMotifs],
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || !motifId || isSubmitting) return;
    runConfirmedMutation({
      mutate: () =>
        onLogPermakManual({
          motifId,
          meters: Number(meters),
          spkId: spkId || undefined,
          notes: notes.trim() || 'Sisa kain permak',
        }),
      onConfirmed: (res) => {
        setModalOpen(false);
        setNotes('');
        onFeedback({ ok: true, text: res.message });
      },
      onRejected: (msg) => {
        onFeedback({ ok: false, text: msg });
      },
    });
  };

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs lg:col-span-5">
      <div className="flex items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Recycle className="h-4 w-4 text-alora-navy" />
          <h3 className="alora-type-subheading">Stok Kain Sisa Permak (Meter)</h3>
        </div>
        {canWrite && fabricMotifs.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMotifId(fabricMotifs[0]?.id ?? '');
              setMeters(1);
              clearSubmitError();
              setModalOpen(true);
            }}
            className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-[#14171A] hover:bg-alora-stone"
          >
            <Plus className="h-3.5 w-3.5" /> Tambah
          </button>
        )}
      </div>

      <ListSearchBar
        value={listState.query}
        onChange={(query) => dispatchList({ type: 'query', query })}
        placeholder="Cari kode motif, nama motif, atau warna..."
        ariaLabel="Cari motif cadangan permak"
        shownCount={filteredMotifRows.length}
        totalCount={motifRows.length}
        unitLabel="Motif"
      />

      {fabricMotifs.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada motif kain terdaftar."
            description="Registrasikan motif kain di Gudang Kain agar saldo Stok Kain Sisa Permak dapat dicatat."
          />
        </div>
      ) : filteredMotifRows.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Tidak ada motif kain yang cocok dengan pencarian."
            description="Ubah atau bersihkan kata kunci pencarian motif Stok Kain Sisa Permak."
          />
        </div>
      ) : (
        <>
          <div className="max-h-64 overflow-y-auto lg:max-h-80 lg:overflow-x-auto">
            <div className="grid grid-cols-1 max-sm:divide-y max-sm:divide-alora-border sm:grid-cols-2 sm:gap-3 sm:p-3.5 lg:hidden">
              {visibleMotifRows.map(({ motif: m, balanceMeters: bal }) => (
                <div key={m.id} className="flex min-w-0 items-center justify-between gap-2 px-4 py-3 text-xs sm:rounded-xl sm:border sm:border-alora-border sm:bg-white sm:p-3.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <EntityThumbnail
                      src={m.photoUrl}
                      alt={m.motifName}
                      fallbackCode={m.motifCode}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-[#14171A]">
                        {m.motifName} ({m.colorVariant})
                      </div>
                      <div className="font-mono text-xs text-[#334155]">{m.motifCode}</div>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                      bal <= 0
                        ? 'bg-alora-danger-soft text-alora-danger'
                        : 'bg-alora-success-soft text-alora-success-ink'
                    }`}
                  >
                    {formatQty(bal, 'm')}
                  </span>
                </div>
              ))}
            </div>

            <div className="hidden lg:block">
              <table className="w-full border-collapse text-left alora-type-table">
                <thead className="sticky top-0 z-10 bg-alora-navy">
                  <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                    <th className="px-4 py-2.5">Kode</th>
                    <th className="px-4 py-2.5">Motif &amp; Warna</th>
                    <th className="px-4 py-2.5 text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-alora-border">
                  {visibleMotifRows.map(({ motif: m, balanceMeters: bal }) => (
                    <tr key={m.id} className="hover:bg-alora-linen">
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold tabular-nums text-alora-navy">
                        {m.motifCode}
                      </td>
                      <td className="px-4 py-2.5 text-[#14171A]">
                        <div className="flex items-center gap-2.5">
                          <EntityThumbnail
                            src={m.photoUrl}
                            alt={m.motifName}
                            fallbackCode={m.motifCode}
                            size="sm"
                          />
                          <span>
                            {m.motifName} <span className="text-[#334155]">({m.colorVariant})</span>
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums">
                        <span className={bal <= 0 ? 'text-alora-danger' : 'text-alora-success-ink'}>
                          {formatQty(bal, 'm')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <ListLoadMoreBar
            shownCount={visibleMotifRows.length}
            totalCount={filteredMotifRows.length}
            step={PRODUKSI_LIST_PAGE_STEP}
            unitLabel="Motif"
            onLoadMore={() => dispatchList({ type: 'load_more' })}
          />
        </>
      )}

      {modalOpen && (
        <div className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Tambah Stok Kain Sisa Permak">
          <div ref={modalRef} tabIndex={-1} className="alora-modal-enter max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl">
            <div className="flex items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-navy px-4 py-3 text-white sm:px-5">
              <h3 className="font-display text-base font-semibold leading-snug tracking-[-0.015em] text-white">Tambah Stok Kain Sisa Permak</h3>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleCloseModal}
                aria-label="Tutup form tambah cadangan permak"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-55"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3.5 p-4 sm:p-5">
              {submitError ? (
                <div role="alert" className="rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-2.5 text-xs font-medium text-alora-danger-ink">
                  {submitError}
                </div>
              ) : null}
              <div>
                <label htmlFor="permak-motif" className="mb-1 block text-xs font-semibold text-[#14171A]">Motif Kain</label>
                <AloraSelect
                  id="permak-motif"
                  aria-label="Motif Kain Cadangan Permak"
                  value={motifId}
                  onChange={(e) => setMotifId(e.target.value)}
                  options={motifSelectOptions}
                  searchable
                  searchPlaceholder="Cari kode atau nama motif..."
                  showSelectedThumbnail
                  className="min-w-0 w-full font-semibold"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="permak-meters" className="mb-1 block text-xs font-semibold text-[#14171A]">
                    Panjang (Meter)
                  </label>
                  <NumericInput
                    id="permak-meters" name="permakMeters"
                    value={meters}
                    onChange={setMeters}
                    allowDecimal
                    step={0.5}
                    min={0.1}
                    showStepper
                    required
                    ariaLabel="Panjang Cadangan Permak (Meter)"
                    inputClassName="rounded-xl font-bold text-[#14171A]"
                  />
                </div>
                <div>
                  <label htmlFor="permak-spk" className="mb-1 block text-xs font-semibold text-[#14171A]">
                    SPK (Opsional)
                  </label>
                  <AloraSelect
                    id="permak-spk"
                    aria-label="SPK Opsional Cadangan Permak"
                    value={spkId}
                    onChange={(e) => setSpkId(e.target.value)}
                    options={spkSelectOptions}
                    searchable
                    searchPlaceholder="Cari SPK terkait..."
                    showSelectedThumbnail
                    className="min-w-0 w-full"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="permak-notes" className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan</label>
                <MarqueeTextInput
                  id="permak-notes" name="permakNotes" type="text" autoComplete="off"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Potongan sisa gelar..."
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none"
                />
              </div>
              <div className="grid w-full grid-cols-2 gap-1.5 pt-2 sm:flex sm:w-auto sm:justify-end sm:gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleCloseModal}
                  className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-semibold text-[#334155] disabled:cursor-not-allowed disabled:opacity-55 sm:px-4 sm:text-xs"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !motifId}
                  className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-55 sm:px-5 sm:text-xs"
                >
                  {isSubmitting ? 'Menyimpan...' : 'Simpan Meter'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
