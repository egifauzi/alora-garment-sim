import React, { useMemo, useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import type {
  ClosureType,
  FabricMotif,
  MasterModel,
  ProductionSpk,
  SpkMotifItem,
  UserProfile,
} from '../../types';
import { canViewFinancials, formatRp } from '../../utils/formatters';
import {
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  MotifSwatchStrip,
  StatusBadge,
  SwatchPreviewModal,
  buildModelMotifSwatchStack,
  buildModelPreviewSwatches,
  useFilterScopedLimit,
} from '../../components/shared';

const CATALOG_PAGE_STEP = 25;

export const CLOSURE_LABEL: Record<ClosureType, string> = {
  button: 'Kancing',
  zipper: 'Resleting',
  none: 'Tanpa Bukaan',
};

export interface ModelCatalogPanelProps {
  canWrite: boolean;
  currentUser?: UserProfile | null;
  models: MasterModel[];
  spks?: readonly ProductionSpk[];
  spkMotifs?: readonly SpkMotifItem[];
  fabricMotifs?: readonly FabricMotif[];
  onAddNew: () => void;
  onEditModel: (model: MasterModel) => void;
  initialSearch?: string;
}

export const ModelCatalogPanel: React.FC<ModelCatalogPanelProps> = ({
  canWrite,
  currentUser = null,
  models,
  spks = [],
  spkMotifs = [],
  fabricMotifs = [],
  onAddNew,
  onEditModel,
  initialSearch = '',
}) => {
  const showTariffs = canViewFinancials(currentUser);
  const [search, setSearch] = useState(initialSearch);
  const [previewModel, setPreviewModel] = useState<MasterModel | null>(null);
  const [visibleLimit, handleLoadMore] = useFilterScopedLimit(search, CATALOG_PAGE_STEP);
  const hasSpkContext = spks.length > 0 || spkMotifs.length > 0;

  const motifMetaByModelId = useMemo(() => {
    const map = new Map<
      string,
      {
        stack: ReturnType<typeof buildModelMotifSwatchStack>;
        swatches: ReturnType<typeof buildModelPreviewSwatches>;
      }
    >();
    for (const m of models) {
      map.set(m.id, {
        stack: buildModelMotifSwatchStack({ modelId: m.id, spks, spkMotifs, fabricMotifs }),
        swatches: buildModelPreviewSwatches({ modelId: m.id, spks, spkMotifs, fabricMotifs }),
      });
    }
    return map;
  }, [models, spks, spkMotifs, fabricMotifs]);

  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) =>
        m.modelCode.toLowerCase().includes(q) ||
        m.modelName.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        CLOSURE_LABEL[m.closureType].toLowerCase().includes(q)
    );
  }, [models, search]);

  const visibleModels = useMemo(
    () => filteredModels.slice(0, visibleLimit),
    [filteredModels, visibleLimit]
  );

  return (
    <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-alora-border bg-alora-linen px-5 py-4">
        <div>
          <h2 className="alora-type-subheading">
            Katalog Model Pakaian ({models.length})
          </h2>
          <p className="alora-type-caption mt-0.5">
            {showTariffs
              ? 'Spesifikasi fisik model, titik kancing & tarif upah per model'
              : 'Spesifikasi fisik model, foto sampel & titik kancing'}
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={onAddNew}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
          >
            <Plus className="h-4 w-4" /> Tambah Model
          </button>
        )}
      </div>

      {models.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada Master Model terdaftar."
            description="Tambahkan master model pakaian beserta spesifikasi bukaan dan titik kancing."
          />
        </div>
      ) : (
        <>
          <ListSearchBar
            value={search}
            onChange={setSearch}
            placeholder="Cari kode model (MDL-*), nama model, atau kategori..."
            ariaLabel="Cari katalog model pakaian"
            shownCount={filteredModels.length}
            totalCount={models.length}
            unitLabel="model"
          />

          {filteredModels.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="Tidak ada model pakaian sesuai pencarian."
                description="Ubah atau bersihkan kata kunci pencarian model."
              />
            </div>
          ) : (
            <>
              <div className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto">
                <div className="alora-odd-last-full grid grid-cols-1 gap-3 p-3.5 md:grid-cols-2 lg:hidden">
                  {visibleModels.map((m) => (
                    <div
                      key={m.id}
                      className={`min-w-0 space-y-2.5 rounded-xl border border-alora-border p-3.5 ${
                        showTariffs ? 'bg-white' : 'bg-alora-linen'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <EntityThumbnail
                            src={m.samplePhotoUrl}
                            alt={m.modelName}
                            fallbackCode={m.modelCode}
                            size="lg"
                          />
                          <div className="min-w-0">
                            <div className="font-mono text-xs font-bold text-alora-navy">{m.modelCode}</div>
                            <div className="break-words leading-snug text-xs font-semibold text-[#14171A]">{m.modelName}</div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <StatusBadge
                                label={CLOSURE_LABEL[m.closureType]}
                                tone={m.closureType === 'button' ? 'navy' : 'neutral'}
                              />
                              {m.closureType === 'button' && m.titikKancing > 0 && (
                                <StatusBadge label={`${m.titikKancing} Titik`} tone="gold" />
                              )}
                              {(hasSpkContext || (motifMetaByModelId.get(m.id)?.stack.length ?? 0) > 0) && (
                                <MotifSwatchStrip
                                  items={motifMetaByModelId.get(m.id)?.stack ?? []}
                                  label={`${motifMetaByModelId.get(m.id)?.stack.length ?? 0} Motif Terhubung`}
                                  onPreview={() => setPreviewModel(m)}
                                  className="text-[0.6875rem] font-medium text-[#334155]"
                                />
                              )}
                            </div>
                          </div>
                        </div>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => onEditModel(m)}
                            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs font-semibold text-[#14171A] sm:min-h-10"
                          >
                            <Pencil className="h-3.5 w-3.5" /> Edit
                          </button>
                        )}
                      </div>

                      {showTariffs && (
                        <div className="grid grid-cols-3 gap-2 rounded-lg border border-alora-border bg-alora-linen px-3 py-2 text-xs tabular-nums">
                          <div>
                            <div className="text-alora-muted">Jahit / CMT</div>
                            <div className="mt-0.5 font-semibold text-[#14171A]">
                              {formatRp(m.sewingRateRp, currentUser)}
                            </div>
                            <div className="text-[#334155]">{formatRp(m.cmtRateRp, currentUser)}</div>
                            {(m.cuttingRateRp ?? 0) > 0 && <div className="text-alora-muted">Cutting {formatRp(m.cuttingRateRp ?? 0, currentUser)}</div>}
                          </div>
                          <div>
                            <div className="text-alora-muted">Kancing / Titik</div>
                            <div className="mt-0.5 font-semibold text-[#14171A]">
                              {m.closureType === 'button' && m.titikKancing > 0
                                ? `${formatRp(m.lubangRatePerTitikRp, currentUser)} / ${formatRp(m.pasangRatePerTitikRp, currentUser)}`
                                : '—'}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-alora-muted">Harga Jual</div>
                            <div className="mt-0.5 font-semibold text-alora-gold-ink">
                              {formatRp(m.sellingPriceEstimateRp, currentUser)}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="hidden lg:block lg:overflow-x-auto">
                  <table className="w-full border-collapse text-left alora-type-table">
                    <thead className="sticky top-0 z-10 bg-alora-navy">
                      <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                        <th className="px-3 xl:px-4 py-3">Kode</th>
                        <th className="px-3 xl:px-4 py-3">Nama Model</th>
                        <th className="px-3 xl:px-4 py-3">Kategori</th>
                        <th className="px-3 xl:px-4 py-3">Bukaan</th>
                        <th className="px-3 xl:px-4 py-3 text-right">Titik Kancing</th>
                        {showTariffs && (
                          <>
                            <th className="px-3 xl:px-4 py-3 text-right">Jahit / CMT</th>
                            <th className="px-3 xl:px-4 py-3 text-right">Kancing / Titik</th>
                            <th className="px-3 xl:px-4 py-3 text-right">Harga Jual</th>
                          </>
                        )}
                        {canWrite && <th className="px-3 xl:px-4 py-3 text-right">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-alora-border bg-white">
                      {visibleModels.map((m) => (
                        <tr key={m.id} className="hover:bg-alora-linen">
                          <td className="whitespace-nowrap px-3 xl:px-4 py-3 font-mono text-xs font-bold tabular-nums text-alora-navy">
                            {m.modelCode}
                          </td>
                          <td className="px-3 xl:px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <EntityThumbnail
                                src={m.samplePhotoUrl}
                                alt={m.modelName}
                                fallbackCode={m.modelCode}
                                size="md"
                              />
                              <div className="min-w-0">
                                <span className="block font-semibold text-[#14171A]">{m.modelName}</span>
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
                          <td className="px-3 xl:px-4 py-3 text-[#334155]">{m.category}</td>
                          <td className="px-3 xl:px-4 py-3">
                            <StatusBadge
                              label={CLOSURE_LABEL[m.closureType]}
                              tone={m.closureType === 'button' ? 'navy' : 'neutral'}
                            />
                          </td>
                          <td className="px-3 xl:px-4 py-3 text-right font-bold tabular-nums text-[#14171A]">
                            {m.closureType === 'button' && m.titikKancing > 0 ? (
                              `${m.titikKancing} Titik`
                            ) : (
                              <span className="text-[#526071]">—</span>
                            )}
                          </td>
                          {showTariffs && (
                            <>
                              <td className="px-3 xl:px-4 py-3 text-right tabular-nums">
                                <div className="font-semibold text-[#14171A]">
                                  {formatRp(m.sewingRateRp, currentUser)}
                                </div>
                                <div className="text-xs text-[#334155]">
                                  CMT {formatRp(m.cmtRateRp, currentUser)}
                                </div>
                                {(m.cuttingRateRp ?? 0) > 0 && (
                                  <div className="text-xs text-alora-muted">Estimasi Cutting / pcs {formatRp(m.cuttingRateRp ?? 0, currentUser)}</div>
                                )}
                              </td>
                              <td className="px-3 xl:px-4 py-3 text-right tabular-nums">
                                {m.closureType === 'button' && m.titikKancing > 0 ? (
                                  <>
                                    <div className="font-medium text-[#14171A]">
                                      {formatRp(m.lubangRatePerTitikRp, currentUser)} /{' '}
                                      {formatRp(m.pasangRatePerTitikRp, currentUser)}
                                    </div>
                                    <div className="text-xs text-[#334155]">Lubang / Pasang</div>
                                  </>
                                ) : (
                                  <span className="text-[#526071]">—</span>
                                )}
                              </td>
                              <td className="px-3 xl:px-4 py-3 text-right font-semibold tabular-nums text-alora-gold-ink">
                                {formatRp(m.sellingPriceEstimateRp, currentUser)}
                              </td>
                            </>
                          )}
                          {canWrite && (
                            <td className="px-3 xl:px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => onEditModel(m)}
                                className="inline-flex items-center gap-1 rounded-lg border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-[#14171A] hover:bg-alora-linen"
                              >
                                <Pencil className="h-3 w-3" /> Edit
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <ListLoadMoreBar
                shownCount={visibleModels.length}
                totalCount={filteredModels.length}
                step={CATALOG_PAGE_STEP}
                unitLabel="model"
                onLoadMore={handleLoadMore}
              />
            </>
          )}
        </>
      )}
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
    </div>
  );
};
