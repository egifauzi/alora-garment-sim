import React from 'react';
import { Pencil } from 'lucide-react';
import type { Worker, WorkerType } from '../../types';
import {
  EmptyState,
  ListLoadMoreBar,
  ListSearchBar,
  StatusBadge,
} from '../../components/shared';
import { PRODUKSI_LIST_PAGE_STEP } from './produksiListHelpers';

export const WORKER_TYPE_LABEL: Record<WorkerType, string> = {
  penjahit_internal: 'Penjahit Internal',
  cmt_maklon: 'CMT / Maklon',
  operator_kancing: 'Operator Kancing',
};

export interface MasterPekerjaWorkerListProps {
  canWrite: boolean;
  totalCount: number;
  filteredCount: number;
  visibleWorkers: Worker[];
  query: string;
  onChangeQuery: (query: string) => void;
  onLoadMore: () => void;
  onEditWorker: (worker: Worker) => void;
}

export const MasterPekerjaWorkerList: React.FC<MasterPekerjaWorkerListProps> = ({
  canWrite,
  totalCount,
  filteredCount,
  visibleWorkers,
  query,
  onChangeQuery,
  onLoadMore,
  onEditWorker,
}) => (
  <div className={`flex flex-col ${canWrite ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
    <ListSearchBar
      value={query}
      onChange={onChangeQuery}
      placeholder="Cari kode pekerja, nama, spesialisasi, atau mandor..."
      ariaLabel="Cari pekerja"
      shownCount={filteredCount}
      totalCount={totalCount}
      unitLabel="Pekerja"
    />

    {totalCount === 0 ? (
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
    ) : filteredCount === 0 ? (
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
                  onClick={() => onEditWorker(w)}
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
          totalCount={filteredCount}
          step={PRODUKSI_LIST_PAGE_STEP}
          unitLabel="Pekerja"
          onLoadMore={onLoadMore}
        />
      </>
    )}
  </div>
);
