import React, { useEffect, useMemo, useReducer, useState } from 'react';
import { Pencil, Plus, Users, X } from 'lucide-react';
import type { ActionResult, Worker, WorkerType } from '../../types';
import {
  AloraSelect,
  EmptyState,
  ListLoadMoreBar,
  ListSearchBar,
  StatusBadge,
} from '../../components/shared';
import { suggestNextWorkerCode } from '../../domain/workerCodeHelper';
import {
  PRODUKSI_LIST_PAGE_STEP,
  createProduksiListState,
  matchesProduksiSearch,
  reduceProduksiListState,
} from './produksiListHelpers';

export const WORKER_TYPE_LABEL: Record<WorkerType, string> = {
  penjahit_internal: 'Penjahit Internal',
  cmt_maklon: 'CMT / Maklon',
  operator_kancing: 'Operator Kancing',
};

export interface MasterPekerjaModalProps {
  open: boolean;
  canWrite: boolean;
  workers: Worker[];
  initialQuery?: string;
  onUpsertWorker: (params: {
    id?: string;
    workerCode: string;
    fullName: string;
    workerType: WorkerType;
    mandorGroup: string;
    phone: string;
    isActive?: boolean;
  }) => ActionResult<Worker>;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  onClose: () => void;
}

export const MasterPekerjaModal: React.FC<MasterPekerjaModalProps> = ({
  open,
  canWrite,
  workers,
  initialQuery = '',
  onUpsertWorker,
  onFeedback,
  onClose,
}) => {
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [workerCode, setWorkerCode] = useState('');
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [fullName, setFullName] = useState('');
  const [workerType, setWorkerType] = useState<WorkerType>('penjahit_internal');
  const [mandorGroup, setMandorGroup] = useState('Mandor Blok A');
  const [phone, setPhone] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [localFeedback, setLocalFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [listState, dispatchList] = useReducer(
    reduceProduksiListState,
    initialQuery,
    createProduksiListState,
  );

  const loadWorker = (w?: Worker, sourceWorkers: Worker[] = workers) => {
    if (!w) {
      setEditingId(undefined);
      setWorkerCode(suggestNextWorkerCode(sourceWorkers, 'penjahit_internal'));
      setCodeManuallyEdited(false);
      setFullName('');
      setWorkerType('penjahit_internal');
      setMandorGroup('Mandor Blok A');
      setPhone('');
      setIsActive(true);
      return;
    }
    setEditingId(w.id);
    setWorkerCode(w.workerCode);
    setCodeManuallyEdited(true);
    setFullName(w.fullName);
    setWorkerType(w.workerType);
    setMandorGroup(w.mandorGroup);
    setPhone(w.phone);
    setIsActive(w.isActive);
  };

  useEffect(() => {
    if (open) {
      loadWorker(undefined);
      setLocalFeedback(null);
      if (!initialQuery) {
        dispatchList({ type: 'reset' });
      }
    }
  }, [open, initialQuery]);

  const filteredWorkers = useMemo(
    () =>
      workers.filter((w) =>
        matchesProduksiSearch(listState.query, [
          w.workerCode,
          w.fullName,
          WORKER_TYPE_LABEL[w.workerType],
          w.workerType,
          w.mandorGroup,
          w.phone,
        ]),
      ),
    [workers, listState.query],
  );

  const visibleWorkers = useMemo(
    () => filteredWorkers.slice(0, listState.visibleLimit),
    [filteredWorkers, listState.visibleLimit],
  );

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    if (!workerCode.trim() || !fullName.trim()) {
      const msg = 'Kode dan nama pekerja wajib diisi.';
      setLocalFeedback({ ok: false, text: msg });
      onFeedback({ ok: false, text: msg });
      return;
    }
    const res = onUpsertWorker({
      id: editingId,
      workerCode,
      fullName,
      workerType,
      mandorGroup,
      phone,
      isActive,
    });
    setLocalFeedback({ ok: res.ok, text: res.message });
    onFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      const saved = res.data;
      const nextList = saved
        ? editingId
          ? workers.map((w) => (w.id === saved.id ? saved : w))
          : [...workers, saved]
        : workers;
      loadWorker(undefined, nextList);
    }
  };

  return (
    <div
      className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={canWrite ? 'Master Pekerja' : 'Daftar Pekerja'}
    >
      <div className="alora-modal-enter flex max-h-[92vh] w-full max-w-3xl flex-col rounded-t-2xl border border-alora-border bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-navy px-4 py-3 text-white sm:px-5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 shrink-0 text-alora-gold" />
            <h3 className="font-display text-base font-semibold leading-snug tracking-[-0.015em] text-white">
              {canWrite ? `Master Pekerja (${workers.length})` : `Daftar Pekerja (${workers.length})`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup master pekerja"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 divide-y divide-alora-border overflow-y-auto lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          {canWrite && (
            <form onSubmit={handleSave} className="space-y-3 p-5 lg:col-span-5">
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-semibold text-[#14171A]">
                  {editingId ? 'Edit Pekerja' : 'Tambah Pekerja'}
                </span>
                {editingId && (
                  <button
                    type="button"
                    onClick={() => {
                      loadWorker(undefined);
                      setLocalFeedback(null);
                    }}
                    className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 rounded-lg border border-alora-border-strong px-3 py-1.5 text-xs font-semibold text-[#14171A]"
                  >
                    <Plus className="h-3 w-3" /> Baru
                  </button>
                )}
              </div>

              {localFeedback && (
                <div
                  role={localFeedback.ok ? 'status' : 'alert'}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                    localFeedback.ok
                      ? 'border-alora-success-border bg-alora-success-soft text-alora-success-ink'
                      : 'border-alora-danger-border bg-alora-danger-soft text-alora-danger-ink'
                  }`}
                >
                  {localFeedback.text}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14171A]">
                  Kode Pekerja
                </label>
                <input
                  type="text"
                  aria-required="true"
                  value={workerCode}
                  onChange={(e) => {
                    setLocalFeedback(null);
                    setWorkerCode(e.target.value.toUpperCase());
                    setCodeManuallyEdited(true);
                  }}
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 font-mono text-xs font-bold uppercase text-[#14171A] focus:border-alora-navy focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14171A]">
                  Nama Lengkap / CMT
                </label>
                <input
                  type="text"
                  aria-required="true"
                  value={fullName}
                  onChange={(e) => {
                    setLocalFeedback(null);
                    setFullName(e.target.value);
                  }}
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14171A]">Kategori</label>
                <AloraSelect
                  aria-label="Kategori Pekerja"
                  value={workerType}
                  onChange={(e) => {
                    const nextType = e.target.value as WorkerType;
                    setWorkerType(nextType);
                    if (!editingId && !codeManuallyEdited) {
                      setWorkerCode(suggestNextWorkerCode(workers, nextType));
                    }
                  }}
                  className="min-w-0 w-full font-medium"
                >
                  <option value="penjahit_internal">Penjahit Internal</option>
                  <option value="cmt_maklon">CMT / Maklon</option>
                  <option value="operator_kancing">Operator Kancing</option>
                </AloraSelect>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#14171A]">
                    Mandor / Lini
                  </label>
                  <input
                    type="text"
                    value={mandorGroup}
                    onChange={(e) => setMandorGroup(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#14171A]">
                    Telepon / WA
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs tabular-nums text-[#14171A] focus:border-alora-navy focus:outline-none"
                  />
                </div>
              </div>

              <label className="inline-flex min-h-11 sm:min-h-10 cursor-pointer items-center gap-2 text-xs font-medium text-[#14171A]">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-alora-border-strong"
                />
                Aktif menerima garapan
              </label>

              <button
                type="submit"
                className="min-h-11 w-full rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
              >
                {editingId ? 'Simpan Perubahan' : 'Simpan Pekerja'}
              </button>
            </form>
          )}

          <div className={`flex flex-col ${canWrite ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
            <ListSearchBar
              value={listState.query}
              onChange={(query) => dispatchList({ type: 'query', query })}
              placeholder="Cari kode pekerja, nama, spesialisasi, atau mandor..."
              ariaLabel="Cari pekerja"
              shownCount={filteredWorkers.length}
              totalCount={workers.length}
              unitLabel="Pekerja"
            />

            {workers.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="Belum ada pekerja terdaftar."
                  description={
                    canWrite
                      ? 'Tambahkan penjahit internal, CMT/maklon, atau operator kancing pada formulir.'
                      : 'Belum ada data pekerja yang didaftarkan oleh Admin Produksi.'
                  }
                />
              </div>
            ) : filteredWorkers.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="Tidak ada pekerja yang cocok dengan pencarian."
                  description="Ubah atau bersihkan kata kunci pencarian pekerja."
                />
              </div>
            ) : (
              <>
                <div className="max-h-[60vh] overflow-y-auto space-y-2 p-4">
                  {visibleWorkers.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-alora-border bg-alora-linen p-3 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-alora-navy">{w.workerCode}</span>
                          <span className="font-semibold text-[#14171A]">{w.fullName}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <StatusBadge
                            label={WORKER_TYPE_LABEL[w.workerType]}
                            tone={w.workerType === 'operator_kancing' ? 'gold' : 'navy'}
                          />
                          <StatusBadge label={w.mandorGroup} tone="neutral" />
                          {!w.isActive && <StatusBadge label="Nonaktif" tone="danger" />}
                        </div>
                      </div>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => {
                            loadWorker(w);
                            setLocalFeedback(null);
                          }}
                          className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1 rounded-xl border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-[#14171A]"
                        >
                          <Pencil className="h-3 w-3" /> Edit
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <ListLoadMoreBar
                  shownCount={visibleWorkers.length}
                  totalCount={filteredWorkers.length}
                  step={PRODUKSI_LIST_PAGE_STEP}
                  unitLabel="Pekerja"
                  onLoadMore={() => dispatchList({ type: 'load_more' })}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
