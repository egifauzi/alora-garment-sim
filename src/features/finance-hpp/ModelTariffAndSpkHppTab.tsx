import React, { useEffect, useMemo, useState } from 'react';
import { Edit3, Plus, SlidersHorizontal } from 'lucide-react';
import {
  ConfirmDialog,
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  useFilterScopedLimit,
} from '../../components/shared';
import type { UpsertModelPayload } from '../../store/storeTypes';
import type {
  ActionResult,
  FabricMotif,
  FactoryValuationReport,
  MasterModel,
  ProductionSpk,
  UserProfile,
} from '../../types';
import { formatRp } from '../../utils/formatters';
import { ModelTariffEditorPanel } from './ModelTariffEditorPanel';
import { SpkHppAccordion } from './SpkHppAccordion';

const MODEL_TARIFF_PAGE_STEP = 25;

interface ModelTariffAndSpkHppTabProps {
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  spks: ProductionSpk[];
  report: FactoryValuationReport;
  currentUser: UserProfile;
  onUpsertModel: (payload: UpsertModelPayload) => ActionResult<MasterModel>;
  onFeedback: (res: ActionResult<unknown>) => void;
  initialSearch?: string;
}

const EMPTY_DRAFT: UpsertModelPayload = {
  modelCode: '',
  modelName: '',
  category: 'Oneset Rayon',
  closureType: 'button',
  titikKancing: 5,
  sewingRateRp: 6500,
  cmtRateRp: 8000,
  lubangRatePerTitikRp: 60,
  pasangRatePerTitikRp: 60,
  sellingPriceEstimateRp: 95000,
};

function closureSearchText(m: MasterModel): string {
  if (m.closureType === 'button') return `kancing ${m.titikKancing} titik`;
  if (m.closureType === 'zipper') return 'resleting zipper';
  return 'polos tanpa bukaan';
}

