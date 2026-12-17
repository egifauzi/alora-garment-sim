import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, SlidersHorizontal, X } from 'lucide-react';
import {
  ConfirmDialog,
  EmptyState,
  ListSearchBar,
  useFilterScopedLimit,
} from '../../components/shared';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import type { UpsertModelPayload } from '../../store/storeTypes';
import type {
  ActionResult,
  FabricMotif,
  FactoryValuationReport,
  MasterModel,
  ProductionSpk,
  SpkMotifItem,
  UserProfile,
} from '../../types';
import { formatRp } from '../../utils/formatters';
import { ModelTariffEditorPanel } from './ModelTariffEditorPanel';
import { ModelTariffListView } from './ModelTariffListView';
import { SpkHppAccordion } from './SpkHppAccordion';

const MODEL_TARIFF_PAGE_STEP = 25;

interface ModelTariffAndSpkHppTabProps {
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  spks: ProductionSpk[];
  spkMotifs?: readonly SpkMotifItem[];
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
  cuttingRateRp: 0,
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
  spkMotifs = [],
  report,
  currentUser,
  onUpsertModel,
  onFeedback,
  initialSearch = '',
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } = useConfirmedMutation();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addingNew, setAddingNew] = useState(false);
  const [editorRevealSeq, setEditorRevealSeq] = useState(0);
  const [draft, setDraft] = useState<UpsertModelPayload>(EMPTY_DRAFT);
  const [confirmSave, setConfirmSave] = useState(false);
  const [search, setSearch] = useState(initialSearch);
  const [visibleLimit, handleLoadMore] = useFilterScopedLimit(search, MODEL_TARIFF_PAGE_STEP);
  const editorRevealRef = useRef<HTMLDivElement | null>(null);

  const isEditorOpen = addingNew || Boolean(editingId);
  useFormRevealAndFocus({
    targetRef: editorRevealRef,
    revealSeq: editorRevealSeq,
    firstFieldSelector: addingNew ? '#alora-tariff-model-code' : '#alora-tariff-sewing-rate',
  });

  useEffect(() => {
    if (editingId && !models.some((m) => m.id === editingId) && !isSubmitting) {
      setEditingId(null);
      setConfirmSave(false);
    }
  }, [models, editingId, isSubmitting]);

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
      cuttingRateRp: m.cuttingRateRp ?? 0,
      lubangRatePerTitikRp: m.lubangRatePerTitikRp,
      pasangRatePerTitikRp: m.pasangRatePerTitikRp,
      sellingPriceEstimateRp: m.sellingPriceEstimateRp,
      effectiveFromDate: undefined,
    });
    setEditorRevealSeq((prev) => prev + 1);
  };

  const startAddModel = () => {
    setEditingId(null);
    setAddingNew(true);
    setDraft({ ...EMPTY_DRAFT, modelCode: `MDL-00${models.length + 1}` });
    setEditorRevealSeq((prev) => prev + 1);
  };

  const cancelEditor = () => {
    setEditingId(null);
    setAddingNew(false);
  };

  const commitUpsertModel = () => {
    const currentDraft = draft;
    runConfirmedMutation({
      mutate: () =>
        onUpsertModel({
          ...currentDraft,
          titikKancing: currentDraft.closureType === 'button' ? Math.max(1, Math.floor(currentDraft.titikKancing)) : 0,
          effectiveFromDate: currentDraft.effectiveFromDate?.trim() || undefined,
        }),
      onConfirmed: (res) => {
        onFeedback(res);
        setConfirmSave(false);
        cancelEditor();
      },
      onRejected: (message) => {
        onFeedback({ ok: false, message });
      },
    });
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
          <button
            type="button"
            aria-expanded={isEditorOpen}
            aria-controls="alora-model-tariff-editor"
            onClick={() => {
              if (isEditorOpen) cancelEditor();
              else startAddModel();
            }}
            className={`inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              isEditorOpen
                ? 'border border-alora-border-strong bg-white text-[#14171A] hover:bg-alora-stone'
                : 'bg-alora-navy text-white hover:bg-alora-navy-light'
            }`}
          >
            {isEditorOpen ? (
              <>
                <X className="h-3.5 w-3.5 text-[#334155]" /> Tutup Form Model
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5 text-alora-gold-light" /> Tambah Model
              </>
            )}
          </button>
        </div>

        {isEditorOpen && (
          <div
            id="alora-model-tariff-editor"
            ref={editorRevealRef}
            className="alora-surface-enter scroll-mt-28"
          >
            <ModelTariffEditorPanel
              addingNew={addingNew}
              draft={draft}
              onChangeDraft={setDraft}
              onSaveClick={() => {
                clearSubmitError();
                setConfirmSave(true);
              }}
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
              <ModelTariffListView
                visibleModels={visibleModels}
                totalFilteredCount={filteredModels.length}
                pageStep={MODEL_TARIFF_PAGE_STEP}
                currentUser={currentUser}
                spks={spks}
                spkMotifs={spkMotifs}
                fabricMotifs={fabricMotifs}
                onEditModel={startEditModel}
                onLoadMore={handleLoadMore}
              />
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
          ...((draft.cuttingRateRp ?? 0) > 0 ? [{ label: 'Estimasi Cutting / pcs', value: formatRp(draft.cuttingRateRp ?? 0, currentUser) }] : []),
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
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        onConfirm={commitUpsertModel}
        onCancel={() => {
          if (isSubmitting) return;
          clearSubmitError();
          setConfirmSave(false);
        }}
      />
    </div>
  );
};
