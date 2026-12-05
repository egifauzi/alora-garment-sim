import React, { useEffect, useMemo, useState } from 'react';
import { QrCode } from 'lucide-react';
import type {
  ActionResult,
  FabricMotif,
  FabricRoll,
  MasterModel,
  ProductionSpk,
  RemnantPermakStock,
  SizeCutBreakdown,
  SpkMotifItem,
  UserProfile,
  WasteLog,
} from '../../types';
import { formatQty } from '../../utils/formatters';
import { EmptyState, EntityThumbnail, StatusBadge } from '../../components/shared';
import { CuttingMatrixCard } from './CuttingMatrixCard';
import { CuttingRejectModal } from './CuttingRejectModal';
import { PermakStockCard } from './PermakStockCard';
import { WasteMajunCard } from './WasteMajunCard';

export interface TabMejaGelarCuttingProps {
  canWrite: boolean;
  currentUser: UserProfile | null;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  fabricRolls: FabricRoll[];
  remnantPermakStocks: RemnantPermakStock[];
  wasteLogs: WasteLog[];
  onFlagDefectiveRoll: (params: { qrCode: string; yardReturned: number; defectReason: string }) => ActionResult<FabricRoll>;
  onSaveCuttingBreakdown: (params: { spkMotifId: string; sizeCutBreakdown: SizeCutBreakdown; permakMetersAdded?: number }) => ActionResult;
  onLogPermakManual: (params: { motifId: string; meters: number; spkId?: string; notes?: string }) => ActionResult;
  onLogWasteMajun: (params: { weightKg: number; spkId?: string; buyerNotes?: string }) => ActionResult<WasteLog>;
  onMarkWasteSold: (params: { wasteId: string; soldDate: string; soldAmountRp: number; buyerNotes?: string }) => ActionResult;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
}

