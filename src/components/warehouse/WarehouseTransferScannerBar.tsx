import React, { useMemo, useState } from 'react';
import { QrCode, ScanLine } from 'lucide-react';
import { playScanTone, primeScanAudio } from '../../hooks/useHidScanner';
import type {
  FabricMotif,
  FabricRoll,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
} from '../../types';
import { formatQty, normalizeQrPayload } from '../../utils/formatters';
import { cleanDecimalQty } from '../../data/seedWarehouses';
import type { CreateWarehouseTransferPayload } from '../../store/storeTypes';
import type { WarehouseSite, WarehouseTransferAssetKind, WarehouseTransferMode } from '../../types';

export interface TransferFormDraft {
  fromWarehouseId: string; toWarehouseId: string; mode: WarehouseTransferMode;
  rollSearch: string; selectedRollIds: string[]; selectedBatchId: string; fgQtyPcs: number;
  manualUnitPick: boolean; selectedUnitQrs: string[]; selectedItemId: string; accessoryQty: number;
  targetRackLocation: string; notes: string;
}

export const TRANSFER_KIND_TITLES: Record<WarehouseTransferAssetKind, string> = {
  fabric_roll: 'Transfer Roll Kain Antar Gudang',
  fg_batch: 'Transfer Barang Jadi Antar Gudang',
  accessory: 'Transfer Aksesoris Antar Gudang',
};

export const siteSupportsTransferKind = (site: WarehouseSite, kind: WarehouseTransferAssetKind): boolean =>
  kind === 'fabric_roll' ? site.supportsRawFabric : kind === 'fg_batch' ? site.supportsFinishedGoods : site.supportsAccessories;

export const createInitialTransferDraft = (fromId: string, toId: string): TransferFormDraft => ({
  fromWarehouseId: fromId, toWarehouseId: toId, mode: 'two_step',
  rollSearch: '', selectedRollIds: [], selectedBatchId: '', fgQtyPcs: 1,
  manualUnitPick: false, selectedUnitQrs: [], selectedItemId: '', accessoryQty: 1,
  targetRackLocation: '', notes: '',
});

export function buildTransferConfirmationDraft(params: {
  draft: TransferFormDraft;
  assetKind: WarehouseTransferAssetKind;
  canUseInstant: boolean;
  allRollsAtFrom: readonly FabricRoll[];
  selectedBatch: FinishedGoodsBatch | null;
  selectedAcc: { item: { id: string; skuCode: string; name: string; unit: string }; avail: number } | null;
}): { ok: true; payload: CreateWarehouseTransferPayload; summaryAsset: string } | { ok: false; error: string } {
  const { draft, assetKind, canUseInstant, allRollsAtFrom, selectedBatch, selectedAcc } = params;
  if (!draft.fromWarehouseId || !draft.toWarehouseId || draft.fromWarehouseId === draft.toWarehouseId) {
    return { ok: false, error: 'Pilih gudang asal dan gudang tujuan yang berbeda.' };
  }
  if (draft.mode === 'instant' && !canUseInstant) {
    return { ok: false, error: 'Transfer langsung hanya tersedia jika Anda memiliki akses ke gudang tujuan; gunakan 2-Tahap (Transit).' };
  }
  const payload: CreateWarehouseTransferPayload = {
    fromWarehouseId: draft.fromWarehouseId, toWarehouseId: draft.toWarehouseId, assetKind, mode: draft.mode,
    targetRackLocation: draft.targetRackLocation.trim().toUpperCase() || undefined, notes: draft.notes.trim() || undefined,
  };
  if (assetKind === 'fabric_roll') {
    if (draft.selectedRollIds.length === 0) return { ok: false, error: 'Pilih minimal 1 roll kain untuk ditransfer.' };
    const picked = allRollsAtFrom.filter((r) => draft.selectedRollIds.includes(r.id));
    payload.rollIds = draft.selectedRollIds;
    return { ok: true, payload, summaryAsset: `${picked.length} Roll (${formatQty(picked.reduce((s, r) => s + r.yardInitial, 0), 'Yard')})` };
  }
  if (assetKind === 'fg_batch') {
    if (!selectedBatch) return { ok: false, error: 'Pilih batch barang jadi yang tersedia di gudang asal.' };
    if (draft.fgQtyPcs < 1 || draft.fgQtyPcs > selectedBatch.inStockPcs) return { ok: false, error: `Jumlah transfer harus antara 1 sampai ${selectedBatch.inStockPcs} Pcs.` };
    if (selectedBatch.trackingMode === 'per_pcs' && draft.manualUnitPick && draft.selectedUnitQrs.length !== draft.fgQtyPcs) {
      return { ok: false, error: `Pilih tepat ${draft.fgQtyPcs} QR polybag (terpilih ${draft.selectedUnitQrs.length}).` };
    }
    payload.fgBatchId = selectedBatch.id;
    payload.fgQtyPcs = draft.fgQtyPcs;
    if (selectedBatch.trackingMode === 'per_pcs' && draft.manualUnitPick) payload.fgUnitQrs = draft.selectedUnitQrs;
    return { ok: true, payload, summaryAsset: `${selectedBatch.batchQr} • ${draft.fgQtyPcs} Pcs (Grade ${selectedBatch.grade})` };
  }
  if (!selectedAcc) return { ok: false, error: 'Pilih item aksesoris yang tersedia di gudang asal.' };
  const cleanQty = cleanDecimalQty(draft.accessoryQty);
  if (!Number.isFinite(draft.accessoryQty) || cleanQty <= 0 || cleanQty > selectedAcc.avail + 1e-9) {
    return { ok: false, error: `Jumlah transfer harus lebih dari 0 dan maksimal ${formatQty(selectedAcc.avail, selectedAcc.item.unit)}.` };
  }
  payload.inventoryItemId = selectedAcc.item.id;
  payload.accessoryQty = cleanQty;
  return { ok: true, payload, summaryAsset: `${selectedAcc.item.skuCode} • ${selectedAcc.item.name} (${formatQty(cleanQty, selectedAcc.item.unit)})` };
}
import {
  MarqueeTextInput,
  ScannerModal,
  type ScannerSelectableItem,
  type StagedScanValidation,
  StatusBadge,
} from '../shared';

