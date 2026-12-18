import React from 'react';
import { formatQty } from '../../utils/formatters';
import type { MotifTraceDetail, RollTraceDetail } from '../../domain/warehouseTraceTypes';
import {
  TraceChips,
  TraceDrillRow,
  TraceInfoLine,
  TraceSection,
  TraceStatGrid,
  type TraceDrillHandler,
} from './TraceInspectorParts';

interface MotifSectionProps {
  detail: MotifTraceDetail;
  onDrill: TraceDrillHandler;
}

export const TraceMotifSection: React.FC<MotifSectionProps> = ({ detail, onDrill }) => {
  const rolls = [...detail.rolls].sort((a, b) => Number(a.isArchived) - Number(b.isArchived));
  const activeCount = rolls.filter((r) => !r.isArchived).length;
  return (
    <>
      <TraceSection title="Rincian Stok">
        <TraceStatGrid
          items={[
            { label: 'Siap di Rak', value: detail.readyQtyLabel },
            { label: 'Batas Minimum', value: detail.minStockLabel },
            { label: 'Jenis Bahan', value: `${detail.fabricTypeName} • ${detail.colorVariant}` },
            { label: 'Supplier', value: detail.supplierSummary },
          ]}
        />
        {detail.offRackQtyParts.length > 0 ? (
          <div className="space-y-1" data-testid="trace-off-rack">
            <p className="text-[0.6875rem] font-semibold text-[#334155]">Di luar rak saat ini</p>
            <TraceChips items={detail.offRackQtyParts} />
          </div>
        ) : null}
        {detail.permakLabel ? <TraceInfoLine label="Cadangan Permak" value={detail.permakLabel} /> : null}
      </TraceSection>

      <TraceSection title="Daftar Roll" count={rolls.length}>
        {rolls.length === 0 ? (
          <p className="text-xs text-[#334155]">Belum ada roll tercatat untuk motif ini.</p>
        ) : (
          <div className="space-y-1.5" data-testid="trace-motif-rolls">
            {rolls.map((roll) => (
              <TraceDrillRow
                key={roll.rollId}
                code={roll.qrCode}
                title={`${roll.rollNumberLabel} • ${roll.yardLabel}`}
                meta={[roll.locationLabel, roll.supplierName, roll.ageLabel, roll.priceLabel].filter(Boolean).join(' • ')}
                badge={{ label: roll.isArchived ? `${roll.statusLabel} (Arsip)` : roll.statusLabel, tone: roll.statusTone }}
                target={roll.target}
                onDrill={onDrill}
                dimmed={roll.isArchived}
              />
            ))}
            <p className="text-[0.6875rem] text-[#334155] tabular-nums">
              {activeCount} roll aktif, {rolls.length - activeCount} roll arsip.
            </p>
          </div>
        )}
      </TraceSection>

      {detail.linkedSpks.length > 0 ? (
        <TraceSection title="SPK & Model Terkait" count={detail.linkedSpks.length}>
          <div className="space-y-1.5">
            {detail.linkedSpks.map((spk) => (
              <TraceDrillRow
                key={spk.spkId}
                code={spk.spkCode}
                title={spk.modelName ?? 'Model belum terhubung'}
                meta={[spk.cutPcs !== undefined ? `Potong ${spk.cutPcs} pcs` : undefined, spk.createdAtWib].filter(Boolean).join(' • ')}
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
};

interface RollSectionProps {
  detail: RollTraceDetail;
  onDrill: TraceDrillHandler;
}

export const TraceRollSection: React.FC<RollSectionProps> = ({ detail, onDrill }) => (
  <>
    <TraceSection title="Rincian Yard">
      <TraceStatGrid
        items={[
          { label: 'Yard Awal', value: formatQty(detail.yardInitial, 'Yd') },
          { label: 'Terpakai SPK', value: formatQty(detail.yardUsedInSpk, 'Yd') },
          { label: 'Dikembalikan', value: formatQty(detail.yardReturned, 'Yd') },
          { label: 'Sisa', value: formatQty(detail.yardRemaining, 'Yd') },
        ]}
      />
      <div className="space-y-1.5 rounded-xl border border-alora-border bg-white p-3">
        <TraceInfoLine label="Lokasi Saat Ini" value={detail.currentLocation} />
        <TraceInfoLine label="Jejak Lokasi" value={detail.locationHistoryLabel} />
        <TraceInfoLine label="Supplier" value={detail.supplierName} />
        <TraceInfoLine label="Jenis Bahan" value={detail.fabricTypeName} />
        <TraceInfoLine label="Alasan Cacat" value={detail.defectReason} />
        <TraceInfoLine label="Surat Jalan Retur" value={detail.sjReturNumber} />
      </div>
    </TraceSection>

    <TraceSection title="Keterkaitan">
      <div className="space-y-1.5">
        <TraceDrillRow
          title={`${detail.motifName}${detail.colorVariant ? ` • ${detail.colorVariant}` : ''}`}
          code="Motif Induk"
          meta={detail.fabricTypeName}
          target={detail.motifTarget}
          onDrill={onDrill}
        />
        {detail.spk ? (
          <TraceDrillRow
            code={detail.spk.spkCode}
            title={detail.spk.modelName ?? 'SPK aktif'}
            meta={detail.spk.createdAtWib}
            badge={{ label: detail.spk.statusLabel, tone: detail.spk.statusTone }}
            target={detail.spk.modelTarget}
            onDrill={onDrill}
          />
        ) : null}
        {detail.model ? (
          <TraceDrillRow code={detail.model.code} title={detail.model.name} target={detail.model.target} onDrill={onDrill} />
        ) : null}
      </div>
    </TraceSection>

    {detail.previousSpks.length > 0 ? (
      <TraceSection title="Riwayat SPK Sebelumnya" count={detail.previousSpks.length}>
        <div className="space-y-1.5">
          {detail.previousSpks.map((spk) => (
            <TraceDrillRow
              key={spk.spkId}
              code={spk.spkCode}
              title={spk.modelName ?? 'SPK sebelumnya'}
              meta={spk.createdAtWib}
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
