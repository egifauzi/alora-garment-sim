import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import { ConfirmDialog, ListLoadMoreBar, ListSearchBar, MarqueeTextInput, StatusBadge } from '../../components/shared';
import { isRollAwaitingReturPickup, isRollAwaitingSjRetur, resolveDefaultReturRackCode } from '../../domain/spkRollAndQuarantineMetrics';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type SuratJalanRetur } from '../../types';
import { canViewFinancials, formatQty, hasRoleCapability } from '../../utils/formatters';
import { filterRollsByWarehouseScope, formatWarehouseCodeAndName } from './fabricScanSpkHelpers';
import { KarantinaDesktopTable } from './FabricReturDesktopTables';
import { KarantinaMobileList } from './FabricReturMobileCards';
import { FabricReturPickupBanner } from './FabricReturPickupBanner';
import { FabricSjReturSection } from './FabricSjReturSection';
import { GUDANG_LIST_PAGE_STEP, filterPendingOrKarantinaRolls, normalizeReturSupplierKey } from './fabricUiHelpers';
import { SettleReturModal, SuratJalanReturPrintModal } from './SuratJalanReturPrintModal';

interface CreateSjConfirmSnapshot {
  count: number;
  totalYards: number;
  supplier: string;
  rollCodes: string[];
  hiddenRollCodes: string[];
  rollIds: string[];
}

interface FabricReturTabProps {
  canWrite: boolean;
  warehouseFilter?: string;
  onNotify: (ok: boolean, text: string) => void;
  initialKarantinaSearch?: string;
  initialSjSearch?: string;
  initialSelectedRollIds?: string[];
  initialConfirmCreateOpen?: boolean;
  onScanTerimaRetur?: (request: { warehouseId?: string }) => void;
}

