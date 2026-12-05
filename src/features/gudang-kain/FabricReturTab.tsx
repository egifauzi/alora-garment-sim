import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileText, Printer } from 'lucide-react';
import { ConfirmDialog, StatusBadge } from '../../components/shared';
import { useAloraStore } from '../../store/useAloraStore';
import type { SuratJalanRetur } from '../../types';
import {
  canViewFinancials,
  formatDateWib,
  formatQty,
  formatRp,
} from '../../utils/formatters';
import {
  KarantinaMobileList,
  SjReturMobileList,
} from './FabricReturMobileCards';
import {
  SettleReturModal,
  SuratJalanReturPrintModal,
} from './SuratJalanReturPrintModal';
import {
  SETTLEMENT_LABELS,
  SJ_RETUR_STATUS_META,
  padRollNum,
} from './fabricUiHelpers';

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
            <h3 className="font-display text-sm font-bold text-[#14171A]">
              Karantina Kain Cacat dari Meja Cutting ({karantinaRolls.length} Roll)
            </h3>
            <p className="text-xs text-[#5A6065]">
              Pilih roll dari supplier yang sama untuk menerbitkan Surat Jalan Retur.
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

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-alora-border bg-alora-stone text-[11px] font-semibold uppercase tracking-wider text-[#5A6065]">
                {canWrite ? <th className="w-12 py-3 px-4">Pilih</th> : null}
                <th className="py-3 px-4">Kode Roll</th>
                <th className="py-3 px-4">Motif &amp; Supplier</th>
                <th className="py-3 px-4 text-right">Awal / Terpakai</th>
                <th className="py-3 px-4 text-right">Yard Diretur</th>
                {showFinancials ? <th className="py-3 px-4 text-right">Nilai Klaim</th> : null}
                <th className="py-3 px-4">Alasan Cacat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-alora-border">
              {karantinaRolls.length === 0 ? (
                <tr>
                  <td
                    colSpan={(canWrite ? 1 : 0) + (showFinancials ? 6 : 5)}
                    className="py-8 px-4 text-center text-xs text-[#5A6065]"
                  >
                    Tidak ada roll dalam Karantina Retur saat ini.
                  </td>
                </tr>
              ) : (
                karantinaRolls.map((roll) => {
                  const motif = motifMap.get(roll.motifId);
                  const checked = selectedRollIds.includes(roll.id);
                  const disabledBySupplier =
                    Boolean(lockedSupplier) &&
                    lockedSupplier !== roll.supplierName &&
                    !checked;

                  return (
                    <tr key={roll.id} className="hover:bg-alora-linen/70">
                      {canWrite ? (
                        <td className="py-3 px-4">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={disabledBySupplier}
                            onChange={() => toggleRollSelection(roll.id, roll.supplierName)}
                            className="h-4 w-4 rounded border-alora-border-strong"
                          />
                        </td>
                      ) : null}
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-[#14171A]">{roll.qrCode}</div>
                        <div className="text-[11px] text-[#5A6065]">
                          {padRollNum(roll.rollNumber)} •{' '}
                          {formatDateWib(roll.returnedAt ?? roll.receivedAt)}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#14171A]">
                          {motif?.motifName ?? roll.motifId} ({motif?.colorVariant})
                        </div>
                        <div className="text-[11px] text-[#5A6065]">{roll.supplierName}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#474D52]">
                        {formatQty(roll.yardInitial)} / {formatQty(roll.yardUsedInSpk)} Yd
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-sm font-extrabold text-red-700">
                        {formatQty(roll.yardReturned, 'Yd')}
                      </td>
                      {showFinancials ? (
                        <td className="py-3 px-4 text-right font-mono font-semibold text-[#14171A]">
                          {formatRp(roll.yardReturned * roll.pricePerYardRp, currentUser)}
                        </td>
                      ) : null}
                      <td className="py-3 px-4 text-[#474D52]">
                        {roll.defectReason || 'Cacat kain di meja gelar'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 2: Daftar Surat Jalan Retur */}
      <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-5 py-3.5">
          <h3 className="font-display text-sm font-bold text-[#14171A]">
            Daftar Surat Jalan Retur Supplier ({suratJalanReturs.length})
          </h3>
          <span className="text-xs text-[#5A6065]">
            Karantina -&gt; Dikirim ke Supplier -&gt; Selesai Retur
          </span>
        </div>

        <SjReturMobileList
          suratJalans={suratJalanReturs}
          fabricRolls={fabricRolls}
          canWrite={canWrite}
          showFinancials={showFinancials}
          currentUser={currentUser}
          onPrint={setPrintSj}
          onSettle={setSettleTarget}
        />

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-alora-border bg-alora-stone text-[11px] font-semibold uppercase tracking-wider text-[#5A6065]">
                <th className="py-3 px-4">No. Surat Jalan</th>
                <th className="py-3 px-4">Supplier</th>
                <th className="py-3 px-4 text-right">Total Diretur</th>
                {showFinancials ? <th className="py-3 px-4 text-right">Nilai Klaim</th> : null}
                <th className="py-3 px-4">Penyelesaian</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-alora-border">
              {suratJalanReturs.length === 0 ? (
                <tr>
                  <td
                    colSpan={showFinancials ? 7 : 6}
                    className="py-8 px-4 text-center text-xs text-[#5A6065]"
                  >
                    Belum ada Surat Jalan Retur yang diterbitkan.
                  </td>
                </tr>
              ) : (
                suratJalanReturs.map((sj) => {
                  const idSet = new Set(sj.rollIds);
                  const rolls = fabricRolls.filter((r) => idSet.has(r.id));
                  const yards = rolls.reduce((s, r) => s + r.yardReturned, 0);
                  const stMeta = SJ_RETUR_STATUS_META[sj.status];

                  return (
                    <tr key={sj.id} className="hover:bg-alora-linen/70">
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-[#14171A]">{sj.sjNumber}</div>
                        <div className="text-[11px] text-[#5A6065]">
                          {formatDateWib(sj.shippedAt ?? sj.createdAt, true)}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#14171A]">{sj.supplierName}</div>
                        {sj.notes ? <div className="text-[11px] text-[#5A6065]">{sj.notes}</div> : null}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#14171A]">
                        {sj.rollIds.length} Roll • {formatQty(yards, 'Yd')}
                      </td>
                      {showFinancials ? (
                        <td className="py-3 px-4 text-right font-mono font-semibold text-[#14171A]">
                          {formatRp(sj.settlementAmountRp, currentUser)}
                        </td>
                      ) : null}
                      <td className="py-3 px-4 text-[#474D52]">{SETTLEMENT_LABELS[sj.settlementType]}</td>
                      <td className="py-3 px-4">
                        <StatusBadge label={stMeta.label} tone={stMeta.tone} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPrintSj(sj)}
                            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#14171A] hover:border-alora-navy"
                          >
                            <Printer className="h-3.5 w-3.5 text-alora-navy" />
                            <span>Cetak A4</span>
                          </button>
                          {canWrite && sj.status === 'dikirim_ke_supplier' ? (
                            <button
                              type="button"
                              onClick={() => setSettleTarget(sj)}
                              className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Selesai Retur</span>
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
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
