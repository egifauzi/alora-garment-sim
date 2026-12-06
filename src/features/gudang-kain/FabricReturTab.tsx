import React, { useEffect, useMemo, useState } from 'react';
import { FileText } from 'lucide-react';
import { ConfirmDialog } from '../../components/shared';
import { useAloraStore } from '../../store/useAloraStore';
import type { SuratJalanRetur } from '../../types';
import { canViewFinancials, formatQty } from '../../utils/formatters';
import {
  KarantinaDesktopTable,
  SjReturDesktopTable,
} from './FabricReturDesktopTables';
import {
  KarantinaMobileList,
  SjReturMobileList,
} from './FabricReturMobileCards';
import {
  SettleReturModal,
  SuratJalanReturPrintModal,
} from './SuratJalanReturPrintModal';

interface FabricReturTabProps {
  canWrite: boolean;
  onNotify: (ok: boolean, text: string) => void;
}

export const FabricReturTab: React.FC<FabricReturTabProps> = ({
  canWrite,
  onNotify,
}) => {
  const {
    currentUser,
    fabricMotifs,
    fabricRolls,
    suratJalanReturs,
    createSuratJalanRetur,
    updateSuratJalanReturStatus,
  } = useAloraStore();

  const showFinancials = canViewFinancials(currentUser);

  const [selectedRollIds, setSelectedRollIds] = useState<string[]>([]);
  const [sjNotes, setSjNotes] = useState('');
  const [confirmCreateOpen, setConfirmCreateOpen] = useState(false);

  const [printSj, setPrintSj] = useState<SuratJalanRetur | null>(null);
  const [settleTarget, setSettleTarget] = useState<SuratJalanRetur | null>(null);

  const motifMap = useMemo(() => new Map(fabricMotifs.map((m) => [m.id, m])), [fabricMotifs]);
  const karantinaRolls = useMemo(
    () => fabricRolls.filter((r) => r.status === 'karantina_retur'),
    [fabricRolls]
  );

  useEffect(() => {
    setSelectedRollIds((prev) => {
      const valid = prev.filter((id) => karantinaRolls.some((r) => r.id === id));
      return valid.length === prev.length ? prev : valid;
    });
  }, [karantinaRolls]);

  useEffect(() => {
    if (printSj && !suratJalanReturs.some((s) => s.id === printSj.id)) setPrintSj(null);
    if (settleTarget && !suratJalanReturs.some((s) => s.id === settleTarget.id)) {
      setSettleTarget(null);
    }
  }, [suratJalanReturs, printSj, settleTarget]);

  const selectedRolls = useMemo(
    () => karantinaRolls.filter((r) => selectedRollIds.includes(r.id)),
    [karantinaRolls, selectedRollIds]
  );

  const lockedSupplier = selectedRolls[0]?.supplierName ?? null;
  const totalSelectedReturnYards = useMemo(
    () => selectedRolls.reduce((sum, r) => sum + r.yardReturned, 0),
    [selectedRolls]
  );

  const toggleRollSelection = (rollId: string, supplierName: string) => {
    if (selectedRollIds.includes(rollId)) {
      setSelectedRollIds((prev) => prev.filter((id) => id !== rollId));
      return;
    }
    if (lockedSupplier && lockedSupplier !== supplierName) {
      onNotify(
        false,
        `Satu Surat Jalan Retur hanya untuk satu supplier (${lockedSupplier}).`
      );
      return;
    }
    setSelectedRollIds((prev) => [...prev, rollId]);
  };

  const handleConfirmCreateSj = () => {
    setConfirmCreateOpen(false);
    if (selectedRolls.length === 0) return;
    const res = createSuratJalanRetur({
      supplierName: selectedRolls[0].supplierName,
      rollIds: selectedRollIds,
      notes: sjNotes.trim() || undefined,
    });
    onNotify(res.ok, res.message);
    if (res.ok && res.data) {
      setSelectedRollIds([]);
      setSjNotes('');
      setPrintSj(res.data);
    }
  };

  const printSjRolls = useMemo(() => {
    if (!printSj) return [];
    const setIds = new Set(printSj.rollIds);
    return fabricRolls.filter((r) => setIds.has(r.id));
  }, [printSj, fabricRolls]);

  return (
    <div className="space-y-5">
      {/* Section 1: Karantina Retur */}
      <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-alora-border bg-alora-linen p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="alora-type-subheading">
              Karantina Kain Cacat dari Meja Cutting ({karantinaRolls.length} Roll)
            </h3>
            <p className="alora-type-caption mt-0.5">
              {canWrite
                ? 'Pilih roll dari supplier yang sama untuk menerbitkan Surat Jalan Retur.'
                : 'Daftar roll cacat yang dikarantina menunggu Surat Jalan Retur Supplier.'}
            </p>
          </div>
          {canWrite ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                value={sjNotes}
                onChange={(e) => setSjNotes(e.target.value)}
                placeholder="Catatan Surat Jalan (opsional)..."
                className="min-h-11 sm:min-h-10 rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] sm:w-56"
              />
              <button
                type="button"
                disabled={selectedRolls.length === 0}
                onClick={() => setConfirmCreateOpen(true)}
                className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45"
              >
                <FileText className="h-4 w-4 text-alora-gold" />
                <span>Buat Surat Jalan Retur ({selectedRolls.length})</span>
              </button>
            </div>
          ) : null}
        </div>

        <KarantinaMobileList
          rolls={karantinaRolls}
          motifMap={motifMap}
          canWrite={canWrite}
          showFinancials={showFinancials}
          currentUser={currentUser}
          selectedRollIds={selectedRollIds}
          lockedSupplier={lockedSupplier}
          onToggleRoll={toggleRollSelection}
        />

        <KarantinaDesktopTable
          rolls={karantinaRolls}
          motifMap={motifMap}
          canWrite={canWrite}
          showFinancials={showFinancials}
          currentUser={currentUser}
          selectedRollIds={selectedRollIds}
          lockedSupplier={lockedSupplier}
          onToggleRoll={toggleRollSelection}
        />
      </div>

      {/* Section 2: Daftar Surat Jalan Retur */}
      <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
          <h3 className="alora-type-subheading">
            Daftar Surat Jalan Retur Supplier ({suratJalanReturs.length})
          </h3>
          <p className="alora-type-caption mt-0.5">
            Karantina -&gt; Dikirim ke Supplier -&gt; Selesai Retur
          </p>
        </div>

        <SjReturMobileList
          suratJalans={suratJalanReturs}
          fabricRolls={fabricRolls}
          motifMap={motifMap}
          canWrite={canWrite}
          showFinancials={showFinancials}
          currentUser={currentUser}
          onPrint={setPrintSj}
          onSettle={setSettleTarget}
        />

        <SjReturDesktopTable
          suratJalans={suratJalanReturs}
          fabricRolls={fabricRolls}
          motifMap={motifMap}
          canWrite={canWrite}
          showFinancials={showFinancials}
          currentUser={currentUser}
          onPrint={setPrintSj}
          onSettle={setSettleTarget}
        />
      </div>

      <ConfirmDialog
        open={confirmCreateOpen}
        title="Terbitkan & Cetak Surat Jalan Retur"
        description="Status roll terpilih akan berubah menjadi Dikirim ke Supplier dan dokumen Surat Jalan A4 siap dicetak."
        confirmLabel="Buat & Cetak A4"
        details={[
          { label: 'Tujuan Supplier', value: lockedSupplier ?? '-' },
          { label: 'Jumlah Roll', value: `${selectedRolls.length} Roll` },
          { label: 'Total Yard Diretur', value: formatQty(totalSelectedReturnYards, 'Yard') },
        ]}
        onConfirm={handleConfirmCreateSj}
        onCancel={() => setConfirmCreateOpen(false)}
      />

      <SettleReturModal
        target={settleTarget}
        onConfirm={(settlementType) => {
          if (!settleTarget) return;
          const res = updateSuratJalanReturStatus({
            sjId: settleTarget.id,
            status: 'selesai_retur',
            settlementType,
          });
          onNotify(res.ok, res.message);
          setSettleTarget(null);
        }}
        onClose={() => setSettleTarget(null)}
      />

      <SuratJalanReturPrintModal
        sj={printSj}
        rolls={printSjRolls}
        motifMap={motifMap}
        actorName={currentUser?.fullName}
        onClose={() => setPrintSj(null)}
      />
    </div>
  );
};
