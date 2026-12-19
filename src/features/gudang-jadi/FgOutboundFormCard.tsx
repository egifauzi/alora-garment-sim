import React, { useMemo } from 'react';
import { CheckSquare, MapPin, QrCode, Truck } from 'lucide-react';
import {
  AloraSelect,
  EmptyState,
  EntityThumbnail,
  buildSpkMotifSwatchStack,
  MarqueeTextInput,
  NumericInput,
  OverflowMarqueeText,
  StatusBadge,
  type AloraSelectOption,
} from '../../components/shared';
import { SEED_WAREHOUSES } from '../../data/seedWarehouses';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import {
  isMultiWarehouseEnabled,
  type FabricMotif,
  type FinishedGoodsBatch,
  type FinishedGoodsUnit,
  type MasterModel,
  type ProductionSpk,
  type SpkMotifItem,
  type WarehouseSite,
} from '../../types';
import { formatCuttingSizeReference, formatGarmentSizeDisplay } from '../../utils/sizeBreakdownFormatters';
import { OUTBOUND_CHANNELS } from './fgUiHelpers';
import { formatFgWarehouseLabel, resolveFgWarehouseCode } from './gudangJadiScopeHelpers';
import {
  FG_OUTBOUND_UNIT_PAGE_STEP,
  FgOutboundUnitPicker,
  toggleSelectedUnitQr,
} from './FgOutboundUnitPicker';

export { FG_OUTBOUND_UNIT_PAGE_STEP, toggleSelectedUnitQr };

export interface FgOutboundFormCardProps {
  readyBatches: FinishedGoodsBatch[];
  warehouses?: readonly WarehouseSite[];
  selectedBatchId: string;
  selectedBatch: FinishedGoodsBatch | null;
  selectedModel?: MasterModel;
  selectedMotif?: FabricMotif;
  spkMap: Map<string, ProductionSpk>;
  spkMotifMap: Map<string, SpkMotifItem>;
  modelMap: Map<string, MasterModel>;
  motifMap: Map<string, FabricMotif>;
  channel: string;
  channelNote: string;
  batchQty: number;
  inStockUnitsForSelected: FinishedGoodsUnit[];
  selectedUnitQrs?: string[];
  onChangeSelectedUnitQrs?: (next: string[]) => void;
  onSubmitSelectedUnits?: (unitQrs: string[]) => void;
  onSelectBatch: (batchId: string) => void;
  onChangeChannel: (channel: string) => void;
  onChangeChannelNote: (note: string) => void;
  onChangeBatchQty: (qty: number) => void;
  onSubmitBatch: (e: React.FormEvent) => void;
  onOpenScanner: () => void;
  onFullRemainingClearance: () => void;
}

const INPUT_CLS =
  'min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none';

