import React, { useMemo, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Coins } from 'lucide-react';
import {
  ConfirmDialog, EmptyState, EntityThumbnail, getInventoryCategoryIconUri,
  ListLoadMoreBar, ListSearchBar, MarqueeTextInput, NumericInput, StatusBadge, useFilterScopedLimit,
} from '../../components/shared';
import { SEED_WAREHOUSES } from '../../data/seedWarehouses';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type ActionResult, type InventoryCategory, type InventoryItem, type UserProfile } from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';
import { summarizeAccessoryWarehouseDistribution } from './rollWarehouseDistribution';

const ACC_PRICE_PAGE_STEP = 25;
const CAT_LABEL: Record<InventoryCategory, string> = {
  aksesoris: 'Aksesoris Garmen',
  kemasan: 'Label & Kemasan',
  sparepart: 'Sparepart Mesin',
};

export interface PendingAccessoryPricePanelProps {
  inventoryItems: InventoryItem[];
  currentUser: UserProfile;
  revealSeq?: number;
  onSetInventoryItemPrice: (params: {
    itemId: string; unitPriceRp: number; reason?: string; applyToPendingOnly?: boolean;
  }) => ActionResult<InventoryItem>;
  onFeedback: (res: ActionResult<unknown>) => void;
}

export const PendingAccessoryPricePanel: React.FC<PendingAccessoryPricePanelProps> = ({
  inventoryItems, currentUser, revealSeq = 0, onSetInventoryItemPrice, onFeedback,
}) => {
  const optionalStore = useOptionalAloraStore();
  const showWh = optionalStore ? isMultiWarehouseEnabled(optionalStore.companySettings) : true;
  const warehouses = optionalStore?.warehouses ?? SEED_WAREHOUSES;
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(optionalStore?.afterServerConfirm);
  const sectionRef = useRef<HTMLElement | null>(null);
  useFormRevealAndFocus({
    targetRef: sectionRef,
    revealSeq,
    firstFieldSelector: '#alora-first-pending-acc-price-input, input[role="spinbutton"]:not([disabled])',
  });

  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({});
  const [showPricedList, setShowPricedList] = useState(false);
  const [pricedSearch, setPricedSearch] = useState('');
  const [pricedLimit, loadMorePriced] = useFilterScopedLimit(pricedSearch, ACC_PRICE_PAGE_STEP);
  const [pendingConfirm, setPendingConfirm] = useState<{
    item: InventoryItem; unitPriceRp: number; isUpdate: boolean; reason?: string; warehouseSummary: string;
  } | null>(null);

  const pendingItems = useMemo(() => inventoryItems.filter((i) => i.unitPriceRp <= 0), [inventoryItems]);
  const pricedItems = useMemo(() => inventoryItems.filter((i) => i.unitPriceRp > 0), [inventoryItems]);
  const filteredPriced = useMemo(() => {
    const q = pricedSearch.trim().toLowerCase();
    if (!q) return pricedItems;
    return pricedItems.filter((i) =>
      i.skuCode.toLowerCase().includes(q) || i.name.toLowerCase().includes(q) || CAT_LABEL[i.category].toLowerCase().includes(q)
    );
  }, [pricedItems, pricedSearch]);
  const visiblePriced = useMemo(() => filteredPriced.slice(0, pricedLimit), [filteredPriced, pricedLimit]);

  const requestSave = (item: InventoryItem, isUpdate: boolean) => {
    const raw = (priceDrafts[item.id] ?? '').trim();
    const parsed = Number(raw);
    if (!raw || !Number.isFinite(parsed) || Math.round(parsed) <= 0) {
      onFeedback({ ok: false, message: 'Masukkan harga satuan barang lebih dari Rp 0.' });
      return;
    }
    const dist = summarizeAccessoryWarehouseDistribution(item, warehouses);
    const customReason = (reasonDrafts[item.id] ?? '').trim();
    clearSubmitError();
    setPendingConfirm({
      item, unitPriceRp: Math.round(parsed), isUpdate,
      reason: customReason || undefined, warehouseSummary: dist.summaryText,
    });
  };

  const handleConfirmSave = () => {
    if (!pendingConfirm) return;
    const { item, unitPriceRp, isUpdate, reason } = pendingConfirm;
    runConfirmedMutation({
      mutate: () =>
        onSetInventoryItemPrice({
          itemId: item.id,
          unitPriceRp,
          reason: reason || (isUpdate ? (showWh ? 'Penyesuaian harga satuan lintas gudang dari Laporan Valuasi' : 'Penyesuaian harga satuan dari Laporan Valuasi') : 'Konfirmasi harga satuan barang baru'),
          applyToPendingOnly: true,
        }),
      onConfirmed: (res) => {
        setPriceDrafts((prev) => { const next = { ...prev }; delete next[item.id]; return next; });
        setReasonDrafts((prev) => { const next = { ...prev }; delete next[item.id]; return next; });
        onFeedback(res);
        setPendingConfirm(null);
      },
      onRejected: (message) => {
        onFeedback({ ok: false, message });
      },
    });
  };

  const renderRow = (item: InventoryItem, idx: number, isUpdate: boolean) => {
    const rawVal = priceDrafts[item.id] ?? '';
    const parsedDraft = rawVal.trim() !== '' && Number.isFinite(Number(rawVal)) ? Math.round(Number(rawVal)) : 0;
    const dist = summarizeAccessoryWarehouseDistribution(item, warehouses);
    const inputId = !isUpdate && idx === 0
      ? 'alora-first-pending-acc-price-input'
      : `alora-acc-price-${isUpdate ? 'upd' : 'new'}-${idx}`;
    return (
      <div key={item.id} className="flex flex-col gap-3 py-3 text-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-2.5">
          <EntityThumbnail
            src={item.photoUrl} fallbackSrc={getInventoryCategoryIconUri(item.category)}
            alt={item.name} fallbackCode={item.skuCode} size="sm"
          />
          <div className="min-w-0">
            <div className="font-semibold text-[#14171A]">{item.name}</div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs tabular-nums text-[#334155]">
              <StatusBadge label={item.skuCode} tone="neutral" size="sm" mono />
              <span>•</span><span>{CAT_LABEL[item.category]}</span>
              <span>•</span><span>Total: {formatQty(item.currentStock, item.unit)}</span>
              {isUpdate ? (
                <><span>•</span><span className="font-semibold text-alora-navy">{formatRp(item.unitPriceRp, currentUser)}/{item.unit}</span></>
              ) : null}
            </div>
            {(showWh && dist.summaryText) || (parsedDraft > 0 && isUpdate) ? (
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                {showWh && dist.summaryText ? (
                  <span className="inline-flex rounded-md border border-alora-border bg-alora-linen px-2 py-0.5 text-xs font-medium tabular-nums text-[#14171A]">
                    {dist.summaryText}
                  </span>
                ) : null}
                {parsedDraft > 0 && isUpdate ? (
                  <span className="text-xs font-semibold tabular-nums text-alora-navy">
                    Nilai: {formatRp(item.currentStock * item.unitPriceRp, currentUser)} → {formatRp(item.currentStock * parsedDraft, currentUser)}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        <div className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 sm:flex sm:w-auto sm:flex-row sm:gap-2">
          {isUpdate ? (
            <MarqueeTextInput
              id={`alora-acc-reason-${item.id}`}
              name={`accPriceReason_${item.id}`}
              type="text"
              autoComplete="off"
              value={reasonDrafts[item.id] ?? ''}
              onChange={(e) => setReasonDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
              placeholder="Alasan penyesuaian (opsional)"
              aria-label={`Alasan penyesuaian harga untuk ${item.name}`}
              wrapperClassName="col-span-2 sm:col-span-1 sm:w-44"
              className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none"
            />
          ) : null}
          <label htmlFor={inputId} className="sr-only">{`Harga satuan Rp untuk ${item.name}`}</label>
          <NumericInput
            id={inputId} name={`accUnitPrice_${item.id}`}
            value={rawVal === '' ? null : Number(rawVal)} allowEmpty formatThousands min={1}
            placeholder={isUpdate ? `Harga Baru / ${item.unit} (Rp)` : `Harga / ${item.unit} (Rp)`}
            ariaLabel={`Harga satuan Rp untuk ${item.name}`}
            onChange={(next) => setPriceDrafts((prev) => ({ ...prev, [item.id]: String(next) }))}
            onChangeNullable={(next) => setPriceDrafts((prev) => ({ ...prev, [item.id]: next === null ? '' : String(next) }))}
            className="w-full min-w-0 sm:w-44" inputClassName="rounded-xl bg-white px-3 text-xs sm:px-3.5"
          />
          <button
            type="button" onClick={() => requestSave(item, isUpdate)}
            className={isUpdate
              ? 'inline-flex min-h-11 sm:min-h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2.5 py-2 text-[0.6875rem] font-semibold text-alora-navy hover:bg-alora-linen sm:px-4 sm:text-xs'
              : 'inline-flex min-h-11 sm:min-h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-navy px-2.5 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light sm:px-4 sm:text-xs'}
          >
            {isUpdate ? 'Sesuaikan Harga' : 'Simpan Harga'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      <section id="alora-pending-acc-price" ref={sectionRef} className="alora-tactile-surface scroll-mt-28 overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <Coins className="h-4 w-4 text-alora-navy" />
            <div>
              <h3 className="alora-type-subheading">Konfirmasi Harga Satuan Aksesoris &amp; Part Baru</h3>
              <p className="alora-type-caption mt-0.5">
                Lengkapi harga satuan barang baru agar nilai stok gudang dan biaya aksesoris SPK tercatat tepat.
              </p>
            </div>
          </div>
          <StatusBadge
            label={pendingItems.length > 0 ? `${pendingItems.length} Barang Menunggu Harga` : 'Semua Harga Terisi'}
            tone={pendingItems.length > 0 ? 'warning' : 'success'}
          />
        </div>

        {pendingItems.length === 0 ? (
          <div className="p-4 sm:p-5">
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5 text-alora-success" />}
              title="Semua Harga Terisi"
              description="Seluruh aksesoris, kemasan, dan sparepart sudah memiliki harga satuan."
            />
          </div>
        ) : (
          <div className="md:max-h-[65vh] md:overflow-y-auto px-4 sm:px-5">
            <div className="divide-y divide-alora-border">{pendingItems.map((item, idx) => renderRow(item, idx, false))}</div>
          </div>
        )}

        {pricedItems.length > 0 && (
          <div className="border-t border-alora-border">
            <button
              type="button" aria-expanded={showPricedList} onClick={() => setShowPricedList((prev) => !prev)}
              className="flex min-h-11 w-full items-center justify-between gap-2 bg-alora-linen px-4 py-3 text-left transition-colors hover:bg-alora-stone sm:px-5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#14171A]">{showWh ? 'Penyesuaian Harga Satuan Aksesoris Lintas Gudang' : 'Penyesuaian Harga Satuan Aksesoris'}</span>
                <StatusBadge label={`${pricedItems.length} Barang`} tone="neutral" />
              </div>
              {showPricedList ? <ChevronUp className="h-4 w-4 text-[#334155]" /> : <ChevronDown className="h-4 w-4 text-[#334155]" />}
            </button>
            {showPricedList && (
              <>
                <ListSearchBar
                  value={pricedSearch} onChange={setPricedSearch}
                  placeholder="Cari kode SKU, nama aksesoris, atau kategori..."
                  ariaLabel="Cari aksesoris dan sparepart untuk pembaruan harga"
                  shownCount={filteredPriced.length} totalCount={pricedItems.length}
                  unitLabel="barang" className="border-t border-alora-border"
                />
                {filteredPriced.length === 0 ? (
                  <div className="p-4 sm:p-5">
                    <EmptyState title="Tidak ada barang sesuai pencarian." description="Ubah atau bersihkan kata kunci pencarian." />
                  </div>
                ) : (
                  <>
                    <div className="md:max-h-[65vh] md:overflow-y-auto px-4 py-1 sm:px-5">
                      <div className="divide-y divide-alora-border">{visiblePriced.map((item, idx) => renderRow(item, idx, true))}</div>
                    </div>
                    <ListLoadMoreBar
                      shownCount={visiblePriced.length} totalCount={filteredPriced.length}
                      step={ACC_PRICE_PAGE_STEP} unitLabel="barang" onLoadMore={loadMorePriced}
                    />
                  </>
                )}
              </>
            )}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={pendingConfirm !== null}
        title={pendingConfirm?.isUpdate ? (showWh ? 'Sesuaikan Harga Satuan Lintas Gudang?' : 'Sesuaikan Harga Satuan?') : 'Simpan Harga Satuan Barang?'}
        description={
          pendingConfirm?.isUpdate
            ? (showWh ? 'Harga satuan baru memperbarui nilai stok aksesoris lintas gudang, melengkapi mutasi tertunda, dan menjaga biaya historis SPK tetap akurat.' : 'Harga satuan baru memperbarui nilai stok aksesoris, melengkapi mutasi tertunda, dan menjaga biaya historis SPK tetap akurat.')
            : 'Harga satuan baru akan memperbarui nilai stok aksesoris dan melengkapi mutasi SPK yang belum memiliki harga.'
        }
        confirmLabel={pendingConfirm?.isUpdate ? 'Terapkan Penyesuaian' : 'Simpan Harga'}
        details={pendingConfirm ? [
          { label: 'Barang', value: `${pendingConfirm.item.skuCode} • ${pendingConfirm.item.name}` },
          ...(showWh && pendingConfirm.warehouseSummary ? [{ label: 'Sebaran Stok', value: pendingConfirm.warehouseSummary }] : []),
          { label: 'Harga Baru', value: `${formatRp(pendingConfirm.unitPriceRp, currentUser)} / ${pendingConfirm.item.unit}` },
          {
            label: 'Nilai Stok',
            value: `${formatRp(pendingConfirm.item.currentStock * pendingConfirm.item.unitPriceRp, currentUser)} → ${formatRp(pendingConfirm.item.currentStock * pendingConfirm.unitPriceRp, currentUser)}`,
          },
          ...(pendingConfirm.reason ? [{ label: 'Alasan', value: pendingConfirm.reason }] : []),
        ] : undefined}
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        onConfirm={handleConfirmSave}
        onCancel={() => {
          if (isSubmitting) return;
          clearSubmitError();
          setPendingConfirm(null);
        }}
      />
    </>
  );
};
