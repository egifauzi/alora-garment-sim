import React, { useEffect, useMemo, useState } from 'react';
import { FileText } from 'lucide-react';
import { ConfirmDialog, ListLoadMoreBar, ListSearchBar, MarqueeTextInput, StatusBadge } from '../../components/shared';
import { isRollAwaitingSjRetur } from '../../domain/spkRollAndQuarantineMetrics';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type SuratJalanRetur } from '../../types';
import { canViewFinancials, formatQty, hasRoleCapability } from '../../utils/formatters';
import { filterRollsByWarehouseScope, formatWarehouseCodeAndName } from './fabricScanSpkHelpers';
import { KarantinaDesktopTable, SjReturDesktopTable } from './FabricReturDesktopTables';
import { KarantinaMobileList, SjReturMobileList } from './FabricReturMobileCards';
import { GUDANG_LIST_PAGE_STEP, filterPendingOrKarantinaRolls, filterSuratJalanReturs } from './fabricUiHelpers';
import { SettleReturModal, SuratJalanReturPrintModal } from './SuratJalanReturPrintModal';

interface FabricReturTabProps {
  canWrite: boolean;
  warehouseFilter?: string;
  onNotify: (ok: boolean, text: string) => void;
  initialKarantinaSearch?: string;
  initialSjSearch?: string;
  initialSelectedRollIds?: string[];
  initialConfirmCreateOpen?: boolean;
}

