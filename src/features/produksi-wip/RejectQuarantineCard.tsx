import React, { useMemo, useReducer, useState } from 'react';
import { AlertOctagon, CheckCircle2, Edit3, X } from 'lucide-react';
import {
  REJECT_DISPOSITION_LABELS,
  type ActionResult, type FabricMotif, type MasterModel, type ProductionSpk,
  type QcInspection, type RejectDispositionStatus, type RejectInventoryRecord, type SpkMotifItem, type Worker,
} from '../../types';
import type { UpdateRejectDispositionPayload } from '../../store/storeTypes';
import { formatSizeCountsCompact } from '../../domain/qcSizeAndReworkEngine';
import {
  AloraSelect, buildSpkMotifSwatchStack, ConfirmDialog, EmptyState, EntityThumbnail,
  HorizontalScrollSlider, ListLoadMoreBar, ListSearchBar, LogTimestampCells, LogTimestampGrid, MarqueeTextInput,
  OverflowMarqueeText, StatusBadge, type BadgeTone,
} from '../../components/shared';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import {
  PRODUKSI_LIST_PAGE_STEP, createProduksiListState, matchesProduksiSearch, reduceProduksiListState,
} from './produksiListHelpers';
import { QcEvidenceThumbnails } from './QcEvidenceThumbnails';

type RejectFilterMode = 'all' | 'di_karantina' | 'resolved';

const DISPOSITION_ORDER: readonly RejectDispositionStatus[] = [
  'di_karantina', 'diambil_penjahit', 'dialihkan_majun_bs', 'dimusnahkan',
];

const DISPOSITION_TONE: Record<RejectDispositionStatus, BadgeTone> = {
  di_karantina: 'danger', diambil_penjahit: 'warning', dialihkan_majun_bs: 'info', dimusnahkan: 'neutral',
};

export interface RejectQuarantineCardProps {
  canWrite: boolean;
  rejectRecords: RejectInventoryRecord[];
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  workers: Worker[];
  qcInspections?: QcInspection[];
  onUpdateRejectDisposition?: (params: UpdateRejectDispositionPayload) => ActionResult<RejectInventoryRecord>;
  onFeedback?: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
}

