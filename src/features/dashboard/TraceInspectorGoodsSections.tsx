import React, { useEffect, useRef } from 'react';
import { Printer } from 'lucide-react';
import { formatQty } from '../../utils/formatters';
import type {
  AccessoryTraceDetail,
  FgBatchTraceDetail,
  ModelTraceDetail,
} from '../../domain/warehouseTraceTypes';
import {
  TraceChips,
  TraceDrillRow,
  TraceInfoLine,
  TraceSection,
  TraceStatGrid,
  type TraceDrillHandler,
} from './TraceInspectorParts';

interface FgBatchSectionProps {
  detail: FgBatchTraceDetail;
  onDrill: TraceDrillHandler;
  canPrint: boolean;
  onPrintUnit: (unitQr: string) => void;
}

export const TraceFgBatchSection: React.FC<FgBatchSectionProps> = ({ detail, onDrill, canPrint, onPrintUnit }) => {
  const unitsRef = useRef<HTMLDivElement | null>(null);
  const highlightKey = detail.highlightUnitQr ?? '';
  useEffect(() => {
    if (!highlightKey) return;
    const row = unitsRef.current?.querySelector('[data-testid="trace-fg-unit-highlighted"]');
    if (row && typeof row.scrollIntoView === 'function') row.scrollIntoView({ block: 'nearest' });
  }, [highlightKey, detail.id]);
  return (
  <>
    <TraceSection title="Rincian Stok">
      <TraceStatGrid
        items={[
          { label: 'Stok di Gudang', value: formatQty(detail.inStockPcs, 'Pcs') },
          { label: 'Jumlah Awal', value: formatQty(detail.initialPcs, 'Pcs') },
          { label: 'Sudah Terkirim', value: formatQty(detail.shippedPcs, 'Pcs') },
          { label: 'Menunggu Scan', value: formatQty(detail.pendingUnits, 'Pcs') },
        ]}
      />
      <div className="space-y-1.5 rounded-xl border border-alora-border bg-white p-3">
        <TraceInfoLine label="Grade" value={detail.gradeLabel} />
        <TraceInfoLine label="Ukuran" value={detail.sizeLabel} />
        <TraceInfoLine label="Mode Pelacakan" value={detail.trackingModeLabel} />
        <TraceInfoLine label="Lokasi Saat Ini" value={detail.currentLocation} />
        <TraceInfoLine label="Jejak Lokasi" value={detail.locationHistoryLabel} />
        <TraceInfoLine label="Supplier Kain" value={detail.supplierSummary} />
      </div>
    </TraceSection>

    <TraceSection title="Asal Barang Jadi">
      <div className="space-y-1.5">
        {detail.model ? (
          <TraceDrillRow code={detail.model.code} title={detail.model.name} meta="Model" target={detail.model.target} onDrill={onDrill} />
        ) : null}
        {detail.motif ? (
          <TraceDrillRow
            code={detail.motif.code}
            title={detail.motif.name}
            meta={[detail.colorVariant, detail.fabricTypeName].filter(Boolean).join(' • ')}
            target={detail.motif.target}
            onDrill={onDrill}
          />
        ) : null}
        {detail.spk ? (
          <TraceDrillRow
            code={detail.spk.spkCode}
            title={detail.spk.modelName ?? 'SPK produksi'}
            meta={detail.spk.createdAtWib}
            badge={{ label: detail.spk.statusLabel, tone: detail.spk.statusTone }}
          />
        ) : null}
      </div>
    </TraceSection>

    {detail.originRolls.length > 0 ? (
      <TraceSection title="Roll Kain Asal" count={detail.originRolls.length}>
        <div className="space-y-1.5" data-testid="trace-origin-rolls">
          {detail.originRolls.map((roll) => (
            <TraceDrillRow
              key={roll.rollId}
              code={roll.qrCode}
              title={`${roll.rollNumberLabel} • ${roll.motifName}`}
              meta={`${roll.yardLabel} • ${roll.supplierName}`}
              badge={{ label: roll.isArchived ? `${roll.statusLabel} (Arsip)` : roll.statusLabel, tone: roll.statusTone }}
              target={roll.target}
              onDrill={onDrill}
              dimmed={!roll.isMatchingMotif}
            />
          ))}
        </div>
      </TraceSection>
    ) : null}

    {detail.spkAccessories.length > 0 ? (
      <TraceSection title="Aksesoris SPK" count={detail.spkAccessories.length}>
        <div className="space-y-1.5" data-testid="trace-spk-accessories">
          {detail.spkAccessories.map((acc) => (
            <TraceDrillRow
              key={acc.itemId}
              code={acc.skuCode}
              title={acc.name}
              meta={`${acc.categoryLabel} • ${acc.qtyLabel}`}
              target={acc.target}
              onDrill={onDrill}
            />
          ))}
        </div>
      </TraceSection>
    ) : null}

    {detail.trackingMode === 'per_pcs' && detail.units.length > 0 ? (
      <TraceSection title="Unit Polybag" count={detail.units.length}>
        <div ref={unitsRef} className="space-y-1.5" data-testid="trace-fg-units">
          {detail.units.map((unit) => (
            <TraceDrillRow
              key={unit.id}
              code={unit.unitQr}
              title={`Ukuran ${unit.sizeLabel}`}
              meta={[
                unit.scannedInAtWib ? `Masuk ${unit.scannedInAtWib}` : undefined,
                unit.shippedAtWib ? `Keluar ${unit.shippedAtWib}` : undefined,
              ].filter(Boolean).join(' • ')}
              badge={{ label: unit.statusLabel, tone: unit.statusTone }}
              highlighted={unit.isHighlighted}
              testId={unit.isHighlighted ? 'trace-fg-unit-highlighted' : undefined}
              action={
                canPrint ? (
                  <button
                    type="button"
                    aria-label={`Cetak QR unit ${unit.unitQr}`}
                    onClick={() => onPrintUnit(unit.unitQr)}
                    className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-alora-border-strong bg-white text-alora-navy hover:bg-alora-linen"
                  >
                    <Printer className="h-4 w-4 text-alora-gold-ink" aria-hidden="true" />
                  </button>
                ) : undefined
              }
            />
          ))}
        </div>
      </TraceSection>
    ) : null}

    {detail.outboundSummaries.length > 0 ? (
      <TraceSection title="Pengiriman Keluar" count={detail.outboundSummaries.length}>
        <div className="space-y-1.5">
          {detail.outboundSummaries.map((out) => (
            <TraceDrillRow
              key={out.id}
              title={out.destination}
              meta={`${out.qtyLabel} • ${out.shippedAtWib}`}
            />
          ))}
        </div>
      </TraceSection>
    ) : null}
  </>
  );
};