export const TabMejaGelarCutting: React.FC<TabMejaGelarCuttingProps> = ({
  canWrite,
  currentUser,
  spks,
  spkMotifs,
  models,
  fabricMotifs,
  fabricRolls,
  remnantPermakStocks,
  wasteLogs,
  onFlagDefectiveRoll,
  onSaveCuttingBreakdown,
  onLogPermakManual,
  onLogWasteMajun,
  onMarkWasteSold,
  onFeedback,
}) => {
  const [selectedSpkId, setSelectedSpkId] = useState<string>(spks[0]?.id ?? '');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [selectedRejectRoll, setSelectedRejectRoll] = useState<FabricRoll | null>(null);

  useEffect(() => {
    if (!spks.some((s) => s.id === selectedSpkId)) {
      setSelectedSpkId(spks[0]?.id ?? '');
    }
  }, [spks, selectedSpkId]);

  useEffect(() => {
    if (selectedRejectRoll && !fabricRolls.some((r) => r.id === selectedRejectRoll.id)) {
      setSelectedRejectRoll(null);
    }
  }, [fabricRolls, selectedRejectRoll]);

  const activeSpk = useMemo(() => spks.find((s) => s.id === selectedSpkId) ?? spks[0], [spks, selectedSpkId]);
  const motifsInSpk = useMemo(() => (activeSpk ? spkMotifs.filter((sm) => sm.spkId === activeSpk.id) : []), [activeSpk, spkMotifs]);
  const spkRolls = useMemo(() => (activeSpk ? fabricRolls.filter((r) => r.spkId === activeSpk.id) : []), [activeSpk, fabricRolls]);
  const activeModel = activeSpk ? models.find((m) => m.id === activeSpk.modelId) : undefined;

  return (
    <div className="space-y-5">
      {/* SPK Selector + Exception Reject Scan */}
      <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-4 sm:px-5">
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
            {activeSpk && (
              <EntityThumbnail
                src={activeModel?.samplePhotoUrl}
                alt={activeModel?.modelName ?? activeSpk.spkCode}
                fallbackCode={activeModel?.modelCode}
                size="sm"
              />
            )}
            <select
              value={activeSpk?.id ?? ''}
              onChange={(e) => setSelectedSpkId(e.target.value)}
              disabled={spks.length === 0}
              className="min-h-11 min-w-0 w-full appearance-none rounded-xl border border-alora-border-strong bg-white py-2 pr-9 pl-3.5 font-mono text-xs font-bold text-[#14171A] sm:w-auto"
            >
              {spks.length === 0 ? (
                <option value="">— Belum ada SPK aktif —</option>
              ) : (
                spks.map((s) => {
                  const mdl = models.find((m) => m.id === s.modelId);
                  return (
                    <option key={s.id} value={s.id}>
                      {s.spkCode} — {mdl?.modelName ?? s.modelId}
                    </option>
                  );
                })
              )}
            </select>

            {activeSpk && (
              <StatusBadge
                label={activeSpk.titikKancing > 0 ? `${activeModel?.modelCode ?? ''} • ${activeSpk.titikKancing} Titik` : `${activeModel?.modelCode ?? ''} • Tanpa Kancing`}
                tone="navy"
                mono
              />
            )}
          </div>

          <button
            type="button"
            disabled={!canWrite}
            onClick={() => setScannerOpen(true)}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-alora-danger px-4 py-2 text-xs font-semibold text-white hover:bg-alora-danger-hover disabled:opacity-45 sm:w-auto"
          >
            <QrCode className="h-4 w-4" /> Scan Kain Reject / Cacat
          </button>
        </div>

        {/* SPK Rolls List */}
        {spkRolls.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="Belum ada roll kain yang di-Scan-Out Gudang untuk SPK ini."
              description="Lakukan Scan Keluar roll kain dari Gudang Kain menuju SPK terpilih."
            />
          </div>
        ) : (
          <>
            <div className="divide-y divide-alora-border md:hidden">
              {spkRolls.map((r) => {
                const mtf = fabricMotifs.find((m) => m.id === r.motifId);
                const canFlag = r.status === 'issued_to_cutting' || r.status === 'consumed_in_spk';
                const isRetur = r.status === 'karantina_retur' || r.status === 'dikirim_ke_supplier' || r.status === 'selesai_retur';

                return (
                  <div key={r.id} className="flex items-center justify-between gap-3 p-4 text-xs">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <EntityThumbnail
                        src={mtf?.photoUrl}
                        alt={mtf?.motifName ?? r.motifId}
                        fallbackCode={mtf?.motifCode}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-[#14171A]">{r.qrCode}</span>
                          <span className="font-mono text-[11px] text-[#334155]">#R{r.rollNumber}</span>
                        </div>
                        <div className="mt-0.5 font-medium text-[#14171A]">
                          {mtf ? `${mtf.motifName} (${mtf.colorVariant})` : r.motifId}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-[#334155]">
                          <span>Pakai: <strong className="text-[#14171A]">{formatQty(r.yardUsedInSpk, 'yd')}</strong></span>
                          {r.yardReturned > 0 && <span className="font-bold text-alora-danger">Retur: {formatQty(r.yardReturned, 'yd')}</span>}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      {isRetur ? (
                        <StatusBadge label="Karantina Retur" tone="danger" />
                      ) : (
                        <StatusBadge label="Kain Oke" tone="success" />
                      )}
                      {canWrite && canFlag && (
                        <button
                          type="button"
                          onClick={() => setSelectedRejectRoll(r)}
                          className="min-h-11 sm:min-h-10 rounded-xl border border-alora-danger-border bg-white px-3 py-1.5 text-[11px] font-semibold text-alora-danger"
                        >
                          Retur Cacat
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-alora-gold/40 bg-alora-navy text-[11px] font-semibold uppercase tracking-wider text-white">
                    <th className="px-4 py-2.5">QR Roll</th>
                    <th className="px-4 py-2.5">Motif Kain</th>
                    <th className="px-4 py-2.5 text-right">Awal</th>
                    <th className="px-4 py-2.5 text-right">Terpakai SPK</th>
                    <th className="px-4 py-2.5 text-right">Diretur</th>
                    <th className="px-4 py-2.5">Status</th>
                    {canWrite && <th className="px-4 py-2.5 text-right">Sortir</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-alora-border">
                  {spkRolls.map((r) => {
                    const mtf = fabricMotifs.find((m) => m.id === r.motifId);
                    const canFlag = r.status === 'issued_to_cutting' || r.status === 'consumed_in_spk';
                    const isRetur = r.status === 'karantina_retur' || r.status === 'dikirim_ke_supplier' || r.status === 'selesai_retur';
                    return (
                      <tr key={r.id} className="hover:bg-alora-linen/40">
                        <td className="px-4 py-2.5 font-mono font-semibold tabular-nums text-[#14171A]">
                          {r.qrCode} <span className="text-[#526071]">#R{r.rollNumber}</span>
                        </td>
                        <td className="px-4 py-2.5 text-[#14171A]">
                          <div className="flex items-center gap-2.5">
                            <EntityThumbnail
                              src={mtf?.photoUrl}
                              alt={mtf?.motifName ?? r.motifId}
                              fallbackCode={mtf?.motifCode}
                              size="sm"
                            />
                            <span>{mtf ? `${mtf.motifName} (${mtf.colorVariant})` : r.motifId}</span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#334155]">{formatQty(r.yardInitial, 'yd')}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-[#14171A]">{formatQty(r.yardUsedInSpk, 'yd')}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {r.yardReturned > 0 ? <span className="font-bold text-alora-danger">{formatQty(r.yardReturned, 'yd')}</span> : <span className="text-[#526071]">0 yd</span>}
                        </td>
                        <td className="px-4 py-2.5">
                          {isRetur ? (
                            <div>
                              <StatusBadge label="Karantina Retur" tone="danger" />
                              {r.defectReason && <div className="mt-0.5 text-[10px] text-alora-danger">{r.defectReason}</div>}
                            </div>
                          ) : r.status === 'issued_to_cutting' ? (
                            <StatusBadge label="Kain Oke (Meja Gelar)" tone="warning" />
                          ) : (
                            <StatusBadge label="Kain Oke (Tergelar)" tone="success" />
                          )}
                        </td>
                        {canWrite && (
                          <td className="px-4 py-2.5 text-right">
                            {canFlag ? (
                              <button
                                type="button"
                                onClick={() => setSelectedRejectRoll(r)}
                                className="rounded-lg border border-alora-danger-border bg-white px-2.5 py-1 text-[11px] font-semibold text-alora-danger hover:bg-alora-danger-soft"
                              >
                                Retur Cacat
                              </button>
                            ) : (
                              <span className="text-[11px] text-[#526071]">Terkunci</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <CuttingMatrixCard
        canWrite={canWrite}
        activeSpk={activeSpk}
        motifsInSpk={motifsInSpk}
        fabricMotifs={fabricMotifs}
        fabricRolls={fabricRolls}
        remnantPermakStocks={remnantPermakStocks}
        onSaveCuttingBreakdown={onSaveCuttingBreakdown}
        onFeedback={onFeedback}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <PermakStockCard
          canWrite={canWrite}
          spks={spks}
          fabricMotifs={fabricMotifs}
          remnantPermakStocks={remnantPermakStocks}
          onLogPermakManual={onLogPermakManual}
          onFeedback={onFeedback}
        />
        <WasteMajunCard
          canWrite={canWrite}
          currentUser={currentUser}
          spks={spks}
          wasteLogs={wasteLogs}
          onLogWasteMajun={onLogWasteMajun}
          onMarkWasteSold={onMarkWasteSold}
          onFeedback={onFeedback}
        />
      </div>

      <CuttingRejectModal
        canWrite={canWrite}
        scannerOpen={scannerOpen}
        selectedRoll={selectedRejectRoll}
        fabricRolls={fabricRolls}
        fabricMotifs={fabricMotifs}
        spks={spks}
        onCloseScanner={() => setScannerOpen(false)}
        onSelectRollForReject={setSelectedRejectRoll}
        onFlagDefectiveRoll={onFlagDefectiveRoll}
        onFeedback={onFeedback}
      />
    </div>
  );
};
