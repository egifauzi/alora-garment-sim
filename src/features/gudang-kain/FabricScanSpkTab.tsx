import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowUpRight, QrCode } from 'lucide-react';
import { AloraSelect, EntityThumbnail, ScannerModal, StatusBadge } from '../../components/shared';
import type { ScannerSelectableItem, StagedScanValidation } from '../../components/shared';
import { useAloraStore } from '../../store/useAloraStore';
import { formatDateWib, formatQty } from '../../utils/formatters';
import { describeFabricRollState, padRollNum } from './fabricUiHelpers';

interface FabricScanSpkTabProps {
  canWrite: boolean;
  onNotify: (ok: boolean, text: string) => void;
  autoOpenScanInSeq?: number;
}

export const FabricScanSpkTab: React.FC<FabricScanSpkTabProps> = ({
  canWrite, onNotify, autoOpenScanInSeq,
}) => {
  const {
    fabricMotifs, fabricRolls, suratJalanReturs, models, spks, spkMotifs,
    scanInFabricRolls, scanOutRollsToSpk,
  } = useAloraStore();

  const activeSpks = useMemo(
    () => spks.filter((s) => s.status !== 'completed' && s.status !== 'cancelled'),
    [spks]
  );

  const [rackTarget, setRackTarget] = useState('RAK-A1');
  const [scanInOpen, setScanInOpen] = useState(false);
  const [selectedSpkId, setSelectedSpkId] = useState(activeSpks[0]?.id ?? '');
  const [scanOutOpen, setScanOutOpen] = useState(false);

  useEffect(() => {
    if (autoOpenScanInSeq && autoOpenScanInSeq > 0 && canWrite) setScanInOpen(true);
  }, [autoOpenScanInSeq, canWrite]);

  useEffect(() => {
    if (activeSpks.length === 0) {
      if (selectedSpkId !== '') setSelectedSpkId('');
    } else if (!activeSpks.some((s) => s.id === selectedSpkId)) {
      setSelectedSpkId(activeSpks[0].id);
    }
  }, [activeSpks, selectedSpkId]);

  const motifMap = useMemo(() => new Map(fabricMotifs.map((m) => [m.id, m])), [fabricMotifs]);
  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const rollByQr = useMemo(() => new Map(fabricRolls.map((r) => [r.qrCode, r])), [fabricRolls]);
  const pendingScanInRolls = useMemo(() => fabricRolls.filter((r) => r.status === 'pending_scan_in'), [fabricRolls]);
  const selectedSpk = useMemo(() => activeSpks.find((s) => s.id === selectedSpkId) ?? null, [activeSpks, selectedSpkId]);
  const selectedModel = useMemo(() => (selectedSpk ? modelMap.get(selectedSpk.modelId) : undefined), [selectedSpk, modelMap]);
  const selectedSpkMotifRows = useMemo(() => (selectedSpk ? spkMotifs.filter((sm) => sm.spkId === selectedSpk.id) : []), [spkMotifs, selectedSpk]);
  const allowedSpkMotifIds = useMemo(() => new Set(selectedSpkMotifRows.map((sm) => sm.motifId)), [selectedSpkMotifRows]);

  const scanInSelectableItems = useMemo<ScannerSelectableItem[]>(
    () => pendingScanInRolls.map((roll) => {
      const motif = motifMap.get(roll.motifId);
      return {
        qrCode: roll.qrCode,
        title: `${motif?.motifCode ?? roll.motifId} — ${motif?.motifName ?? roll.motifId} (${padRollNum(roll.rollNumber)})`,
        subtitle: `${motif?.colorVariant ?? 'Standar'} • Posisi: ${roll.rackLocation}`,
        metaRight: formatQty(roll.yardInitial, 'Yd'),
      };
    }),
    [pendingScanInRolls, motifMap]
  );

  const scanOutSelectableItems = useMemo<ScannerSelectableItem[]>(
    () => fabricRolls
      .filter((r) => r.status === 'in_stock' && allowedSpkMotifIds.has(r.motifId))
      .map((roll) => {
        const motif = motifMap.get(roll.motifId);
        return {
          qrCode: roll.qrCode,
          title: `${motif?.motifCode ?? roll.motifId} — ${motif?.motifName ?? roll.motifId} (${padRollNum(roll.rollNumber)})`,
          subtitle: `Rak ${roll.rackLocation} • ${motif?.colorVariant ?? 'Standar'}`,
          metaRight: formatQty(roll.yardInitial, 'Yd'),
        };
      }),
    [fabricRolls, allowedSpkMotifIds, motifMap]
  );

  const validateScanIn = (qrCode: string): StagedScanValidation => {
    const roll = rollByQr.get(qrCode);
    if (!roll) return { valid: false, errorMessage: `Kode QR ${qrCode} tidak terdaftar.` };
    if (roll.status !== 'pending_scan_in') {
      return { valid: false, errorMessage: describeFabricRollState(roll, spks, suratJalanReturs) };
    }
    const motif = motifMap.get(roll.motifId);
    return { valid: true, label: `${motif?.motifCode ?? roll.motifId} ${padRollNum(roll.rollNumber)} (${roll.yardInitial} Yd)` };
  };

  const validateScanOut = (qrCode: string): StagedScanValidation => {
    if (!selectedSpk) return { valid: false, errorMessage: 'Pilih SPK tujuan terlebih dahulu.' };
    const roll = rollByQr.get(qrCode);
    if (!roll) return { valid: false, errorMessage: `Kode QR ${qrCode} tidak ditemukan.` };
    if (roll.status !== 'in_stock') {
      return { valid: false, errorMessage: describeFabricRollState(roll, spks, suratJalanReturs) };
    }
    if (!allowedSpkMotifIds.has(roll.motifId)) {
      const motif = motifMap.get(roll.motifId);
      return { valid: false, errorMessage: `Motif ${motif?.motifName ?? roll.motifId} tidak termasuk dalam ${selectedSpk.spkCode}.` };
    }
    const motif = motifMap.get(roll.motifId);
    return { valid: true, label: `${motif?.motifName ?? roll.motifId} ${padRollNum(roll.rollNumber)} • ${roll.yardInitial} Yd` };
  };

  const handleCommitScanIn = (qrCodes: string[]) => {
    const res = scanInFabricRolls(qrCodes, rackTarget);
    onNotify(res.ok, res.message);
    if (res.ok) setScanInOpen(false);
  };

  const handleCommitScanOut = (qrCodes: string[]) => {
    if (!selectedSpk) return;
    const res = scanOutRollsToSpk(selectedSpk.id, qrCodes);
    onNotify(res.ok, res.message);
    if (res.ok) setScanOutOpen(false);
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {/* Panel 1: Scan Masuk ke Rak */}
      <div className="flex flex-col overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex items-center justify-between border-b border-alora-border bg-alora-linen px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ArrowDownToLine className="h-4 w-4 text-alora-navy" />
            <h3 className="alora-type-subheading">Scan Masuk Roll ke Rak</h3>
          </div>
          <StatusBadge
            label={`${pendingScanInRolls.length} Menunggu`}
            tone={pendingScanInRolls.length > 0 ? 'warning' : 'neutral'}
            mono
          />
        </div>

        <div className="flex-1 space-y-4 p-5">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                Lokasi Rak Tujuan
              </label>
              <input
                type="text"
                disabled={!canWrite}
                value={rackTarget}
                onChange={(e) => setRackTarget(e.target.value.toUpperCase())}
                placeholder="Contoh: RAK-A1"
                className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs uppercase text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60"
              />
            </div>
            {canWrite ? (
              <button
                type="button"
                onClick={() => setScanInOpen(true)}
                className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light"
              >
                <QrCode className="h-4 w-4 text-alora-gold" />
                <span>Scan Masuk ke Rak</span>
              </button>
            ) : null}
          </div>

          {pendingScanInRolls.length === 0 ? (
            <div className="rounded-xl border border-alora-border bg-alora-linen py-7 text-center text-xs text-[#334155]">
              Seluruh roll kain sudah tersimpan di rak gudang.
            </div>
          ) : (
            <div className="divide-y divide-alora-border rounded-xl border border-alora-border">
              {pendingScanInRolls.map((roll) => {
                const motif = motifMap.get(roll.motifId);
                return (
                  <div
                    key={roll.id}
                    className="flex items-center justify-between gap-3 p-3.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <EntityThumbnail
                        src={motif?.photoUrl}
                        alt={motif?.motifName ?? roll.motifId}
                        fallbackCode={motif?.motifCode}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-[#14171A]">
                          {roll.qrCode}{' '}
                          <span className="text-alora-navy">
                            ({padRollNum(roll.rollNumber)})
                          </span>
                        </div>
                        <div className="mt-0.5 font-medium text-[#14171A]">
                          {motif?.motifName ?? roll.motifId} • {motif?.colorVariant}
                        </div>
                        <div className="text-[11px] text-[#334155]">
                          Terima {formatDateWib(roll.receivedAt, true)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono text-sm font-extrabold tabular-nums text-alora-navy">
                      {formatQty(roll.yardInitial, 'Yd')}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Panel 2: Scan Keluar ke Cutting (SPK) */}
      <div className="flex flex-col overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex items-center justify-between border-b border-alora-border bg-alora-linen px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ArrowUpRight className="h-4 w-4 text-alora-navy" />
            <h3 className="alora-type-subheading">Scan Keluar ke Meja Cutting (SPK)</h3>
          </div>
          <StatusBadge label={`${activeSpks.length} SPK Aktif`} tone="navy" mono />
        </div>

        <div className="flex-1 space-y-4 p-5">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                Pilih SPK Produksi
              </label>
              <AloraSelect
                aria-label="Pilih SPK Produksi"
                value={selectedSpkId}
                onChange={(e) => setSelectedSpkId(e.target.value)}
                className="min-w-0 w-full font-semibold"
              >
                {activeSpks.length === 0 ? (
                  <option value="">— Belum ada data tersedia —</option>
                ) : (
                  activeSpks.map((spk) => {
                    const mdl = modelMap.get(spk.modelId);
                    return (
                      <option key={spk.id} value={spk.id}>
                        {spk.spkCode} — {mdl?.modelName ?? spk.modelId}
                      </option>
                    );
                  })
                )}
              </AloraSelect>
            </div>
            {canWrite && selectedSpk ? (
              <button
                type="button"
                onClick={() => setScanOutOpen(true)}
                className="inline-flex min-h-11 sm:min-h-10 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light"
              >
                <QrCode className="h-4 w-4 text-alora-gold" />
                <span>Scan ke {selectedSpk.spkCode}</span>
              </button>
            ) : null}
          </div>

          {selectedSpk ? (
            <div className="divide-y divide-alora-border rounded-xl border border-alora-border">
              {selectedModel ? (
                <div className="flex items-center gap-2.5 bg-alora-linen px-3.5 py-2.5 text-xs">
                  <EntityThumbnail
                    src={selectedModel.samplePhotoUrl}
                    alt={selectedModel.modelName}
                    fallbackCode={selectedModel.modelCode}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[#14171A]">
                      {selectedModel.modelName}
                    </div>
                    <div className="font-mono text-[11px] text-[#334155]">
                      {selectedSpk.spkCode} • {selectedModel.modelCode}
                    </div>
                  </div>
                </div>
              ) : null}
              {selectedSpkMotifRows.map((sm) => {
                const motif = motifMap.get(sm.motifId);
                const issuedCount = fabricRolls.filter(
                  (r) =>
                    r.spkId === selectedSpk.id &&
                    r.motifId === sm.motifId &&
                    (r.status === 'issued_to_cutting' ||
                      r.status === 'consumed_in_spk' ||
                      r.yardUsedInSpk > 0)
                ).length;
                const readyRolls = fabricRolls.filter(
                  (r) => r.motifId === sm.motifId && r.status === 'in_stock'
                );

                return (
                  <div key={sm.id} className="space-y-2 p-3.5 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <EntityThumbnail
                          src={motif?.photoUrl}
                          alt={motif?.motifName ?? sm.motifId}
                          fallbackCode={motif?.motifCode}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#14171A]">
                            {motif?.motifName ?? sm.motifId} ({motif?.colorVariant})
                          </div>
                          <div className="font-mono text-[11px] text-[#334155]">
                            {motif?.motifCode}
                          </div>
                        </div>
                      </div>
                      <div className="font-mono text-xs font-bold tabular-nums text-alora-navy">
                        Keluar {issuedCount} / Target {sm.targetRolls} Roll
                      </div>
                    </div>

                    {readyRolls.length === 0 ? (
                      <StatusBadge label="Stok Roll di Rak Kosong" tone="danger" />
                    ) : (
                      <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                        {readyRolls.map((r) => (
                          <span
                            key={r.id}
                            className="rounded-lg border border-alora-border bg-alora-linen px-2 py-1 font-mono text-[11px] font-medium text-[#14171A]"
                          >
                            {r.qrCode} • {r.rackLocation} ({r.yardInitial} Yd)
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>

      <ScannerModal
        open={scanInOpen}
        title="Scan Masuk Roll Kain ke Rak"
        subtitle={`Lokasi rak tujuan: ${rackTarget || 'Sesuai data awal'}`}
        mode="staged_batch"
        selectableItems={scanInSelectableItems}
        selectableEmptyText="Tidak ada roll kain yang menunggu Scan-In ke rak."
        validateCode={validateScanIn}
        onCommitBatch={handleCommitScanIn}
        onClose={() => setScanInOpen(false)}
      />

      <ScannerModal
        open={scanOutOpen}
        title={`Scan Roll Kain ke ${selectedSpk?.spkCode ?? 'SPK'}`}
        subtitle="Scan label QR roll yang tersedia di rak sesuai motif SPK"
        mode="staged_batch"
        selectableItems={scanOutSelectableItems}
        selectableEmptyText="Tidak ada roll tersedia di rak untuk motif SPK ini."
        validateCode={validateScanOut}
        onCommitBatch={handleCommitScanOut}
        onClose={() => setScanOutOpen(false)}
      />
    </div>
  );
};