export const FgOutboundFormCard: React.FC<FgOutboundFormCardProps> = ({
  readyBatches,
  warehouses: warehousesProp,
  selectedBatchId,
  selectedBatch,
  selectedModel,
  selectedMotif,
  spkMap,
  spkMotifMap,
  modelMap,
  motifMap,
  channel,
  channelNote,
  batchQty,
  inStockUnitsForSelected,
  selectedUnitQrs,
  onChangeSelectedUnitQrs,
  onSubmitSelectedUnits,
  onSelectBatch,
  onChangeChannel,
  onChangeChannelNote,
  onChangeBatchQty,
  onSubmitBatch,
  onOpenScanner,
  onFullRemainingClearance,
}) => {
  const store = useOptionalAloraStore();
  const showWh = store ? isMultiWarehouseEnabled(store.companySettings) : true;
  const warehouses = warehousesProp ?? store?.warehouses ?? SEED_WAREHOUSES;
  const readyBatchOptions = useMemo<AloraSelectOption[]>(
    () =>
      readyBatches.map((b) => {
        const spk = spkMap.get(b.spkId);
        const mdl = spk ? modelMap.get(spk.modelId) : undefined;
        const sm = spkMotifMap.get(b.spkMotifId);
        const mtf = sm ? motifMap.get(sm.motifId) : undefined;
        const sizeRef = formatCuttingSizeReference(sm?.sizeCutBreakdown);
        const whCode = resolveFgWarehouseCode(b.warehouseId, warehouses);
        return {
          value: b.id,
          label: `${b.batchQr} — ${mdl?.modelName ?? b.spkId}${showWh ? ` [${whCode}]` : ''}`,
          sublabel: `${spk?.spkCode ?? b.spkId} • ${showWh ? `${formatFgWarehouseLabel(b.warehouseId, warehouses)} • ` : ''}${b.grade === 'B' ? 'Grade B (Obral)' : 'Grade A'} • Ukuran ${formatGarmentSizeDisplay(b.sizeLabel)} • ${mtf?.motifName ?? b.spkMotifId}${mtf?.colorVariant ? ` (${mtf.colorVariant})` : ''}${sizeRef ? ` • Acuan Potong: ${sizeRef}` : ''}`,
          badge: `${b.inStockPcs} Pcs`,
          thumbnailSrc: (mtf?.photoUrl || undefined) ?? mdl?.samplePhotoUrl,
          thumbnailAlt: mtf?.motifName ?? mdl?.modelName,
          thumbnailColorHint: mtf?.colorVariant,
          thumbnailInitials: mdl?.modelCode,
          showThumbnail: true,
        };
      }),
    [readyBatches, warehouses, spkMap, modelMap, spkMotifMap, motifMap, showWh]
  );

  const selectedSizeRef = useMemo(
    () =>
      selectedBatch
        ? formatCuttingSizeReference(spkMotifMap.get(selectedBatch.spkMotifId)?.sizeCutBreakdown)
        : null,
    [selectedBatch, spkMotifMap]
  );

  return (
    <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2">
          <Truck className="h-4 w-4 text-alora-navy" />
          <h3 className="alora-type-subheading">
            Form Pengiriman Barang Jadi
          </h3>
        </div>
        {selectedBatch ? (
          <StatusBadge
            label={
              selectedBatch.trackingMode === 'per_pcs'
                ? 'Pelacakan Per-Pcs (Wajib Scan Polybag)'
                : 'Pelacakan Per-Batch (Input Jumlah)'
            }
            tone={selectedBatch.trackingMode === 'per_pcs' ? 'gold' : 'navy'}
          />
        ) : null}
      </div>

      {readyBatches.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada stok barang jadi siap jual di rak."
            description="Lakukan Scan Masuk FG terlebih dahulu agar batch tersedia untuk pengiriman."
          />
        </div>
      ) : (
        <div className="space-y-4 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3 md:items-end">
            <div>
              <label
                htmlFor="fg-outbound-batch"
                className="mb-1.5 block text-xs font-semibold text-[#14171A]"
              >
                Pilih Batch Siap Jual
              </label>
              <AloraSelect
                id="fg-outbound-batch"
                value={selectedBatchId}
                onChange={(e) => onSelectBatch(e.target.value)}
                options={readyBatchOptions}
                searchable
                searchPlaceholder="Cari batch, SPK, model, atau motif..."
                showSelectedThumbnail
                className="w-full min-w-0 font-medium"
              />
            </div>

            <div>
              <label
                htmlFor="fg-outbound-channel"
                className="mb-1.5 block text-xs font-semibold text-[#14171A]"
              >
                Saluran Penjualan
              </label>
              <AloraSelect
                id="fg-outbound-channel"
                value={channel}
                onChange={(e) => onChangeChannel(e.target.value)}
                className="w-full min-w-0 font-medium"
              >
                {OUTBOUND_CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </AloraSelect>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="fg-outbound-note"
                  className="block text-xs font-semibold text-[#14171A]"
                >
                  Keterangan Resi / Penerima
                </label>
                {channelNote.trim().length > 0 ? (
                  <button
                    type="button"
                    onClick={() => onChangeChannelNote('')}
                    className="-my-2 inline-flex min-h-11 items-center rounded-lg px-2 py-0.5 text-xs font-semibold text-alora-muted transition-colors hover:bg-alora-linen hover:text-alora-navy"
                  >
                    Bersihkan
                  </button>
                ) : null}
              </div>
              <MarqueeTextInput
                id="fg-outbound-note"
                name="outboundChannelNote"
                type="text"
                autoComplete="off"
                value={channelNote}
                onChange={(e) => onChangeChannelNote(e.target.value)}
                placeholder="Contoh: Pasar Baru / Resi..."
                className={INPUT_CLS}
              />
            </div>
          </div>

          {selectedBatch ? (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-alora-border bg-alora-linen px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <EntityThumbnail
                  src={selectedModel?.samplePhotoUrl}
                  fallbackSrc={selectedMotif?.photoUrl}
                  alt={selectedModel?.modelName ?? selectedBatch.spkId}
                  secondaryItems={buildSpkMotifSwatchStack({
                    spkId: selectedBatch.spkId,
                    spkMotifs: Array.from(spkMotifMap.values()),
                    fabricMotifs: Array.from(motifMap.values()),
                    activeSpkMotifId: selectedBatch.spkMotifId,
                  })}
                  fallbackCode={selectedModel?.modelCode}
                  size="md"
                />
                <div className="min-w-0">
                  <OverflowMarqueeText text={selectedModel?.modelName ?? selectedBatch.spkId} className="text-xs font-bold text-[#14171A]" />
                  <OverflowMarqueeText
                    text={`${selectedMotif ? `${selectedMotif.motifName} (${selectedMotif.colorVariant})` : selectedBatch.spkMotifId} • Ukuran ${formatGarmentSizeDisplay(selectedBatch.sizeLabel)} • Rak ${selectedBatch.rackLocation}`}
                    className="text-xs text-[#334155]"
                  >
                    {selectedMotif
                      ? `${selectedMotif.motifName} (${selectedMotif.colorVariant})`
                      : selectedBatch.spkMotifId}{' '}
                    • Ukuran {formatGarmentSizeDisplay(selectedBatch.sizeLabel)} • Rak <span className="font-mono">{selectedBatch.rackLocation}</span>
                  </OverflowMarqueeText>
                  {showWh || selectedSizeRef ? (
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                      {showWh ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-alora-border bg-white px-2 py-0.5 font-semibold text-alora-navy">
                          <MapPin className="h-3 w-3 shrink-0 text-alora-gold-ink" aria-hidden="true" />
                          <span>{formatFgWarehouseLabel(selectedBatch.warehouseId, warehouses)}</span>
                        </span>
                      ) : null}
                      {selectedSizeRef ? (
                        <span className="tabular-nums text-[#526071]">
                          Acuan Potong: <span className="font-semibold text-[#14171A]">{selectedSizeRef}</span>
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs tabular-nums">
                <StatusBadge
                  label={selectedBatch.grade === 'B' ? 'Grade B • Obral' : 'Grade A'}
                  tone={selectedBatch.grade === 'A' ? 'navy' : 'warning'}
                />
                <span className="font-bold text-alora-navy">
                  {selectedBatch.inStockPcs} Pcs
                </span>
              </div>
            </div>
          ) : null}

          {selectedBatch?.trackingMode === 'batch' ? (
            <form
              onSubmit={onSubmitBatch}
              className="flex flex-col gap-3 rounded-xl border border-alora-border bg-alora-linen p-4 sm:flex-row sm:items-end sm:justify-between"
            >
              <div className="flex w-full flex-wrap items-end gap-3 sm:w-auto">
                <div className="w-full sm:w-44">
                  <label
                    htmlFor="fg-outbound-qty"
                    className="mb-1.5 block text-xs font-semibold text-[#14171A]"
                  >
                    Jumlah Kirim (Maks {selectedBatch.inStockPcs} Pcs)
                  </label>
                  <NumericInput
                    id="fg-outbound-qty"
                    name="outboundBatchQty"
                    showStepper
                    min={1}
                    max={selectedBatch.inStockPcs}
                    ariaLabel="Jumlah Kirim Batch Pcs"
                    value={batchQty}
                    onChange={onChangeBatchQty}
                    className="w-full"
                    inputClassName="rounded-xl px-2 text-xs font-bold text-[#14171A]"
                  />
                </div>
                <span className="pb-2 text-xs tabular-nums text-[#334155]">
                  Sisa di rak:{' '}
                  <strong className="text-[#14171A]">
                    {Math.max(0, selectedBatch.inStockPcs - batchQty)} Pcs
                  </strong>
                </span>
              </div>
              <button
                type="submit"
                className="min-h-11 rounded-xl bg-alora-navy px-5 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light"
              >
                Proses Pengiriman Batch
              </button>
            </form>
          ) : null}

          {selectedBatch?.trackingMode === 'per_pcs' ? (
            <div className="space-y-3 rounded-xl border border-alora-border bg-alora-linen p-3 sm:p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-xs text-[#334155]">
                  Tersedia{' '}
                  <strong className="font-semibold tabular-nums text-[#14171A]">
                    {inStockUnitsForSelected.length} polybag satuan
                  </strong>{' '}
                  di batch ini. Scan fisik polybag atau kirim seluruh sisa batch.
                </div>
                <div className="grid w-full grid-cols-[auto_minmax(0,1fr)] gap-1.5 sm:flex sm:w-auto sm:flex-row">
                  <button
                    type="button"
                    onClick={onOpenScanner}
                    className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light sm:px-4 sm:text-xs"
                  >
                    <QrCode className="h-4 w-4 shrink-0 text-alora-gold" />
                    <span>Scan QR Polybag</span>
                  </button>
                  <button
                    type="button"
                    onClick={onFullRemainingClearance}
                    className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-center text-[0.6875rem] font-semibold leading-tight text-[#14171A] hover:border-alora-navy sm:whitespace-nowrap sm:px-4 sm:text-xs"
                  >
                    <CheckSquare className="h-4 w-4 shrink-0 text-alora-success" />
                    <span>
                      Kirim 100% Sisa ({inStockUnitsForSelected.length} Pcs)
                    </span>
                  </button>
                </div>
              </div>

              <FgOutboundUnitPicker
                batchId={selectedBatch.id}
                units={inStockUnitsForSelected}
                selectedUnitQrs={selectedUnitQrs}
                onChangeSelectedUnitQrs={onChangeSelectedUnitQrs}
                onSubmitSelectedUnits={onSubmitSelectedUnits}
                thumbnailSrc={(selectedMotif?.photoUrl || undefined) ?? selectedModel?.samplePhotoUrl}
                thumbnailAlt={selectedMotif?.motifName ?? selectedModel?.modelName}
                thumbnailColorHint={selectedMotif?.colorVariant}
                thumbnailInitials={selectedModel?.modelCode}
              />
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};