export interface WarehouseTransferScannerBarProps {
  assetKind: 'fabric_roll' | 'fg_batch';
  fromWarehouseName: string;
  disabled?: boolean;
  allRollsAtFrom: readonly FabricRoll[];
  allFabricRolls: readonly FabricRoll[];
  motifMap: ReadonlyMap<string, FabricMotif>;
  selectedRollIds: readonly string[];
  onChangeSelectedRollIds: (nextRollIds: string[]) => void;
  batchesAtFrom: readonly FinishedGoodsBatch[];
  selectedBatch: FinishedGoodsBatch | null;
  selectedBatchUnits: readonly FinishedGoodsUnit[];
  fgUnits: readonly FinishedGoodsUnit[];
  manualUnitPick: boolean;
  selectedUnitQrs: readonly string[];
  onSelectFgBatch: (batch: FinishedGoodsBatch) => void;
  onApplyScannedFgUnits: (batch: FinishedGoodsBatch, unitQrs: string[]) => void;
}

export const WarehouseTransferScannerBar: React.FC<WarehouseTransferScannerBarProps> = ({
  assetKind,
  fromWarehouseName,
  disabled = false,
  allRollsAtFrom,
  allFabricRolls,
  motifMap,
  selectedRollIds,
  onChangeSelectedRollIds,
  batchesAtFrom,
  selectedBatch,
  selectedBatchUnits,
  fgUnits,
  manualUnitPick,
  selectedUnitQrs,
  onSelectFgBatch,
  onApplyScannedFgUnits,
}) => {
  const [scannerOpen, setScannerOpen] = useState(false);
  const [quickQr, setQuickQr] = useState('');
  const [scanMsg, setScanMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const rollByQr = useMemo(
    () => new Map(allRollsAtFrom.map((r) => [normalizeQrPayload(r.qrCode), r])),
    [allRollsAtFrom],
  );
  const batchById = useMemo(() => new Map(batchesAtFrom.map((b) => [b.id, b])), [batchesAtFrom]);
  const batchByQr = useMemo(
    () => new Map(batchesAtFrom.map((b) => [normalizeQrPayload(b.batchQr), b])),
    [batchesAtFrom],
  );
  const inStockUnitByQr = useMemo(() => {
    const map = new Map<string, { unit: FinishedGoodsUnit; batch: FinishedGoodsBatch }>();
    for (const u of fgUnits) {
      if (u.status !== 'in_stock') continue;
      const batch = batchById.get(u.batchId);
      if (batch) map.set(normalizeQrPayload(u.unitQr), { unit: u, batch });
    }
    return map;
  }, [fgUnits, batchById]);

  const selectedRollQrs = useMemo(() => {
    const idSet = new Set(selectedRollIds);
    return allRollsAtFrom.filter((r) => idSet.has(r.id)).map((r) => normalizeQrPayload(r.qrCode));
  }, [allRollsAtFrom, selectedRollIds]);

  const selectableItems = useMemo<ScannerSelectableItem[]>(() => {
    if (assetKind === 'fabric_roll') {
      return allRollsAtFrom.map((r) => {
        const m = motifMap.get(r.motifId);
        return {
          qrCode: normalizeQrPayload(r.qrCode),
          title: m?.motifName ?? r.motifId,
          subtitle: `Rak ${r.rackLocation}`,
          metaRight: formatQty(r.yardInitial, 'Yd'),
        };
      });
    }
    if (selectedBatch?.trackingMode === 'per_pcs' && selectedBatchUnits.length > 0) {
      return selectedBatchUnits.map((u) => ({
        qrCode: normalizeQrPayload(u.unitQr),
        title: `Polybag ${selectedBatch.batchQr}`,
        subtitle: `Ukuran ${u.sizeLabel || selectedBatch.sizeLabel}`,
        metaRight: `Grade ${selectedBatch.grade}`,
      }));
    }
    return batchesAtFrom.map((b) => ({
      qrCode: normalizeQrPayload(b.batchQr),
      title: `Batch Grade ${b.grade} (${b.sizeLabel})`,
      subtitle: `Rak ${b.rackLocation}`,
      metaRight: `${b.inStockPcs} Pcs`,
    }));
  }, [assetKind, allRollsAtFrom, motifMap, selectedBatch, selectedBatchUnits, batchesAtFrom]);

  const validateModalCode = (raw: string): StagedScanValidation => {
    const code = normalizeQrPayload(raw);
    if (!code) return { valid: false, errorMessage: 'Kode QR tidak valid.', failureKind: 'invalid_qr' };
    if (assetKind === 'fabric_roll') {
      const hit = rollByQr.get(code);
      if (hit) {
        const m = motifMap.get(hit.motifId);
        return { valid: true, label: `${m?.motifName ?? hit.motifId} (${formatQty(hit.yardInitial, 'Yd')})` };
      }
      const other = allFabricRolls.find((r) => normalizeQrPayload(r.qrCode) === code);
      return {
        valid: false,
        errorMessage: other
          ? `Roll ${code} tidak tersedia di rak ${fromWarehouseName} (status: ${other.status}).`
          : `QR roll ${code} tidak ditemukan.`,
        failureKind: other ? 'wrong_item' : 'invalid_qr',
      };
    }
    const batchHit = batchByQr.get(code);
    if (batchHit) {
      return { valid: true, label: `Batch ${batchHit.batchQr} (${batchHit.inStockPcs} Pcs)` };
    }
    const unitHit = inStockUnitByQr.get(code);
    if (unitHit) {
      return { valid: true, label: `Polybag ${unitHit.batch.batchQr} (${unitHit.unit.sizeLabel || unitHit.batch.sizeLabel})` };
    }
    return {
      valid: false,
      errorMessage: `QR ${code} tidak ditemukan pada stok FG di ${fromWarehouseName}.`,
      failureKind: 'invalid_qr',
    };
  };

  const handleCommitModal = (codes: string[]) => {
    if (assetKind === 'fabric_roll') {
      const nextIds = codes
        .map((c) => rollByQr.get(normalizeQrPayload(c))?.id)
        .filter((id): id is string => Boolean(id));
      onChangeSelectedRollIds(Array.from(new Set(nextIds)));
      setScanMsg({ ok: true, text: `${nextIds.length} roll dipilih dari pemindaian QR.` });
      setScannerOpen(false);
      return;
    }
    const matchedUnits = codes
      .map((c) => inStockUnitByQr.get(normalizeQrPayload(c)))
      .filter((x): x is { unit: FinishedGoodsUnit; batch: FinishedGoodsBatch } => Boolean(x));
    if (matchedUnits.length > 0) {
      const targetBatch =
        (selectedBatch && matchedUnits.some((m) => m.batch.id === selectedBatch.id)
          ? selectedBatch
          : matchedUnits[0].batch);
      const unitQrs = Array.from(
        new Set(
          matchedUnits
            .filter((m) => m.batch.id === targetBatch.id)
            .map((m) => normalizeQrPayload(m.unit.unitQr)),
        ),
      );
      onApplyScannedFgUnits(targetBatch, unitQrs);
      setScanMsg({ ok: true, text: `${unitQrs.length} polybag dari ${targetBatch.batchQr} dipilih.` });
      setScannerOpen(false);
      return;
    }
    const lastBatch = [...codes].reverse().map((c) => batchByQr.get(normalizeQrPayload(c))).find(Boolean);
    if (lastBatch) {
      onSelectFgBatch(lastBatch);
      setScanMsg({ ok: true, text: `Batch ${lastBatch.batchQr} dipilih.` });
    }
    setScannerOpen(false);
  };

  const handleQuickScanSubmit = () => {
    const code = normalizeQrPayload(quickQr);
    if (!code) return;
    primeScanAudio();
    setQuickQr('');
    if (assetKind === 'fabric_roll') {
      const roll = rollByQr.get(code);
      if (!roll) {
        playScanTone('invalid_qr');
        setScanMsg({ ok: false, text: `QR ${code} tidak tersedia di rak ${fromWarehouseName}.` });
        return;
      }
      const exists = selectedRollIds.includes(roll.id);
      const nextIds = exists ? selectedRollIds.filter((id) => id !== roll.id) : [...selectedRollIds, roll.id];
      onChangeSelectedRollIds(nextIds);
      playScanTone('scan_out_gelar');
      setScanMsg({ ok: true, text: exists ? `Roll ${code} dilepas.` : `Roll ${code} ditambahkan.` });
      return;
    }
    const batchHit = batchByQr.get(code);
    if (batchHit) {
      onSelectFgBatch(batchHit);
      playScanTone('scan_in');
      setScanMsg({ ok: true, text: `Batch ${batchHit.batchQr} dipilih.` });
      return;
    }
    const unitHit = inStockUnitByQr.get(code);
    if (unitHit) {
      const sameBatch = selectedBatch?.id === unitHit.batch.id;
      const base = sameBatch && manualUnitPick ? selectedUnitQrs : [];
      const exists = base.includes(code);
      const nextQrs = exists ? base.filter((q) => q !== code) : [...base, code];
      onApplyScannedFgUnits(unitHit.batch, nextQrs);
      playScanTone('scan_out_outbound');
      setScanMsg({ ok: true, text: exists ? `Polybag ${code} dilepas.` : `Polybag ${code} dipilih.` });
      return;
    }
    playScanTone('invalid_qr');
    setScanMsg({ ok: false, text: `QR ${code} tidak ditemukan di ${fromWarehouseName}.` });
  };

  const initialModalCodes =
    assetKind === 'fabric_roll'
      ? selectedRollQrs
      : selectedBatch?.trackingMode === 'per_pcs' && manualUnitPick
        ? [...selectedUnitQrs]
        : [];

  return (
    <div className="space-y-2 rounded-xl border border-alora-border bg-white p-2.5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex flex-1 items-center gap-1.5">
          <ScanLine className="h-4 w-4 shrink-0 text-alora-navy" aria-hidden="true" />
          <MarqueeTextInput
            id="wh-trf-quick-qr"
            name="quickQrScan"
            type="text"
            autoComplete="off"
            disabled={disabled}
            value={quickQr}
            onChange={(e) => setQuickQr(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleQuickScanSubmit();
              }
            }}
            aria-label={assetKind === 'fabric_roll' ? 'Scan cepat QR roll kain' : 'Scan cepat QR batch atau polybag'}
            placeholder={assetKind === 'fabric_roll' ? 'Scan QR roll (ALR-R-...) lalu Enter' : 'Scan QR batch / polybag lalu Enter'}
            wrapperClassName="flex-1"
            className="alora-code-mono min-h-10 w-full rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-xs uppercase text-[#14171A] placeholder:font-sans placeholder:normal-case focus:border-alora-navy focus:outline-none"
          />
          <button
            type="button"
            disabled={disabled || !quickQr.trim()}
            onClick={handleQuickScanSubmit}
            className="min-h-10 shrink-0 rounded-lg border border-alora-navy bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-linen disabled:opacity-45"
          >
            Pilih QR
          </button>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => { primeScanAudio(); setScannerOpen(true); }}
          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-alora-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:opacity-45"
        >
          <QrCode className="h-3.5 w-3.5 text-alora-gold-light" aria-hidden="true" />
          <span>Scan QR (Kamera / Scanner)</span>
        </button>
      </div>

      {scanMsg ? (
        <div className="flex items-center justify-between gap-2 text-xs">
          <StatusBadge label={scanMsg.text} tone={scanMsg.ok ? 'success' : 'danger'} size="sm" />
        </div>
      ) : null}

      <ScannerModal
        open={scannerOpen}
        title={assetKind === 'fabric_roll' ? 'Scan QR Roll Kain Transfer' : 'Scan QR Batch / Polybag FG'}
        subtitle={`Gudang asal: ${fromWarehouseName}`}
        mode="staged_batch"
        successTone={assetKind === 'fabric_roll' ? 'scan_out_gelar' : 'scan_out_outbound'}
        selectedLabel={assetKind === 'fabric_roll' ? 'Roll Terpilih' : 'QR Terpilih'}
        initialStagedCodes={initialModalCodes}
        selectableItems={selectableItems}
        selectableEmptyText="Tidak ada aset tersedia di gudang asal."
        validateCode={validateModalCode}
        onCommitBatch={handleCommitModal}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
};