export const TraceAccessorySection: React.FC<{ detail: AccessoryTraceDetail; onDrill: TraceDrillHandler }> = ({
  detail, onDrill,
}) => (
  <>
    <TraceSection title="Rincian Stok">
      <TraceStatGrid
        items={[
          { label: 'Stok Saat Ini', value: formatQty(detail.currentStock, detail.unit) },
          { label: 'Stok Minimum', value: formatQty(detail.minStock, detail.unit) },
          { label: 'Dalam Perjalanan', value: formatQty(detail.inTransitQty, detail.unit) },
          { label: 'Sub-kategori', value: detail.subCategoryLabel },
        ]}
      />
      <div className="space-y-1.5 rounded-xl border border-alora-border bg-white p-3">
        <TraceInfoLine label="Kode SKU" value={detail.skuCode} />
        <TraceInfoLine label="Rak" value={detail.rackLocation} />
        <TraceInfoLine label="Supplier" value={detail.supplierSummary} />
      </div>
    </TraceSection>
    {detail.linkedSpks.length > 0 ? (
      <TraceSection title="SPK & Model Pemakai" count={detail.linkedSpks.length}>
        <div className="space-y-1.5" data-testid="trace-accessory-spks">
          {detail.linkedSpks.map((spk) => (
            <TraceDrillRow
              key={spk.spkId}
              code={spk.spkCode}
              title={spk.modelName ?? 'Model belum terhubung'}
              meta={spk.netQtyLabel ? `Pemakaian bersih ${spk.netQtyLabel}` : undefined}
              badge={{ label: spk.statusLabel, tone: spk.statusTone }}
              target={spk.modelTarget}
              onDrill={onDrill}
            />
          ))}
        </div>
      </TraceSection>
    ) : null}
  </>
);

export const TraceModelSection: React.FC<{ detail: ModelTraceDetail; onDrill: TraceDrillHandler }> = ({
  detail, onDrill,
}) => (
  <>
    <TraceSection title="Ringkasan Model">
      <TraceStatGrid
        items={[
          { label: 'Barang Jadi Siap', value: formatQty(detail.readyFgPcs, 'Pcs') },
          { label: 'SPK Aktif', value: formatQty(detail.activeSpkCount) },
          { label: 'Penutup', value: detail.closureSummary },
          { label: 'Kategori', value: detail.category },
        ]}
      />
      <TraceInfoLine label="Supplier Kain" value={detail.supplierSummary} />
      <TraceChips items={detail.activeLocations} />
    </TraceSection>

    {detail.linkedMotifs.length > 0 ? (
      <TraceSection title="Motif Kain Terhubung" count={detail.linkedMotifs.length}>
        <div className="space-y-1.5" data-testid="trace-model-motifs">
          {detail.linkedMotifs.map((motif) => (
            <TraceDrillRow
              key={motif.motifId}
              code={motif.code}
              title={motif.name}
              meta={[motif.colorVariant, motif.fabricTypeName].filter(Boolean).join(' • ')}
              thumbSrc={motif.photoUrl ?? ''}
              target={motif.target}
              onDrill={onDrill}
            />
          ))}
        </div>
      </TraceSection>
    ) : null}

    {detail.readyBatches.length > 0 ? (
      <TraceSection title="Batch Barang Jadi Siap" count={detail.readyBatches.length}>
        <div className="space-y-1.5" data-testid="trace-model-batches">
          {detail.readyBatches.map((batch) => (
            <TraceDrillRow
              key={batch.batchId}
              code={batch.batchQr}
              title={`${batch.gradeLabel} • ${batch.sizeLabel}`}
              meta={`${batch.qtyLabel} • ${batch.rackLocation}`}
              badge={{ label: batch.statusLabel, tone: batch.statusTone }}
              target={batch.target}
              onDrill={onDrill}
            />
          ))}
        </div>
      </TraceSection>
    ) : null}

    {detail.linkedSpks.length > 0 ? (
      <TraceSection title="SPK Terkait" count={detail.linkedSpks.length}>
        <div className="space-y-1.5" data-testid="trace-model-spks">
          {detail.linkedSpks.map((spk) => (
            <TraceDrillRow
              key={spk.spkId}
              code={spk.spkCode}
              title={spk.cutPcs !== undefined ? `Potong ${spk.cutPcs} pcs` : 'Belum ada potongan'}
              meta={spk.createdAtWib}
              badge={{ label: spk.statusLabel, tone: spk.statusTone }}
            />
          ))}
        </div>
      </TraceSection>
    ) : null}
  </>
);
