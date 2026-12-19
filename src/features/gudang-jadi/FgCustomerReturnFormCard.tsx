import React, { useMemo } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  AloraSelect,
  EmptyState,
  EntityThumbnail,
  buildSpkMotifSwatchStack,
  NumericInput,
  OverflowMarqueeText,
  StatusBadge,
  type AloraSelectOption,
} from '../../components/shared';
import type {
  FabricMotif,
  FinishedGoodsBatch,
  MasterModel,
  OutboundLog,
  ProductionSpk,
  SpkMotifItem,
} from '../../types';
import { formatDateWib } from '../../utils/formatters';

interface FgCustomerReturnFormCardProps {
  shippedBatches: FinishedGoodsBatch[];
  selectedBatchId: string;
  selectedBatch: FinishedGoodsBatch | null;
  selectedOutboundId: string;
  matchingOutbounds: OutboundLog[];
  qtyPcs: number;
  reason: string;
  spkMap: Map<string, ProductionSpk>;
  spkMotifMap: Map<string, SpkMotifItem>;
  modelMap: Map<string, MasterModel>;
  motifMap: Map<string, FabricMotif>;
  onSelectBatch: (batchId: string) => void;
  onSelectOutbound: (outboundId: string) => void;
  onChangeQtyPcs: (qty: number) => void;
  onChangeReason: (reason: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

const INPUT_CLS =
  'min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none';

export const FgCustomerReturnFormCard: React.FC<FgCustomerReturnFormCardProps> = ({
  shippedBatches,
  selectedBatchId,
  selectedBatch,
  selectedOutboundId,
  matchingOutbounds,
  qtyPcs,
  reason,
  spkMap,
  spkMotifMap,
  modelMap,
  motifMap,
  onSelectBatch,
  onSelectOutbound,
  onChangeQtyPcs,
  onChangeReason,
  onSubmit,
}) => {
  const selSpk = selectedBatch ? spkMap.get(selectedBatch.spkId) : undefined;
  const selModel = selSpk ? modelMap.get(selSpk.modelId) : undefined;
  const selSm = selectedBatch ? spkMotifMap.get(selectedBatch.spkMotifId) : undefined;
  const selMotif = selSm ? motifMap.get(selSm.motifId) : undefined;

  const shippedBatchOptions = useMemo<AloraSelectOption[]>(
    () =>
      shippedBatches.map((b) => {
        const spk = spkMap.get(b.spkId);
        const mdl = spk ? modelMap.get(spk.modelId) : undefined;
        const sm = spkMotifMap.get(b.spkMotifId);
        const mtf = sm ? motifMap.get(sm.motifId) : undefined;
        return {
          value: b.id,
          label: `${b.batchQr} — ${mdl?.modelName ?? b.spkId}${mtf?.motifName ? ` (${mtf.motifName})` : ''}`,
          sublabel: `${spk?.spkCode ?? b.spkId}${mtf?.colorVariant ? ` • ${mtf.colorVariant}` : ''} • Terkirim: ${b.shippedPcs} Pcs`,
          thumbnailSrc: (mtf?.photoUrl || undefined) ?? mdl?.samplePhotoUrl,
          thumbnailAlt: mtf?.motifName ?? mdl?.modelName,
          thumbnailColorHint: mtf?.colorVariant,
          thumbnailInitials: mdl?.modelCode,
          showThumbnail: true,
        };
      }),
    [shippedBatches, spkMap, modelMap, spkMotifMap, motifMap]
  );

  const outboundOptions = useMemo<AloraSelectOption[]>(
    () => [
      { value: '', label: '-- Tanpa Referensi Spesifik --' },
      ...matchingOutbounds.map((o) => ({
        value: o.id,
        label: `${o.destination} (${o.qtyPcs} Pcs • ${formatDateWib(o.shippedAt)})`,
        thumbnailSrc: (selMotif?.photoUrl || undefined) ?? selModel?.samplePhotoUrl,
        thumbnailAlt: selMotif?.motifName ?? selModel?.modelName,
        thumbnailColorHint: selMotif?.colorVariant,
        thumbnailInitials: selModel?.modelCode,
        showThumbnail: true,
      })),
    ],
    [matchingOutbounds, selMotif, selModel]
  );

  return (
    <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2">
          <RotateCcw className="h-4 w-4 text-alora-navy" />
          <h3 className="alora-type-subheading">
            Catat Paket Retur Pelanggan / COD
          </h3>
        </div>
        <p className="alora-type-caption mt-0.5">
          Barang retur diperiksa ulang di modul Produksi QC sebelum siap jual kembali
        </p>
      </div>

      {shippedBatches.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada batch terkirim yang dapat dicatat retur."
            description="Catat pengiriman barang jadi terlebih dahulu sebelum menerima retur pelanggan."
          />
        </div>
      ) : (
        <div className="space-y-3.5 p-4 sm:p-5">
          <form
            onSubmit={onSubmit}
            className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div>
              <label
                htmlFor="fg-return-batch"
                className="mb-1.5 block text-xs font-semibold text-[#14171A]"
              >
                Batch Asal Pengiriman
              </label>
              <AloraSelect
                id="fg-return-batch"
                value={selectedBatchId}
                onChange={(e) => onSelectBatch(e.target.value)}
                options={shippedBatchOptions}
                searchable
                searchPlaceholder="Cari batch asal pengiriman..."
                showSelectedThumbnail
                aria-label="Batch Asal Pengiriman"
                className="w-full min-w-0 font-medium"
              />
            </div>

            <div>
              <label
                htmlFor="fg-return-outbound"
                className="mb-1.5 block text-xs font-semibold text-[#14171A]"
              >
                Referensi Kirim (Opsional)
              </label>
              <AloraSelect
                id="fg-return-outbound"
                value={selectedOutboundId}
                onChange={(e) => onSelectOutbound(e.target.value)}
                options={outboundOptions}
                searchable
                searchPlaceholder="Cari referensi kirim..."
                showSelectedThumbnail
                aria-label="Referensi Kirim"
                className="w-full min-w-0"
              />
            </div>

            <div>
              <label
                htmlFor="fg-return-qty"
                className="mb-1.5 block text-xs font-semibold text-[#14171A]"
              >
                Jumlah Retur (Maks {selectedBatch?.shippedPcs ?? 0} Pcs)
              </label>
              <NumericInput
                id="fg-return-qty"
                name="returnQtyPcs"
                showStepper
                min={1}
                max={selectedBatch?.shippedPcs ?? 1}
                ariaLabel="Jumlah Retur Pelanggan Pcs"
                value={qtyPcs}
                onChange={onChangeQtyPcs}
                inputClassName="rounded-xl bg-white px-2 text-xs font-bold text-[#14171A]"
              />
            </div>

            <div>
              <label
                htmlFor="fg-return-reason"
                className="mb-1.5 block text-xs font-semibold text-[#14171A]"
              >
                Alasan Retur Pelanggan
              </label>
              <div className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-1.5 sm:flex sm:flex-row">
                <input
                  id="fg-return-reason"
                  name="returnReason"
                  type="text"
                  autoComplete="off"
                  value={reason}
                  onChange={(e) => onChangeReason(e.target.value)}
                  className={`${INPUT_CLS} min-w-0 sm:flex-1`}
                />
                <button
                  type="submit"
                  className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-navy px-3 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light sm:px-4 sm:text-xs"
                >
                  Simpan
                </button>
              </div>
            </div>
          </form>

          {selectedBatch ? (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-alora-border bg-alora-linen px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <EntityThumbnail
                  src={selModel?.samplePhotoUrl}
                  fallbackSrc={selMotif?.photoUrl}
                  alt={selModel?.modelName ?? selectedBatch.spkId}
                  secondaryItems={buildSpkMotifSwatchStack({
                    spkId: selectedBatch.spkId,
                    spkMotifs: Array.from(spkMotifMap.values()),
                    fabricMotifs: Array.from(motifMap.values()),
                    activeSpkMotifId: selectedBatch.spkMotifId,
                  })}
                  fallbackCode={selModel?.modelCode ?? selectedBatch.batchQr}
                  size="sm"
                />
                <div className="min-w-0">
                  <OverflowMarqueeText text={selModel?.modelName ?? selectedBatch.spkId} className="text-xs font-bold text-[#14171A]" />
                  <OverflowMarqueeText
                    text={`${selectedBatch.batchQr} • ${selSpk?.spkCode ?? '-'} • ${selMotif ? `${selMotif.motifName} (${selMotif.colorVariant})` : selectedBatch.spkMotifId}`}
                    className="text-xs text-[#334155]"
                  >
                    <span className="font-mono">{selectedBatch.batchQr}</span> •{' '}
                    <span className="font-mono">{selSpk?.spkCode ?? '-'}</span> •{' '}
                    {selMotif
                      ? `${selMotif.motifName} (${selMotif.colorVariant})`
                      : selectedBatch.spkMotifId}
                  </OverflowMarqueeText>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs tabular-nums">
                <StatusBadge
                  label={`Grade ${selectedBatch.grade}`}
                  tone={selectedBatch.grade === 'A' ? 'navy' : 'warning'}
                />
                <span className="font-bold text-alora-navy">
                  Terkirim {selectedBatch.shippedPcs} Pcs
                </span>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};
