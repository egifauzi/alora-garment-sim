import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, Lock } from 'lucide-react';
import { ConfirmDialog, EntityThumbnail } from '../../components/shared';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import type { PayrollRangeSummary, UserProfile } from '../../types';
import { formatRp } from '../../utils/formatters';
import type { ZeroRatePayrollInspection } from './payrollPageHelpers';

export const PRE_ACTIVATION_ARCHIVE_NOTE = 'Arsip Pra-Aktivasi (Dibayar Manual)';

interface PayrollLatchSnapshot {
  unpaidSummary: PayrollRangeSummary;
  inspection: ZeroRatePayrollInspection;
  unpaidWorkerCount: number;
}

function useLatchedPayrollSnapshot(
  open: boolean,
  locked: boolean,
  unpaidSummary: PayrollRangeSummary,
  inspection: ZeroRatePayrollInspection,
  unpaidWorkerCount: number,
): PayrollLatchSnapshot {
  const [latch, setLatch] = useState(() => ({
    wasOpen: open, unpaidSummary, inspection, unpaidWorkerCount,
  }));
  const shouldSync =
    (open && !latch.wasOpen) ||
    (!open && latch.wasOpen) ||
    (open && !locked && (
      latch.unpaidSummary !== unpaidSummary ||
      latch.inspection !== inspection ||
      latch.unpaidWorkerCount !== unpaidWorkerCount
    ));
  if (shouldSync) {
    const next = { wasOpen: open, unpaidSummary, inspection, unpaidWorkerCount };
    setLatch(next);
    return next;
  }
  return open && locked ? latch : { unpaidSummary, inspection, unpaidWorkerCount };
}

