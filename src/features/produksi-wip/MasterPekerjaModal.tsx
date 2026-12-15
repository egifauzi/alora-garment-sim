import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Users, X } from 'lucide-react';
import type { ActionResult, Worker, WorkerType } from '../../types';
import { AloraSelect } from '../../components/shared';
import { suggestNextWorkerCode } from '../../domain/workerCodeHelper';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { MasterPekerjaWorkerList, WORKER_TYPE_LABEL } from './MasterPekerjaWorkerList';
import { createProduksiListState, matchesProduksiSearch, reduceProduksiListState } from './produksiListHelpers';

export { WORKER_TYPE_LABEL } from './MasterPekerjaWorkerList';

export interface MasterPekerjaModalProps {
  open: boolean;
  canWrite: boolean;
  workers: Worker[];
  initialQuery?: string;
  initialEditingWorkerId?: string;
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
  afterServerConfirm?: (onConfirmed: () => void, onRejected?: (message: string) => void) => void;
}

export const MasterPekerjaModal: React.FC<MasterPekerjaModalProps> = ({
  open,
  canWrite,
  workers,
  initialQuery = '',
  initialEditingWorkerId,
  onUpsertWorker,
  onFeedback,
  onClose,
  afterServerConfirm,
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(afterServerConfirm);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const initialEditing = initialEditingWorkerId
    ? workers.find((w) => w.id === initialEditingWorkerId)
    : undefined;
  const [editingId, setEditingId] = useState<string | undefined>(initialEditing?.id);
  const [workerCode, setWorkerCode] = useState(
    () => initialEditing?.workerCode ?? suggestNextWorkerCode(workers, 'penjahit_internal'),
  );
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(Boolean(initialEditing));
  const [fullName, setFullName] = useState(initialEditing?.fullName ?? '');
  const [workerType, setWorkerType] = useState<WorkerType>(
    initialEditing?.workerType ?? 'penjahit_internal',
  );
  const [mandorGroup, setMandorGroup] = useState(initialEditing?.mandorGroup ?? 'Mandor Blok A');
  const [phone, setPhone] = useState(initialEditing?.phone ?? '');
  const [isActive, setIsActive] = useState(initialEditing?.isActive ?? true);
  const [localFeedback, setLocalFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [editRevealSeq, setEditRevealSeq] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const [listState, dispatchList] = useReducer(
    reduceProduksiListState,
    initialQuery,
    createProduksiListState,
  );

  const handleCloseSafe = () => {
    if (isSubmitting) return;
    clearSubmitError();
    onClose();
  };

  useModalDialogA11y({ open, containerRef: dialogRef, onClose: handleCloseSafe, locked: isSubmitting });

  useFormRevealAndFocus({
    targetRef: formRef, scrollContainerRef, revealSeq: editRevealSeq, firstFieldSelector: '#worker-full-name',
  });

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
      const target = initialEditingWorkerId ? workers.find((w) => w.id === initialEditingWorkerId) : undefined;
      loadWorker(target);
      setLocalFeedback(null);
      clearSubmitError();
      if (!initialQuery) dispatchList({ type: 'reset' });
    }
  }, [open, initialQuery, initialEditingWorkerId, clearSubmitError]);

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

  const displayedFeedback = localFeedback ?? (submitError ? { ok: false, text: submitError } : null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || isSubmitting) return;
    if (!workerCode.trim() || !fullName.trim()) {
      const msg = 'Kode dan nama pekerja wajib diisi.';
      setLocalFeedback({ ok: false, text: msg });
      onFeedback({ ok: false, text: msg });
      return;
    }
    setLocalFeedback(null);
    runConfirmedMutation({
      mutate: () =>
        onUpsertWorker({ id: editingId, workerCode, fullName, workerType, mandorGroup, phone, isActive }),
      onConfirmed: (res) => {
        const saved = res.data;
        const nextList = saved
          ? editingId
            ? workers.map((w) => (w.id === saved.id ? saved : w))
            : [...workers, saved]
          : workers;
        setLocalFeedback({ ok: true, text: res.message });
        onFeedback({ ok: true, text: res.message });
        loadWorker(undefined, nextList);
      },
      onRejected: (msg) => {
        setLocalFeedback({ ok: false, text: msg });
        onFeedback({ ok: false, text: msg });
      },
    });
  };

  return (
    <div
      className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={canWrite ? 'Master Pekerja' : 'Daftar Pekerja'}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="alora-modal-enter flex max-h-[90dvh] w-full max-w-3xl flex-col rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl"
      >
        <div className="flex items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-navy px-4 py-3 text-white sm:px-5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 shrink-0 text-alora-gold" />
            <h3 className="font-display text-base font-semibold leading-snug tracking-[-0.015em] text-white">
              {canWrite ? `Master Pekerja (${workers.length})` : `Daftar Pekerja (${workers.length})`}
            </h3>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleCloseSafe}
            aria-label="Tutup master pekerja"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-55"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          ref={scrollContainerRef}
          className="grid flex-1 grid-cols-1 divide-y divide-alora-border overflow-y-auto lg:grid-cols-12 lg:divide-x lg:divide-y-0"
        >
          {canWrite && (
            <form
              id="alora-master-pekerja-form"
              ref={formRef}
              onSubmit={handleSave}
              className="space-y-3 p-5 lg:col-span-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-sm font-semibold text-[#14171A]">
                  {editingId ? `Ubah Pekerja: ${fullName || workerCode}` : 'Tambah Pekerja'}
                </span>
                {editingId && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      loadWorker(undefined);
                      setLocalFeedback(null);
                      clearSubmitError();
                    }}
                    className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 rounded-lg border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-[#14171A] hover:bg-alora-linen disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    <X className="h-3.5 w-3.5" /> Batal Edit
                  </button>
                )}
              </div>

              {displayedFeedback && (
                <div
                  role={displayedFeedback.ok ? 'status' : 'alert'}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                    displayedFeedback.ok
                      ? 'border-alora-success-border bg-alora-success-soft text-alora-success-ink'
                      : 'border-alora-danger-border bg-alora-danger-soft text-alora-danger-ink'
                  }`}
                >
                  {displayedFeedback.text}
                </div>
              )}

              <div>
                <label htmlFor="worker-code" className="mb-1 block text-xs font-semibold text-[#14171A]">
                  Kode Pekerja
                </label>
                <input
                  id="worker-code"
                  name="workerCode"
                  type="text"
                  autoComplete="off"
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
                <label htmlFor="worker-full-name" className="mb-1 block text-xs font-semibold text-[#14171A]">
                  Nama Lengkap / CMT
                </label>
                <input
                  id="worker-full-name"
                  name="workerFullName"
                  type="text"
                  autoComplete="off"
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
                <label htmlFor="worker-type" className="mb-1 block text-xs font-semibold text-[#14171A]">Kategori</label>
                <AloraSelect
                  id="worker-type"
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
                  <label htmlFor="worker-mandor-group" className="mb-1 block text-xs font-semibold text-[#14171A]">
                    Mandor / Lini
                  </label>
                  <input
                    id="worker-mandor-group"
                    name="workerMandorGroup"
                    type="text"
                    autoComplete="off"
                    value={mandorGroup}
                    onChange={(e) => setMandorGroup(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="worker-phone" className="mb-1 block text-xs font-semibold text-[#14171A]">
                    Telepon / WA
                  </label>
                  <input
                    id="worker-phone"
                    name="workerPhone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs tabular-nums text-[#14171A] focus:border-alora-navy focus:outline-none"
                  />
                </div>
              </div>

              <label htmlFor="worker-is-active" className="inline-flex min-h-11 sm:min-h-10 cursor-pointer items-center gap-2 text-xs font-medium text-[#14171A]">
                <input
                  id="worker-is-active"
                  name="workerIsActive"
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-alora-border-strong"
                />
                Aktif menerima garapan
              </label>

              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-11 w-full rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-55"
              >
                {isSubmitting ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Pekerja'}
              </button>
            </form>
          )}

          <MasterPekerjaWorkerList
            canWrite={canWrite}
            totalCount={workers.length}
            filteredCount={filteredWorkers.length}
            visibleWorkers={visibleWorkers}
            query={listState.query}
            onChangeQuery={(query) => dispatchList({ type: 'query', query })}
            onLoadMore={() => dispatchList({ type: 'load_more' })}
            onEditWorker={(w) => {
              loadWorker(w);
              setLocalFeedback(null);
              setEditRevealSeq((s) => s + 1);
            }}
          />
        </div>
      </div>
    </div>
  );
};