export const FabricReturTab: React.FC<FabricReturTabProps> = ({
  canWrite, warehouseFilter, onNotify, initialKarantinaSearch = '', initialSjSearch = '',
  initialSelectedRollIds = [], initialConfirmCreateOpen = false, onScanTerimaRetur,
}) => {
  const {
    currentUser, companySettings, warehouses, fabricMotifs, fabricRolls, suratJalanReturs, spks,
    createSuratJalanRetur, updateSuratJalanReturStatus, afterServerConfirm,
  } = useAloraStore();
  const showMultiWh = isMultiWarehouseEnabled(companySettings);

  const showFinancials = canViewFinancials(currentUser);
  const canSettle = hasRoleCapability(currentUser, 'admin_finance');
  const canPrintSjA4 = canWrite || hasRoleCapability(currentUser, 'owner') || canSettle;

  const [selectedRollIds, setSelectedRollIds] = useState<string[]>(initialSelectedRollIds);
  const [sjNotes, setSjNotes] = useState('');
  const [confirmCreateOpen, setConfirmCreateOpen] = useState(initialConfirmCreateOpen);
  const [createSnapshot, setCreateSnapshot] = useState<CreateSjConfirmSnapshot | null>(null);

  const [karantinaSearch, setKarantinaSearch] = useState(initialKarantinaSearch);
  const [karantinaLimit, setKarantinaLimit] = useState(GUDANG_LIST_PAGE_STEP);

  const [printSj, setPrintSj] = useState<SuratJalanRetur | null>(null);
  const [shipTarget, setShipTarget] = useState<SuratJalanRetur | null>(null);
  const [settleTarget, setSettleTarget] = useState<SuratJalanRetur | null>(null);
  const createMut = useConfirmedMutation(afterServerConfirm);
  const shipMut = useConfirmedMutation(afterServerConfirm);
  const settleMut = useConfirmedMutation(afterServerConfirm);

  const motifMap = useMemo(() => new Map(fabricMotifs.map((m) => [m.id, m])), [fabricMotifs]);
  const karantinaRolls = useMemo(
    () => filterRollsByWarehouseScope(fabricRolls.filter(isRollAwaitingSjRetur), warehouseFilter, warehouses),
    [fabricRolls, warehouseFilter, warehouses],
  );
  const pickupRolls = useMemo(
    () => filterRollsByWarehouseScope(fabricRolls.filter(isRollAwaitingReturPickup), warehouseFilter, warehouses),
    [fabricRolls, warehouseFilter, warehouses],
  );
  const spkMap = useMemo(() => new Map(spks.map((s) => [s.id, s])), [spks]);
  const pickupWarehouseId = pickupRolls[0]?.warehouseId ?? (warehouseFilter && warehouseFilter !== 'ALL' ? warehouseFilter : undefined);
  const defaultReturRack = resolveDefaultReturRackCode(pickupWarehouseId, warehouses);
  const filteredKarantinaRolls = useMemo(() => filterPendingOrKarantinaRolls(karantinaRolls, motifMap, karantinaSearch), [karantinaRolls, motifMap, karantinaSearch]);
  const visibleKarantinaRolls = useMemo(() => filteredKarantinaRolls.slice(0, karantinaLimit), [filteredKarantinaRolls, karantinaLimit]);

  useEffect(() => {
    if (createMut.isSubmitting || confirmCreateOpen) return;
    setSelectedRollIds((prev) => {
      const valid = prev.filter((id) => karantinaRolls.some((r) => r.id === id));
      return valid.length === prev.length ? prev : valid;
    });
  }, [karantinaRolls, createMut.isSubmitting, confirmCreateOpen]);

  const prevShipBusyRef = useRef(false);
  const prevSettleBusyRef = useRef(false);

  useEffect(() => {
    const shipJustFinished = prevShipBusyRef.current && !shipMut.isSubmitting;
    const settleJustFinished = prevSettleBusyRef.current && !settleMut.isSubmitting;
    prevShipBusyRef.current = shipMut.isSubmitting;
    prevSettleBusyRef.current = settleMut.isSubmitting;
    if (printSj && !suratJalanReturs.some((s) => s.id === printSj.id)) setPrintSj(null);
    if (
      shipTarget && !shipMut.isSubmitting && !shipJustFinished && !shipMut.submitError &&
      !suratJalanReturs.some((s) => s.id === shipTarget.id)
    ) setShipTarget(null);
    if (
      settleTarget && !settleMut.isSubmitting && !settleJustFinished && !settleMut.submitError &&
      !suratJalanReturs.some((s) => s.id === settleTarget.id)
    ) setSettleTarget(null);
  }, [
    suratJalanReturs, printSj, shipTarget, settleTarget,
    shipMut.isSubmitting, shipMut.submitError, settleMut.isSubmitting, settleMut.submitError,
  ]);

  const selectedRolls = useMemo(
    () => karantinaRolls.filter((r) => selectedRollIds.includes(r.id)),
    [karantinaRolls, selectedRollIds],
  );

  const lockedSupplier = selectedRolls[0]?.supplierName ?? null;
  const totalSelectedReturnYards = useMemo(
    () => selectedRolls.reduce((sum, r) => sum + r.yardReturned, 0),
    [selectedRolls],
  );
  const hiddenSelectedRolls = useMemo(() => {
    if (karantinaSearch.trim().length === 0) return [];
    const visibleIds = new Set(filteredKarantinaRolls.map((r) => r.id));
    return selectedRolls.filter((r) => !visibleIds.has(r.id));
  }, [karantinaSearch, filteredKarantinaRolls, selectedRolls]);

  const toggleRollSelection = (rollId: string, supplierName: string) => {
    if (selectedRollIds.includes(rollId)) {
      setSelectedRollIds((prev) => prev.filter((id) => id !== rollId));
      return;
    }
    if (lockedSupplier !== null && normalizeReturSupplierKey(lockedSupplier) !== normalizeReturSupplierKey(supplierName)) {
      onNotify(
        false,
        `Satu Surat Jalan Retur hanya untuk satu supplier (${lockedSupplier}).`,
      );
      return;
    }
    setSelectedRollIds((prev) => [...prev, rollId]);
  };

  const buildCreateSnapshot = (): CreateSjConfirmSnapshot => ({
    count: selectedRolls.length,
    totalYards: totalSelectedReturnYards,
    supplier: lockedSupplier ?? '-',
    rollCodes: selectedRolls.map((r) => r.qrCode),
    hiddenRollCodes: hiddenSelectedRolls.map((r) => r.qrCode),
    rollIds: selectedRolls.map((r) => r.id),
  });

  const openCreateConfirm = () => {
    createMut.clearSubmitError();
    setCreateSnapshot(buildCreateSnapshot());
    setConfirmCreateOpen(true);
  };

  const handleConfirmCreateSj = () => {
    const snap = createSnapshot ?? (selectedRolls.length > 0 ? buildCreateSnapshot() : null);
    if (!snap || snap.count === 0) return;
    if (!createSnapshot) setCreateSnapshot(snap);
    const payload = {
      supplierName: snap.supplier,
      rollIds: snap.rollIds,
      notes: sjNotes.trim() || undefined,
    };
    createMut.runConfirmedMutation({
      mutate: () => createSuratJalanRetur(payload),
      onConfirmed: (res) => {
        setConfirmCreateOpen(false);
        setCreateSnapshot(null);
        onNotify(true, res.message);
        setSelectedRollIds([]);
        setSjNotes('');
        if (res.data) setPrintSj(res.data);
      },
      onRejected: (msg) => onNotify(false, msg),
    });
  };

  const printSjRolls = useMemo(() => {
    if (!printSj) return [];
    const setIds = new Set(printSj.rollIds);
    return fabricRolls.filter((r) => setIds.has(r.id));
  }, [printSj, fabricRolls]);

  const activeCreateSnap = confirmCreateOpen && createSnapshot ? createSnapshot : buildCreateSnapshot();

  return (
    <div className="space-y-5">
      <FabricReturPickupBanner
        rolls={pickupRolls} motifMap={motifMap} spkMap={spkMap} canWrite={canWrite && Boolean(onScanTerimaRetur)}
        defaultRackCode={defaultReturRack}
        onScanTerima={() => onScanTerimaRetur?.({ warehouseId: pickupWarehouseId })}
      />

      {/* Section 1: Rak Retur */}
      <div className="overflow-clip rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-alora-border bg-alora-linen p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="alora-type-subheading">
                Roll Cacat di Rak Retur ({karantinaRolls.length} Roll)
              </h3>
              {showMultiWh && warehouseFilter && warehouseFilter !== 'ALL' ? (
                <StatusBadge label={formatWarehouseCodeAndName(warehouseFilter, warehouses)} tone="navy" size="sm" />
              ) : null}
            </div>
            <p className="alora-type-caption mt-0.5">
              {canWrite
                ? 'Pilih roll dari supplier yang sama untuk menerbitkan Surat Jalan Retur.'
                : 'Daftar roll cacat yang ditahan di rak retur menunggu Surat Jalan Retur Supplier.'}
            </p>
          </div>
          {canWrite ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label htmlFor="fabric-retur-sj-notes" className="sr-only">
                Catatan Surat Jalan Retur
              </label>
              <MarqueeTextInput
                id="fabric-retur-sj-notes"
                name="sjReturNotes"
                type="text"
                autoComplete="off"
                aria-label="Catatan Surat Jalan Retur"
                value={sjNotes}
                onChange={(e) => setSjNotes(e.target.value)}
                placeholder="Catatan Surat Jalan (opsional)..."
                wrapperClassName="sm:w-56"
                className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A]"
              />
              <button
                type="button"
                disabled={selectedRolls.length === 0}
                onClick={openCreateConfirm}
                className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45"
              >
                <FileText className="h-4 w-4 text-alora-gold" />
                <span>Buat Surat Jalan Retur ({selectedRolls.length})</span>
              </button>
            </div>
          ) : null}
        </div>

        <ListSearchBar
          value={karantinaSearch}
          onChange={(next) => {
            setKarantinaSearch(next);
            setKarantinaLimit(GUDANG_LIST_PAGE_STEP);
          }}
          placeholder="Cari kode QR roll, motif, supplier, atau alasan cacat..."
          ariaLabel="Cari roll di rak retur"
          shownCount={filteredKarantinaRolls.length}
          totalCount={karantinaRolls.length}
          unitLabel="Roll"
        />

        <div className="lg:max-h-[65vh] lg:overflow-auto">
          <KarantinaMobileList
            rolls={visibleKarantinaRolls}
            motifMap={motifMap}
            canWrite={canWrite}
            showFinancials={showFinancials}
            currentUser={currentUser}
            selectedRollIds={selectedRollIds}
            selectedCount={selectedRolls.length}
            lockedSupplier={lockedSupplier}
            isFiltered={karantinaSearch.trim().length > 0}
            onToggleRoll={toggleRollSelection}
            onCreateSj={openCreateConfirm}
          />

          <KarantinaDesktopTable
            rolls={visibleKarantinaRolls}
            motifMap={motifMap}
            canWrite={canWrite}
            showFinancials={showFinancials}
            currentUser={currentUser}
            selectedRollIds={selectedRollIds}
            lockedSupplier={lockedSupplier}
            isFiltered={karantinaSearch.trim().length > 0}
            onToggleRoll={toggleRollSelection}
          />
        </div>

        <ListLoadMoreBar
          shownCount={visibleKarantinaRolls.length}
          totalCount={filteredKarantinaRolls.length}
          step={GUDANG_LIST_PAGE_STEP}
          unitLabel="Roll"
          onLoadMore={() => setKarantinaLimit((prev) => prev + GUDANG_LIST_PAGE_STEP)}
        />
      </div>

      <FabricSjReturSection
        suratJalans={suratJalanReturs} fabricRolls={fabricRolls} motifMap={motifMap}
        initialSearch={initialSjSearch} canWrite={canWrite} canSettle={canSettle} canPrintA4={canPrintSjA4}
        showFinancials={showFinancials} currentUser={currentUser}
        onPrint={setPrintSj}
        onShip={(sj) => { shipMut.clearSubmitError(); setShipTarget(sj); }}
        onSettle={(sj) => { settleMut.clearSubmitError(); setSettleTarget(sj); }}
      />

      {canWrite ? (
        <>
          <ConfirmDialog
            open={confirmCreateOpen}
            title="Terbitkan & Cetak Surat Jalan Retur"
            description="Surat Jalan Retur akan diterbitkan pada status Rak Retur dan siap dilanjutkan ke Tahap 1 pengiriman oleh Admin Gudang."
            confirmLabel="Buat & Cetak A4"
            details={[
              { label: 'Tujuan Supplier', value: activeCreateSnap.supplier },
              { label: 'Jumlah Roll', value: `${activeCreateSnap.count} Roll` },
              { label: 'Kode QR Roll', value: activeCreateSnap.rollCodes.join(', ') || '-' },
              { label: 'Total Yard Diretur', value: formatQty(activeCreateSnap.totalYards, 'Yard') },
            ]}
            warnings={
              activeCreateSnap.hiddenRollCodes.length > 0
                ? [
                    `${activeCreateSnap.hiddenRollCodes.length} roll terpilih (${activeCreateSnap.hiddenRollCodes.join(', ')}) sedang tersembunyi oleh filter pencarian aktif namun tetap akan dimasukkan ke Surat Jalan Retur ini.`,
                  ]
                : undefined
            }
            isSubmitting={createMut.isSubmitting}
            errorMessage={createMut.submitError}
            onConfirm={handleConfirmCreateSj}
            onCancel={() => { if (!createMut.isSubmitting) { createMut.clearSubmitError(); setConfirmCreateOpen(false); setCreateSnapshot(null); } }}
          />

          <ConfirmDialog
            open={Boolean(shipTarget)}
            title="Konfirmasi Tahap 1 — Selesai Dikirim"
            description="Pastikan roll fisik telah diserahkan ke ekspedisi/supplier sesuai dokumen Surat Jalan Retur."
            confirmLabel="Tandai Selesai Dikirim"
            details={shipTarget ? [
              { label: 'No. Surat Jalan', value: shipTarget.sjNumber },
              { label: 'Tujuan Supplier', value: shipTarget.supplierName },
              { label: 'Jumlah Roll', value: `${shipTarget.rollIds.length} Roll` },
              { label: 'Petugas Gudang', value: currentUser?.fullName ?? '-' },
            ] : []}
            isSubmitting={shipMut.isSubmitting}
            errorMessage={shipMut.submitError}
            onConfirm={() => {
              if (!shipTarget) return;
              const sjId = shipTarget.id;
              shipMut.runConfirmedMutation({
                mutate: () => updateSuratJalanReturStatus({ sjId, status: 'dikirim_ke_supplier' }),
                onConfirmed: (res) => { setShipTarget(null); onNotify(true, res.message); },
                onRejected: (msg) => onNotify(false, msg),
              });
            }}
            onCancel={() => { if (!shipMut.isSubmitting) { shipMut.clearSubmitError(); setShipTarget(null); } }}
          />
        </>
      ) : null}

      {canSettle ? (
        <SettleReturModal
          target={settleTarget}
          isSubmitting={settleMut.isSubmitting}
          errorMessage={settleMut.submitError}
          onConfirm={(settlementType, settlementAmountRp) => {
            if (!settleTarget) return;
            const sjId = settleTarget.id;
            settleMut.runConfirmedMutation({
              mutate: () => updateSuratJalanReturStatus({ sjId, status: 'selesai_retur', settlementType, settlementAmountRp }),
              onConfirmed: (res) => { setSettleTarget(null); onNotify(true, res.message); },
              onRejected: (msg) => onNotify(false, msg),
            });
          }}
          onClose={() => { if (!settleMut.isSubmitting) { settleMut.clearSubmitError(); setSettleTarget(null); } }}
        />
      ) : null}

      {canPrintSjA4 ? (
        <SuratJalanReturPrintModal
          sj={printSj}
          rolls={printSjRolls}
          motifMap={motifMap}
          actorName={canWrite ? currentUser?.fullName : undefined}
          isWarehouseActor={canWrite}
          onClose={() => setPrintSj(null)}
        />
      ) : null}
    </div>
  );
};