export const FabricReturTab: React.FC<FabricReturTabProps> = ({
  canWrite, warehouseFilter, onNotify, initialKarantinaSearch = '', initialSjSearch = '',
  initialSelectedRollIds = [], initialConfirmCreateOpen = false,
}) => {
  const {
    currentUser, companySettings, warehouses, fabricMotifs, fabricRolls, suratJalanReturs,
    createSuratJalanRetur, updateSuratJalanReturStatus, afterServerConfirm,
  } = useAloraStore();
  const showMultiWh = isMultiWarehouseEnabled(companySettings);

  const showFinancials = canViewFinancials(currentUser);
  const canSettle = hasRoleCapability(currentUser, 'admin_finance');
  const canPrintSjA4 = canWrite || hasRoleCapability(currentUser, 'owner') || canSettle;

  const [selectedRollIds, setSelectedRollIds] = useState<string[]>(initialSelectedRollIds);
  const [sjNotes, setSjNotes] = useState('');
  const [confirmCreateOpen, setConfirmCreateOpen] = useState(initialConfirmCreateOpen);

  const [karantinaSearch, setKarantinaSearch] = useState(initialKarantinaSearch);
  const [karantinaLimit, setKarantinaLimit] = useState(GUDANG_LIST_PAGE_STEP);
  const [sjSearch, setSjSearch] = useState(initialSjSearch);
  const [sjLimit, setSjLimit] = useState(GUDANG_LIST_PAGE_STEP);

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
  const filteredKarantinaRolls = useMemo(() => filterPendingOrKarantinaRolls(karantinaRolls, motifMap, karantinaSearch), [karantinaRolls, motifMap, karantinaSearch]);
  const visibleKarantinaRolls = useMemo(() => filteredKarantinaRolls.slice(0, karantinaLimit), [filteredKarantinaRolls, karantinaLimit]);
  const filteredSuratJalans = useMemo(() => filterSuratJalanReturs(suratJalanReturs, fabricRolls, motifMap, sjSearch), [suratJalanReturs, fabricRolls, motifMap, sjSearch]);
  const visibleSuratJalans = useMemo(() => filteredSuratJalans.slice(0, sjLimit), [filteredSuratJalans, sjLimit]);

  useEffect(() => {
    if (createMut.isSubmitting) return;
    setSelectedRollIds((prev) => {
      const valid = prev.filter((id) => karantinaRolls.some((r) => r.id === id));
      return valid.length === prev.length ? prev : valid;
    });
  }, [karantinaRolls, createMut.isSubmitting]);

  useEffect(() => {
    if (printSj && !suratJalanReturs.some((s) => s.id === printSj.id)) setPrintSj(null);
    if (shipTarget && !suratJalanReturs.some((s) => s.id === shipTarget.id)) setShipTarget(null);
    if (settleTarget && !suratJalanReturs.some((s) => s.id === settleTarget.id)) {
      setSettleTarget(null);
    }
  }, [suratJalanReturs, printSj, shipTarget, settleTarget]);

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
    if (lockedSupplier && lockedSupplier !== supplierName) {
      onNotify(
        false,
        `Satu Surat Jalan Retur hanya untuk satu supplier (${lockedSupplier}).`,
      );
      return;
    }
    setSelectedRollIds((prev) => [...prev, rollId]);
  };

  const openCreateConfirm = () => {
    createMut.clearSubmitError();
    setConfirmCreateOpen(true);
  };

  const handleConfirmCreateSj = () => {
    if (selectedRolls.length === 0) return;
    const payload = {
      supplierName: selectedRolls[0].supplierName,
      rollIds: selectedRollIds,
      notes: sjNotes.trim() || undefined,
    };
    createMut.runConfirmedMutation({
      mutate: () => createSuratJalanRetur(payload),
      onConfirmed: (res) => {
        setConfirmCreateOpen(false);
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

  return (
    <div className="space-y-5">
      {/* Section 1: Karantina Retur */}
      <div className="overflow-clip rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-alora-border bg-alora-linen p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="alora-type-subheading">
                Karantina Kain Cacat dari Meja Cutting ({karantinaRolls.length} Roll)
              </h3>
              {showMultiWh && warehouseFilter && warehouseFilter !== 'ALL' ? (
                <StatusBadge label={formatWarehouseCodeAndName(warehouseFilter, warehouses)} tone="navy" size="sm" />
              ) : null}
            </div>
            <p className="alora-type-caption mt-0.5">
              {canWrite
                ? 'Pilih roll dari supplier yang sama untuk menerbitkan Surat Jalan Retur.'
                : 'Daftar roll cacat yang dikarantina menunggu Surat Jalan Retur Supplier.'}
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
          ariaLabel="Cari roll karantina retur"
          shownCount={filteredKarantinaRolls.length}
          totalCount={karantinaRolls.length}
          unitLabel="Roll"
        />

        <div className="md:max-h-[65vh] md:overflow-auto">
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

      {/* Section 2: Daftar Surat Jalan Retur */}
      <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
          <h3 className="alora-type-subheading">
            Daftar Surat Jalan Retur Supplier ({suratJalanReturs.length})
          </h3>
          <p className="alora-type-caption mt-0.5">
            Karantina Retur → Tahap 1 Gudang (Selesai Dikirim) → Tahap 2 Finance (Selesai Penyelesaian) → Selesai Retur
          </p>
        </div>

        <ListSearchBar
          value={sjSearch}
          onChange={(next) => {
            setSjSearch(next);
            setSjLimit(GUDANG_LIST_PAGE_STEP);
          }}
          placeholder="Cari nomor SJ, supplier, kode QR roll, atau status..."
          ariaLabel="Cari surat jalan retur"
          shownCount={filteredSuratJalans.length}
          totalCount={suratJalanReturs.length}
          unitLabel="SJ"
        />

        <div className="md:max-h-[65vh] md:overflow-auto">
          <SjReturMobileList
            suratJalans={visibleSuratJalans}
            fabricRolls={fabricRolls}
            motifMap={motifMap}
            canWrite={canWrite}
            canSettle={canSettle}
            canPrintA4={canPrintSjA4}
            showFinancials={showFinancials}
            currentUser={currentUser}
            isFiltered={sjSearch.trim().length > 0}
            onPrint={setPrintSj}
            onShip={(sj) => { shipMut.clearSubmitError(); setShipTarget(sj); }}
            onSettle={(sj) => { settleMut.clearSubmitError(); setSettleTarget(sj); }}
          />

          <SjReturDesktopTable
            suratJalans={visibleSuratJalans}
            fabricRolls={fabricRolls}
            motifMap={motifMap}
            canWrite={canWrite}
            canSettle={canSettle}
            canPrintA4={canPrintSjA4}
            showFinancials={showFinancials}
            currentUser={currentUser}
            isFiltered={sjSearch.trim().length > 0}
            onPrint={setPrintSj}
            onShip={(sj) => { shipMut.clearSubmitError(); setShipTarget(sj); }}
            onSettle={(sj) => { settleMut.clearSubmitError(); setSettleTarget(sj); }}
          />
        </div>

        <ListLoadMoreBar
          shownCount={visibleSuratJalans.length}
          totalCount={filteredSuratJalans.length}
          step={GUDANG_LIST_PAGE_STEP}
          unitLabel="SJ"
          onLoadMore={() => setSjLimit((prev) => prev + GUDANG_LIST_PAGE_STEP)}
        />
      </div>

      {canWrite ? (
        <>
          <ConfirmDialog
            open={confirmCreateOpen}
            title="Terbitkan & Cetak Surat Jalan Retur"
            description="Surat Jalan Retur akan diterbitkan pada status Karantina Retur dan siap dilanjutkan ke Tahap 1 pengiriman oleh Admin Gudang."
            confirmLabel="Buat & Cetak A4"
            details={[
              { label: 'Tujuan Supplier', value: lockedSupplier ?? '-' },
              { label: 'Jumlah Roll', value: `${selectedRolls.length} Roll` },
              { label: 'Kode QR Roll', value: selectedRolls.map((r) => r.qrCode).join(', ') || '-' },
              { label: 'Total Yard Diretur', value: formatQty(totalSelectedReturnYards, 'Yard') },
            ]}
            warnings={
              hiddenSelectedRolls.length > 0
                ? [
                    `${hiddenSelectedRolls.length} roll terpilih (${hiddenSelectedRolls.map((r) => r.qrCode).join(', ')}) sedang tersembunyi oleh filter pencarian aktif namun tetap akan dimasukkan ke Surat Jalan Retur ini.`,
                  ]
                : undefined
            }
            isSubmitting={createMut.isSubmitting}
            errorMessage={createMut.submitError}
            onConfirm={handleConfirmCreateSj}
            onCancel={() => { if (!createMut.isSubmitting) { createMut.clearSubmitError(); setConfirmCreateOpen(false); } }}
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
