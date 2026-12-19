import React, { useMemo, useState } from 'react';
import { Edit3 } from 'lucide-react';
import {
  EntityThumbnail,
  ListLoadMoreBar,
  MotifSwatchStrip,
  SwatchPreviewModal,
  buildModelMotifSwatchStack,
  buildModelPreviewSwatches,
} from '../../components/shared';
import type { FabricMotif, MasterModel, ProductionSpk, SpkMotifItem, UserProfile } from '../../types';
import { formatRp } from '../../utils/formatters';

interface ModelTariffListViewProps {
  visibleModels: readonly MasterModel[];
  totalFilteredCount: number;
  pageStep: number;
  currentUser: UserProfile;
  spks?: readonly ProductionSpk[];
  spkMotifs?: readonly SpkMotifItem[];
  fabricMotifs?: readonly FabricMotif[];
  onEditModel: (model: MasterModel) => void;
  onLoadMore: () => void;
}

export const ModelTariffListView: React.FC<ModelTariffListViewProps> = ({
  visibleModels,
  totalFilteredCount,
  pageStep,
  currentUser,
  spks = [],
  spkMotifs = [],
  fabricMotifs = [],
  onEditModel,
  onLoadMore,
}) => {
  const [previewModel, setPreviewModel] = useState<MasterModel | null>(null);
  const hasSpkContext = spks.length > 0 || spkMotifs.length > 0;
  const motifMetaByModelId = useMemo(() => {
    const map = new Map<
      string,
      {
        stack: ReturnType<typeof buildModelMotifSwatchStack>;
        swatches: ReturnType<typeof buildModelPreviewSwatches>;
      }
    >();
    for (const m of visibleModels) {
      map.set(m.id, {
        stack: buildModelMotifSwatchStack({ modelId: m.id, spks, spkMotifs, fabricMotifs }),
        swatches: buildModelPreviewSwatches({ modelId: m.id, spks, spkMotifs, fabricMotifs }),
      });
    }
    return map;
  }, [visibleModels, spks, spkMotifs, fabricMotifs]);

  return (
  <>
    <div className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto">
      <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
        {visibleModels.map((m) => (
          <div key={m.id} className="min-w-0 space-y-2.5 p-4 md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <EntityThumbnail
                  src={m.samplePhotoUrl}
                  alt={m.modelName}
                  fallbackCode={m.modelCode}
                  size="sm"
                />
                <div>
                  <div className="text-sm font-bold text-[#14171A]">{m.modelName}</div>
                  <div className="text-xs tabular-nums text-[#334155]">
                    <span className="font-mono">{m.modelCode}</span> • {m.category} (
                    {m.closureType === 'button'
                      ? `${m.titikKancing} titik`
                      : m.closureType === 'zipper'
                        ? 'Resleting'
                        : 'Polos'}
                    )
                  </div>
                  {(hasSpkContext || (motifMetaByModelId.get(m.id)?.stack.length ?? 0) > 0) && (
                    <MotifSwatchStrip
                      items={motifMetaByModelId.get(m.id)?.stack ?? []}
                      label={`${motifMetaByModelId.get(m.id)?.stack.length ?? 0} Motif Terhubung`}
                      onPreview={() => setPreviewModel(m)}
                      className="mt-1 text-[0.6875rem] font-medium text-[#334155]"
                    />
                  )}
                </div>
              </div>
              <button
                type="button"
                aria-controls="alora-model-tariff-editor"
                onClick={() => onEditModel(m)}
                className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-3 py-1 text-xs font-semibold text-alora-navy"
              >
                <Edit3 className="h-3 w-3" /> Ubah
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-alora-border bg-alora-linen p-2.5 text-xs tabular-nums">
              <div>
                <span className="text-xs text-[#334155]">Jahit: </span>
                {formatRp(m.sewingRateRp, currentUser)}
              </div>
              <div>
                <span className="text-xs text-[#334155]">CMT: </span>
                {formatRp(m.cmtRateRp, currentUser)}
              </div>
              {(m.cuttingRateRp ?? 0) > 0 && (
                <div className="col-span-2">
                  <span className="text-xs text-[#334155]">Estimasi Cutting / pcs: </span>
                  {formatRp(m.cuttingRateRp ?? 0, currentUser)}
                </div>
              )}
              <div>
                <span className="text-xs text-[#334155]">Kancing/ttk: </span>
                {formatRp(m.lubangRatePerTitikRp + m.pasangRatePerTitikRp, currentUser)}
              </div>
              <div className="font-bold text-alora-gold-ink">
                <span className="text-xs text-[#334155]">Jual: </span>
                {formatRp(m.sellingPriceEstimateRp, currentUser)}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="hidden lg:block">
        <table className="alora-type-table w-full border-collapse text-left tabular-nums">
          <thead className="sticky top-0 z-10 bg-alora-navy">
            <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
              <th className="px-4 py-2.5">Kode &amp; Nama Model</th>
              <th className="px-4 py-2.5">Bukaan</th>
              <th className="px-4 py-2.5 text-right">Jahit / Pcs</th>
              <th className="px-4 py-2.5 text-right">CMT / Pcs</th>
              <th className="px-4 py-2.5 text-right">Lubang / Titik</th>
              <th className="px-4 py-2.5 text-right">Pasang / Titik</th>
              <th className="px-4 py-2.5 text-right">Harga Jual</th>
              <th className="px-4 py-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-alora-border">
            {visibleModels.map((m) => (
              <tr key={m.id} className="transition-colors duration-150 hover:bg-alora-linen">
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <EntityThumbnail
                      src={m.samplePhotoUrl}
                      alt={m.modelName}
                      fallbackCode={m.modelCode}
                      size="sm"
                    />
                    <div>
                      <div className="font-semibold text-[#14171A]">{m.modelName}</div>
                      <div className="text-xs text-[#334155]">
                        <span className="font-mono">{m.modelCode}</span> — {m.category}
                      </div>
                      {(hasSpkContext || (motifMetaByModelId.get(m.id)?.stack.length ?? 0) > 0) && (
                        <MotifSwatchStrip
                          items={motifMetaByModelId.get(m.id)?.stack ?? []}
                          label={`${motifMetaByModelId.get(m.id)?.stack.length ?? 0} Motif Terhubung`}
                          onPreview={() => setPreviewModel(m)}
                          className="mt-0.5 text-xs text-[#334155]"
                        />
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-2.5 tabular-nums text-[#334155]">
                  {m.closureType === 'button'
                    ? `Kancing (${m.titikKancing} ttk)`
                    : m.closureType === 'zipper'
                      ? 'Resleting'
                      : 'Polos'}
                </td>
                <td className="px-4 py-2.5 text-right font-medium tabular-nums text-[#14171A]">
                  {formatRp(m.sewingRateRp, currentUser)}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums text-[#334155]">
                  {formatRp(m.cmtRateRp, currentUser)}
                  {(m.cuttingRateRp ?? 0) > 0 && (
                    <div className="text-xs text-alora-muted">Cutting {formatRp(m.cuttingRateRp ?? 0, currentUser)} / pcs</div>
                  )}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums text-[#334155]">
                  {formatRp(m.lubangRatePerTitikRp, currentUser)}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums text-[#334155]">
                  {formatRp(m.pasangRatePerTitikRp, currentUser)}
                </td>
                <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-alora-gold-ink">
                  {formatRp(m.sellingPriceEstimateRp, currentUser)}
                </td>
                <td className="px-4 py-2.5 text-right">
                  <button
                    type="button"
                    aria-controls="alora-model-tariff-editor"
                    onClick={() => onEditModel(m)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-3 py-1 text-xs font-semibold text-alora-navy hover:bg-alora-linen"
                  >
                    <Edit3 className="h-3 w-3" /> Ubah Tarif
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>

    <ListLoadMoreBar
      shownCount={visibleModels.length}
      totalCount={totalFilteredCount}
      step={pageStep}
      unitLabel="model"
      onLoadMore={onLoadMore}
    />
    <SwatchPreviewModal
      open={Boolean(previewModel)}
      entityKind="model"
      title={previewModel?.modelName ?? ''}
      subtitle={previewModel ? `${previewModel.modelCode} • ${previewModel.category}` : undefined}
      primaryImageSrc={previewModel?.samplePhotoUrl}
      primaryCode={previewModel?.modelCode}
      swatches={previewModel ? (motifMetaByModelId.get(previewModel.id)?.swatches ?? []) : []}
      onClose={() => setPreviewModel(null)}
    />
  </>
  );
};