export interface PayrollZeroRateLockDialogProps {
  open: boolean;
  fromDate: string;
  toDate: string;
  unpaidSummary: PayrollRangeSummary;
  inspection: ZeroRatePayrollInspection;
  runNotes: string;
  currentUser: UserProfile;
  initialAcknowledged?: boolean;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  onFillArchiveNote: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

export const PayrollZeroRateLockDialog: React.FC<PayrollZeroRateLockDialogProps> = ({
  open,
  fromDate,
  toDate,
  unpaidSummary,
  inspection,
  runNotes,
  currentUser,
  initialAcknowledged = false,
  isSubmitting = false,
  errorMessage,
  onFillArchiveNote,
  onConfirm,
  onCancel,
}) => {
  const titleId = useId();
  const descId = useId();
  const ackCheckboxId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [acknowledged, setAcknowledged] = useState<boolean>(initialAcknowledged);
  const busy = Boolean(isSubmitting);
  const latched = useLatchedPayrollSnapshot(open, busy || Boolean(errorMessage), unpaidSummary, inspection, 0);
  const activeSummary = latched.unpaidSummary;
  const activeInspection = latched.inspection;

  useEffect(() => {
    setAcknowledged(initialAcknowledged);
  }, [open, initialAcknowledged]);

  useModalDialogA11y({
    open,
    containerRef: dialogRef,
    onClose: onCancel,
    locked: busy,
  });

  if (!open) return null;

  const workerSummary = activeInspection.affectedWorkers
    .map((w) => `${w.workerCode} — ${w.workerName} (${w.rowCount} baris)`)
    .join(', ');
  const hasArchiveNote = runNotes.trim() === PRE_ACTIVATION_ARCHIVE_NOTE;

  return (
    <div
      className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="alora-modal-enter max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-alora-border bg-white p-5 shadow-xl focus:outline-none sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start gap-3.5">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-alora-danger-border bg-alora-danger-soft text-alora-danger">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 id={titleId} className="font-display text-base font-semibold text-[#14171A]">
              Peringatan: Ada Catatan Upah Bertarif Rp 0!
            </h3>
            <p id={descId} className="mt-1 text-xs leading-relaxed text-[#334155]">
              Terdapat <strong className="tabular-nums">{activeInspection.zeroRateRowCount} baris</strong>{' '}
              berstatus Belum Dibayar yang masih memiliki tarif satuan <strong>Rp 0</strong>.
              Mengunci periode ini akan menandai baris tersebut <strong>LUNAS permanen pada Rp 0</strong>{' '}
              sehingga tidak akan dihitung ulang saat tarif model diisi belakangan.
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-alora-border bg-alora-linen px-3.5 py-3">
          <dl className="space-y-1.5 text-xs">
            <div className="flex items-start justify-between gap-2">
              <dt className="text-alora-muted">Rentang Tanggal (WIB)</dt>
              <dd className="font-semibold tabular-nums text-[#14171A]">{fromDate} s/d {toDate}</dd>
            </div>
            <div className="flex items-start justify-between gap-2">
              <dt className="text-alora-muted">Baris Bertarif Rp 0</dt>
              <dd className="font-semibold tabular-nums text-alora-danger-ink">
                {activeInspection.zeroRateRowCount} dari {activeSummary.rowIds.length} baris QC
              </dd>
            </div>
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-2">
              <dt className="shrink-0 text-alora-muted">Model Terdampak</dt>
              <dd className="flex flex-wrap gap-1.5 sm:justify-end">
                {activeInspection.affectedModels.map((m) => (
                  <span
                    key={m.modelId}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-alora-border bg-white px-2 py-1 font-semibold tabular-nums text-[#14171A]"
                  >
                    <EntityThumbnail
                      src={m.samplePhotoUrl}
                      alt={m.modelName}
                      fallbackCode={m.modelCode}
                      size="xs"
                    />
                    <span>
                      {m.modelCode} — {m.modelName} ({m.rowCount} baris)
                    </span>
                  </span>
                ))}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-2">
              <dt className="shrink-0 text-alora-muted">Pekerja Terdampak</dt>
              <dd className="text-right font-semibold tabular-nums text-[#14171A]">{workerSummary}</dd>
            </div>
            <div className="flex items-start justify-between gap-2">
              <dt className="text-alora-muted">Total Dibayarkan Saat Ini</dt>
              <dd className="font-semibold tabular-nums text-[#14171A]">
                {formatRp(activeSummary.grandTotalRp, currentUser)}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-2">
              <dt className="shrink-0 text-alora-muted">Catatan Pembayaran</dt>
              <dd className="text-right font-semibold text-[#14171A]">
                {runNotes.trim() || '(Belum diisi)'}
              </dd>
            </div>
          </dl>
        </div>

        <div
          role="note"
          className="mt-3.5 rounded-xl border border-alora-warning-border bg-alora-warning-soft px-3.5 py-3 text-xs text-alora-warning-ink"
        >
          <p className="font-semibold">Panduan SOP Aktivasi &amp; Cut-Off:</p>
          <p className="mt-1">
            Jika ini periode kerja mingguan normal, klik <strong>Batal &amp; Lengkapi Tarif</strong> lalu isi tarif model di menu Laporan, HPP &amp; Payroll terlebih dahulu. Lanjutkan hanya bila sengaja menutup data masa uji coba dengan catatan{' '}
            <strong>&quot;{PRE_ACTIVATION_ARCHIVE_NOTE}&quot;</strong>.
          </p>
          {!hasArchiveNote && (
            <button
              type="button"
              disabled={busy}
              onClick={onFillArchiveNote}
              className="mt-2 inline-flex min-h-10 items-center rounded-xl border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-linen disabled:cursor-not-allowed disabled:opacity-55"
            >
              Isi Catatan &quot;{PRE_ACTIVATION_ARCHIVE_NOTE}&quot;
            </button>
          )}
        </div>

        <label
          htmlFor={ackCheckboxId}
          className="mt-3.5 flex min-h-11 cursor-pointer items-start gap-2.5 rounded-xl border border-alora-border-strong bg-white p-3 text-xs font-medium text-[#14171A]"
        >
          <input
            id={ackCheckboxId}
            name="acknowledgeZeroRateLock"
            type="checkbox"
            disabled={busy}
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-alora-border-strong"
          />
          <span>
            Saya memahami {activeInspection.zeroRateRowCount} baris bertarif Rp 0 akan dikunci permanen sebagai Lunas Rp 0 dan tidak akan dihitung ulang di kemudian hari.
          </span>
        </label>

        {errorMessage ? (
          <div
            role="alert"
            aria-live="assertive"
            className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-3 text-xs font-medium text-alora-danger-ink"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" />
            <p className="min-w-0 flex-1 leading-relaxed">{errorMessage}</p>
          </div>
        ) : null}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={() => { if (!busy) onCancel(); }}
            className="min-h-11 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-semibold text-[#14171A] hover:bg-alora-linen disabled:cursor-not-allowed disabled:opacity-55"
          >
            Batal &amp; Lengkapi Tarif
          </button>
          <button
            type="button"
            disabled={!acknowledged || busy}
            onClick={() => { if (acknowledged && !busy) onConfirm(); }}
            className="min-h-11 rounded-xl bg-alora-danger px-4 py-2 text-xs font-semibold text-white hover:bg-alora-danger-hover disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busy ? 'Menyimpan...' : 'Tetap Kunci Lunas (Termasuk Rp 0)'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const PayrollCommitConfirmModal: React.FC<{
  open: boolean;
  fromDate: string;
  toDate: string;
  unpaidWorkerCount: number;
  unpaidSummary: PayrollRangeSummary;
  inspection: ZeroRatePayrollInspection;
  runNotes: string;
  currentUser: UserProfile;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  onFillArchiveNote: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}> = (props) => {
  const locked = Boolean(props.isSubmitting) || Boolean(props.errorMessage);
  const latched = useLatchedPayrollSnapshot(
    props.open, locked, props.unpaidSummary, props.inspection, props.unpaidWorkerCount,
  );
  const showZeroRate = latched.inspection.hasZeroRateRows;

  if (showZeroRate) {
    return (
      <PayrollZeroRateLockDialog
        open={props.open}
        fromDate={props.fromDate}
        toDate={props.toDate}
        unpaidSummary={latched.unpaidSummary}
        inspection={latched.inspection}
        runNotes={props.runNotes}
        currentUser={props.currentUser}
        isSubmitting={props.isSubmitting}
        errorMessage={props.errorMessage}
        onFillArchiveNote={props.onFillArchiveNote}
        onConfirm={props.onConfirm}
        onCancel={props.onCancel}
      />
    );
  }
  return (
    <ConfirmDialog
      open={props.open}
      title="Kunci Pembayaran Payroll Periode Ini?"
      description="Seluruh catatan upah Belum Dibayar pada rentang tanggal ini akan ditandai LUNAS permanen sehingga tidak pernah terhitung ulang di periode berikutnya."
      confirmLabel="Tandai Lunas & Kunci"
      isSubmitting={props.isSubmitting}
      errorMessage={props.errorMessage}
      details={[
        { label: 'Rentang Tanggal (WIB)', value: `${props.fromDate} s/d ${props.toDate}` },
        { label: 'Jumlah Pekerja & Baris', value: `${latched.unpaidWorkerCount} Pekerja (${latched.unpaidSummary.rowIds.length} baris QC)` },
        { label: 'Sub-Total Penjahit & CMT', value: formatRp(latched.unpaidSummary.totalTailorRp, props.currentUser) },
        { label: 'Sub-Total Operator Kancing', value: formatRp(latched.unpaidSummary.totalButtonRp, props.currentUser) },
        { label: 'Total Dibayarkan', value: formatRp(latched.unpaidSummary.grandTotalRp, props.currentUser) },
      ]}
      onConfirm={props.onConfirm}
      onCancel={props.onCancel}
    />
  );
};

export const PayrollModuleGateCard: React.FC<{
  kind: 'unauthorized' | 'disabled';
  currentUser?: UserProfile | null;
  onNavigateDashboard: () => void;
  onNavigateSettings?: () => void;
}> = ({ kind, onNavigateDashboard }) => {
  if (kind === 'unauthorized') {
    return (
      <div className="alora-tactile-surface rounded-2xl border border-alora-border bg-white p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-alora-danger-border bg-alora-danger-soft text-alora-danger">
            <Lock className="h-4 w-4" />
          </div>
          <div>
            <h2 className="alora-type-subheading">Khusus Owner &amp; Admin Finance</h2>
            <p className="alora-type-caption mt-1">
              Rekap upah borongan penjahit, mitra CMT, dan operator kancing dikelola oleh Owner dan Admin Finance.
            </p>
            <button
              type="button"
              onClick={onNavigateDashboard}
              className="mt-4 min-h-11 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
            >
              Kembali ke Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="alora-tactile-surface rounded-2xl border border-alora-border bg-white p-6">
      <h2 className="alora-type-subheading">Modul Payroll Borongan Sedang Disembunyikan</h2>
      <p className="alora-type-caption mt-1">
        Modul Payroll Borongan sedang dinonaktifkan untuk tampilan saat ini. Perhitungan biaya upah pada HPP produksi tetap berjalan otomatis.
      </p>
      <button
        type="button"
        onClick={onNavigateDashboard}
        className="mt-4 min-h-11 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
      >
        Kembali ke Dashboard
      </button>
    </div>
  );
};