export const ModelTariffAndSpkHppTab: React.FC<ModelTariffAndSpkHppTabProps> = ({
  models,
  fabricMotifs,
  spks,
  report,
  currentUser,
  onUpsertModel,
  onFeedback,
  initialSearch = '',
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addingNew, setAddingNew] = useState(false);
  const [draft, setDraft] = useState<UpsertModelPayload>(EMPTY_DRAFT);
  const [confirmSave, setConfirmSave] = useState(false);
  const [search, setSearch] = useState(initialSearch);
  const [visibleLimit, handleLoadMore] = useFilterScopedLimit(search, MODEL_TARIFF_PAGE_STEP);

  useEffect(() => {
    if (editingId && !models.some((m) => m.id === editingId)) {
      setEditingId(null);
      setConfirmSave(false);
    }
  }, [models, editingId]);

  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) =>
        m.modelCode.toLowerCase().includes(q) ||
        m.modelName.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        closureSearchText(m).includes(q)
    );
  }, [models, search]);

  const visibleModels = useMemo(
    () => filteredModels.slice(0, visibleLimit),
    [filteredModels, visibleLimit]
  );

  const startEditModel = (m: MasterModel) => {
    setAddingNew(false);
    setEditingId(m.id);
    setDraft({
      id: m.id,
      modelCode: m.modelCode,
      modelName: m.modelName,
      category: m.category,
      samplePhotoUrl: m.samplePhotoUrl,
      closureType: m.closureType,
      titikKancing: m.closureType === 'button' ? Math.max(1, m.titikKancing) : 0,
      sewingRateRp: m.sewingRateRp,
      cmtRateRp: m.cmtRateRp,
      lubangRatePerTitikRp: m.lubangRatePerTitikRp,
      pasangRatePerTitikRp: m.pasangRatePerTitikRp,
      sellingPriceEstimateRp: m.sellingPriceEstimateRp,
      effectiveFromDate: undefined,
    });
  };

  const startAddModel = () => {
    setEditingId(null);
    setAddingNew(true);
    setDraft({ ...EMPTY_DRAFT, modelCode: `MDL-00${models.length + 1}` });
  };

  const cancelEditor = () => {
    setEditingId(null);
    setAddingNew(false);
  };

  const commitUpsertModel = () => {
    const res = onUpsertModel({
      ...draft,
      titikKancing: draft.closureType === 'button' ? Math.max(1, Math.floor(draft.titikKancing)) : 0,
      effectiveFromDate: draft.effectiveFromDate?.trim() || undefined,
    });
    onFeedback(res);
    setConfirmSave(false);
    if (res.ok) cancelEditor();
  };

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
          <div>
            <h2 className="alora-type-subheading">
              Daftar Tarif Jasa Jahit, Kancing &amp; Harga Jual Model
            </h2>
            <p className="alora-type-caption mt-0.5">
              Pembaruan tarif langsung berlaku bagi catatan upah yang belum lunas.
            </p>
          </div>
          {!addingNew && (
            <button
              type="button"
              onClick={startAddModel}
              className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
            >
              <Plus className="h-3.5 w-3.5 text-alora-gold-light" /> Tambah Model
            </button>
          )}
        </div>

        {(addingNew || editingId) && (
          <div className="alora-surface-enter">
            <ModelTariffEditorPanel
              addingNew={addingNew}
              draft={draft}
              onChangeDraft={setDraft}
              onSaveClick={() => setConfirmSave(true)}
              onCancel={cancelEditor}
            />
          </div>
        )}

        {models.length === 0 ? (
          <div className="p-4 sm:p-5">
            <EmptyState
              icon={<SlidersHorizontal className="h-5 w-5 text-alora-navy" />}
              title="Belum Ada Master Model Terdaftar"
              description='Belum ada master model pakaian terdaftar. Klik "Tambah Model" untuk mengisi model dan tarif jasa.'
            />
          </div>
        ) : (
          <>
            <ListSearchBar
              value={search}
              onChange={setSearch}
              placeholder="Cari kode model, nama model, kategori, atau kancing/resleting..."
              ariaLabel="Cari tarif model pakaian"
              shownCount={filteredModels.length}
              totalCount={models.length}
              unitLabel="model"
            />

            {filteredModels.length === 0 ? (
              <div className="p-4 sm:p-5">
                <EmptyState
                  title="Tidak ada model pakaian sesuai pencarian."
                  description="Ubah atau bersihkan kata kunci pencarian model."
                />
              </div>
            ) : (
              <>
                <div className="max-h-[65vh] overflow-y-auto md:overflow-x-auto">
                  <div className="divide-y divide-alora-border md:hidden">
                    {visibleModels.map((m) => (
                      <div key={m.id} className="space-y-2.5 p-4">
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
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => startEditModel(m)}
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

                  <div className="hidden md:block">
                    <table className="w-full border-collapse text-left alora-type-table tabular-nums">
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
                                onClick={() => startEditModel(m)}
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
                  totalCount={filteredModels.length}
                  step={MODEL_TARIFF_PAGE_STEP}
                  unitLabel="model"
                  onLoadMore={handleLoadMore}
                />
              </>
            )}
          </>
        )}
      </section>

      <SpkHppAccordion
        models={models}
        fabricMotifs={fabricMotifs}
        spks={spks}
        report={report}
        currentUser={currentUser}
      />

      <ConfirmDialog
        open={confirmSave}
        title="Simpan Tarif Model Pakaian?"
        description="Tarif baru langsung digunakan pada perhitungan QC selanjutnya dan memperbarui catatan upah yang belum lunas."
        confirmLabel="Simpan Tarif"
        details={[
          { label: 'Model', value: `${draft.modelCode} — ${draft.modelName}` },
          { label: 'Jahit Internal', value: formatRp(draft.sewingRateRp, currentUser) },
          { label: 'CMT Maklon', value: formatRp(draft.cmtRateRp, currentUser) },
          {
            label: 'Lubang + Pasang / Titik',
            value: `${formatRp(draft.lubangRatePerTitikRp)} + ${formatRp(draft.pasangRatePerTitikRp)}`,
          },
          { label: 'Harga Jual', value: formatRp(draft.sellingPriceEstimateRp, currentUser) },
          {
            label: 'Berlaku Mulai (WIB)',
            value: draft.effectiveFromDate?.trim()
              ? `${draft.effectiveFromDate.trim()} (baris sebelumnya tetap)`
              : 'Semua baris belum dibayar',
          },
        ]}
        onConfirm={commitUpsertModel}
        onCancel={() => setConfirmSave(false)}
      />
    </div>
  );
};