export const RejectQuarantineCard: React.FC<RejectQuarantineCardProps> = ({
  canWrite, rejectRecords, spks, spkMotifs, models, fabricMotifs, workers, qcInspections,
  onUpdateRejectDisposition, onFeedback, afterServerConfirm,
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } = useConfirmedMutation(afterServerConfirm);
  const [listState, dispatchList] = useReducer(reduceProduksiListState, '', createProduksiListState);
  const [statusFilter, setStatusFilter] = useState<RejectFilterMode>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLocation, setEditLocation] = useState<string>('');
  const [editStatus, setEditStatus] = useState<RejectDispositionStatus>('di_karantina');
  const [editNote, setEditNote] = useState<string>('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const qcPhotoMap = useMemo(() => new Map((qcInspections ?? []).map((q) => [q.id, q.evidencePhotos])), [qcInspections]);
  const photosOf = (rec: RejectInventoryRecord) => qcPhotoMap.get(rec.qcInspectionId) ?? rec.evidencePhotos;

  const canEdit = canWrite && Boolean(onUpdateRejectDisposition);
  const quarantineCount = useMemo(() => rejectRecords.filter((r) => r.dispositionStatus === 'di_karantina').length, [rejectRecords]);
  const editingRecord = useMemo(() => (editingId ? rejectRecords.find((r) => r.id === editingId) ?? null : null), [editingId, rejectRecords]);

  const enrichedRows = useMemo(() => {
    return [...rejectRecords]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((rec) => {
        const spk = spks.find((s) => s.id === rec.spkId);
        const mdl = spk ? models.find((m) => m.id === spk.modelId) : undefined;
        const sm = spkMotifs.find((x) => x.id === rec.spkMotifId);
        const mtf = sm ? fabricMotifs.find((f) => f.id === sm.motifId) : undefined;
        const wrk = workers.find((w) => w.id === rec.workerId);
        const sizes = formatSizeCountsCompact(rec.sizeBreakdown);
        const swatches = spk ? buildSpkMotifSwatchStack({ spkId: spk.id, spkMotifs, fabricMotifs, activeSpkMotifId: rec.spkMotifId }) : undefined;
        return { rec, spk, mdl, mtf, wrk, sizes, swatches };
      })
      .filter(({ rec, spk, mdl, mtf, wrk, sizes }) => {
        if (statusFilter === 'di_karantina' && rec.dispositionStatus !== 'di_karantina') return false;
        if (statusFilter === 'resolved' && rec.dispositionStatus === 'di_karantina') return false;
        return matchesProduksiSearch(listState.query, [
          rec.rejectCode, spk?.spkCode, mdl?.modelCode, mdl?.modelName,
          mtf?.motifCode, mtf?.motifName, mtf?.colorVariant, wrk?.fullName, wrk?.workerCode,
          rec.storageLocation, REJECT_DISPOSITION_LABELS[rec.dispositionStatus], rec.reasonNote, rec.dispositionNote, sizes,
        ]);
      });
  }, [rejectRecords, statusFilter, spks, models, spkMotifs, fabricMotifs, workers, listState.query]);

  const visibleRows = useMemo(() => enrichedRows.slice(0, listState.visibleLimit), [enrichedRows, listState.visibleLimit]);

  const openEditor = (rec: RejectInventoryRecord) => {
    clearSubmitError(); setEditingId(rec.id);
    setEditLocation(rec.storageLocation || 'BP-REJECT-01');
    setEditStatus(rec.dispositionStatus); setEditNote(rec.dispositionNote ?? '');
  };

  const handleConfirmDisposition = () => {
    if (!editingRecord || !onUpdateRejectDisposition) return;
    const payload: UpdateRejectDispositionPayload = {
      rejectId: editingRecord.id, storageLocation: editLocation.trim().toUpperCase() || 'BP-REJECT-01',
      dispositionStatus: editStatus, dispositionNote: editNote.trim() || undefined,
    };
    runConfirmedMutation({
      mutate: () => onUpdateRejectDisposition(payload),
      onConfirmed: (res) => { setConfirmOpen(false); setEditingId(null); onFeedback?.({ ok: true, text: res.message }); },
      onRejected: (msg) => onFeedback?.({ ok: false, text: msg }),
    });
  };

  const filterSlot = rejectRecords.length > 0 ? (
    <HorizontalScrollSlider
      ariaLabel="Filter status area reject"
      activeKey={statusFilter}
      fadeBg="linen"
      className="w-full min-w-0 max-w-full sm:w-auto"
      trackClassName="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto"
    >
      {([['all', 'Semua'], ['di_karantina', 'Di Area Reject'], ['resolved', 'Selesai Tindak Lanjut']] as const).map(([key, label]) => (
        <button
          key={key} type="button" data-active={statusFilter === key ? 'true' : undefined}
          onClick={() => { setStatusFilter(key); dispatchList({ type: 'query', query: listState.query }); }}
          className={`inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors sm:min-h-9 ${
            statusFilter === key ? 'border-alora-navy bg-alora-navy text-white' : 'border-alora-border-strong bg-white text-[#14171A] hover:bg-alora-stone'
          }`}
        >
          {label}
        </button>
      ))}
    </HorizontalScrollSlider>
  ) : undefined;

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2">
          <AlertOctagon className="h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" />
          <div>
            <h3 className="alora-type-subheading">Area Reject &amp; Tindak Lanjut Fisik ({rejectRecords.length})</h3>
            <p className="alora-type-caption">Pencatatan lokasi fisik &amp; tindak lanjut barang Reject (terpisah dari stok Gudang Jadi).</p>
          </div>
        </div>
        <StatusBadge label={quarantineCount > 0 ? `${quarantineCount} Di Area Reject` : '0 Di Area Reject'} tone={quarantineCount > 0 ? 'danger' : 'success'} />
      </div>

      {canEdit && editingRecord ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!editLocation.trim()) { onFeedback?.({ ok: false, text: 'Lokasi simpan fisik Reject wajib diisi.' }); return; }
            clearSubmitError(); setConfirmOpen(true);
          }}
          className="space-y-3 border-b border-alora-border bg-alora-linen/70 p-4 sm:px-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#14171A]">Atur Tindak Lanjut: <StatusBadge label={editingRecord.rejectCode} tone="navy" size="sm" mono /> ({editingRecord.qtyPcs} Pcs)</div>
            <button type="button" onClick={() => setEditingId(null)} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-alora-border-strong bg-white px-2.5 py-1 text-xs font-semibold text-[#14171A] hover:bg-alora-stone"><X className="h-3.5 w-3.5" aria-hidden="true" /> Batal</button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="reject-disp-location" className="mb-1 block text-xs font-semibold text-[#14171A]">Lokasi Simpan Fisik</label>
              <input id="reject-disp-location" name="rejectDispositionLocation" type="text" autoComplete="off" value={editLocation} onChange={(e) => setEditLocation(e.target.value.toUpperCase())} placeholder="BP-REJECT-01" className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs font-bold uppercase tracking-[0.02em] tabular-nums text-[#14171A] focus:border-alora-navy focus:outline-none" />
            </div>
            <div>
              <label htmlFor="reject-disp-status" className="mb-1 block text-xs font-semibold text-[#14171A]">Status Tindak Lanjut</label>
              <AloraSelect id="reject-disp-status" aria-label="Status Tindak Lanjut Reject" value={editStatus} onChange={(e) => setEditStatus(e.target.value as RejectDispositionStatus)} className="w-full min-w-0 font-semibold">
                {DISPOSITION_ORDER.map((st) => <option key={st} value={st}>{REJECT_DISPOSITION_LABELS[st]}</option>)}
              </AloraSelect>
            </div>
            <div>
              <label htmlFor="reject-disp-note" className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan Tindak Lanjut (Opsional)</label>
              <MarqueeTextInput id="reject-disp-note" name="rejectDispositionNote" type="text" autoComplete="off" value={editNote} onChange={(e) => setEditNote(e.target.value)} placeholder="Cth: Diambil penjahit / masuk karung BS" className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none" />
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={isSubmitting} className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:opacity-45"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Simpan Tindak Lanjut</button>
          </div>
        </form>
      ) : null}

      <ListSearchBar
        value={listState.query} onChange={(query) => dispatchList({ type: 'query', query })}
        placeholder="Cari kode reject, SPK, penjahit, lokasi, atau status..." ariaLabel="Cari data area reject"
        shownCount={enrichedRows.length} totalCount={rejectRecords.length} unitLabel="Reject" filterSlot={filterSlot}
      />

      {rejectRecords.length === 0 ? (
        <div className="p-4"><EmptyState title="Belum ada barang Reject di area reject." description="Hasil Final QC yang masuk kategori Reject akan tercatat lokasi fisik & tindak lanjutnya di sini." /></div>
      ) : enrichedRows.length === 0 ? (
        <div className="p-4"><EmptyState title="Tidak ada catatan Reject yang cocok." description="Ubah filter status atau bersihkan kata kunci pencarian." /></div>
      ) : (
        <>
          <div className="lg:max-h-[65vh] lg:overflow-y-auto lg:overflow-x-auto">
            <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
              {visibleRows.map(({ rec, spk, mdl, mtf, wrk, sizes }) => (
                <div key={rec.id} className="min-w-0 space-y-2 p-4 text-xs md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <EntityThumbnail src={mdl?.samplePhotoUrl ?? mtf?.photoUrl} fallbackSrc={mtf?.photoUrl} alt={mdl?.modelName ?? rec.rejectCode} fallbackCode={mdl?.modelCode} size="sm" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge label={rec.rejectCode} tone="danger" size="sm" mono />
                          <StatusBadge label={spk?.spkCode ?? rec.spkId} tone="navy" size="sm" mono />
                        </div>
                        <OverflowMarqueeText text={`${mtf?.motifName ?? rec.spkMotifId} • ${wrk?.fullName ?? rec.workerId}`} className="text-[#334155]" />
                      </div>
                    </div>
                    <span className="shrink-0 font-bold tabular-nums text-[#14171A]">{rec.qtyPcs} Pcs</span>
                  </div>
                  <LogTimestampGrid iso={rec.createdAt} />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge label={rec.storageLocation} tone="neutral" size="sm" mono />
                      <StatusBadge label={REJECT_DISPOSITION_LABELS[rec.dispositionStatus]} tone={DISPOSITION_TONE[rec.dispositionStatus]} size="sm" />
                      {sizes ? <span className="text-xs font-semibold tabular-nums text-[#334155]">{sizes}</span> : null}
                    </div>
                    {canEdit ? <button type="button" onClick={() => openEditor(rec)} className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-white"><Edit3 className="h-3.5 w-3.5" aria-hidden="true" /> Atur Tindak Lanjut</button> : null}
                  </div>
                  {rec.reasonNote || rec.dispositionNote ? <div className="text-xs text-[#334155]">{[rec.reasonNote, rec.dispositionNote].filter(Boolean).join(' • ')}</div> : null}
                  <QcEvidenceThumbnails photos={photosOf(rec)} title={`Foto Bukti ${rec.rejectCode}`} />
                </div>
              ))}
            </div>

            <div className="hidden lg:block">
              <table className="w-full border-collapse text-left alora-type-table tabular-nums">
                <thead className="sticky top-0 z-10 bg-alora-navy">
                  <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                    <th className="px-4 py-2.5">Tanggal</th><th className="px-4 py-2.5">Waktu</th><th className="px-4 py-2.5">Kode &amp; SPK</th>
                    <th className="px-4 py-2.5">Penjahit &amp; Ukuran</th><th className="px-4 py-2.5">Lokasi Simpan</th><th className="px-4 py-2.5">Status</th>
                    {canEdit ? <th className="px-4 py-2.5 text-right">Aksi</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-alora-border">
                  {visibleRows.map(({ rec, spk, mdl, mtf, wrk, sizes, swatches }) => (
                    <tr key={rec.id} className="hover:bg-alora-linen">
                      <LogTimestampCells iso={rec.createdAt} className="px-4 py-2.5" />
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <EntityThumbnail src={mdl?.samplePhotoUrl ?? mtf?.photoUrl} fallbackSrc={mtf?.photoUrl} secondaryItems={mdl ? swatches : undefined} alt={mdl?.modelName ?? rec.rejectCode} fallbackCode={mdl?.modelCode} size="sm" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusBadge label={rec.rejectCode} tone="danger" size="sm" mono />
                              <StatusBadge label={spk?.spkCode ?? rec.spkId} tone="navy" size="sm" mono />
                            </div>
                            <div className="mt-0.5 text-xs text-[#334155]">{mtf?.motifName ?? rec.spkMotifId}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-[#14171A]">{wrk?.fullName ?? rec.workerId}</div>
                        <div className="text-xs text-[#334155]"><strong>{rec.qtyPcs} Pcs</strong>{sizes ? ` (${sizes})` : ''}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge label={rec.storageLocation} tone="neutral" size="sm" mono />
                        {rec.reasonNote ? <div className="mt-0.5 text-xs text-[#334155]">{rec.reasonNote}</div> : null}
                        <QcEvidenceThumbnails photos={photosOf(rec)} title={`Foto Bukti ${rec.rejectCode}`} className="mt-1" />
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge label={REJECT_DISPOSITION_LABELS[rec.dispositionStatus]} tone={DISPOSITION_TONE[rec.dispositionStatus]} size="sm" />
                        {rec.dispositionNote ? <div className="mt-0.5 text-xs text-[#334155]">{rec.dispositionNote}</div> : null}
                      </td>
                      {canEdit ? (
                        <td className="px-4 py-2.5 text-right">
                          <button type="button" onClick={() => openEditor(rec)} className="inline-flex min-h-10 items-center gap-1 whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-2.5 py-1 text-xs font-semibold text-alora-navy hover:bg-alora-linen"><Edit3 className="h-3.5 w-3.5" aria-hidden="true" /> Atur Tindak Lanjut</button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <ListLoadMoreBar shownCount={visibleRows.length} totalCount={enrichedRows.length} step={PRODUKSI_LIST_PAGE_STEP} unitLabel="Reject" onLoadMore={() => dispatchList({ type: 'load_more' })} />
        </>
      )}

      {canEdit && editingRecord ? (
        <ConfirmDialog
          open={confirmOpen} title="Simpan Tindak Lanjut Reject?"
          description="Perubahan lokasi simpan dan status tindak lanjut Reject akan dicatat pada log audit."
          details={[
            { label: 'Kode Reject', value: `${editingRecord.rejectCode} (${editingRecord.qtyPcs} Pcs)` },
            { label: 'Lokasi Simpan', value: editLocation.trim().toUpperCase() || 'BP-REJECT-01' },
            { label: 'Status Tindak Lanjut', value: REJECT_DISPOSITION_LABELS[editStatus] },
            ...(editNote.trim() ? [{ label: 'Catatan', value: editNote.trim() }] : []),
          ]}
          isSubmitting={isSubmitting} errorMessage={submitError}
          onConfirm={handleConfirmDisposition} onCancel={() => { if (isSubmitting) return; clearSubmitError(); setConfirmOpen(false); }}
        />
      ) : null}
    </div>
  );
};
