import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { AloraSelect, ConfirmDialog, NumericInput, PrintA4Modal } from '../../components/shared';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type {
  FabricMotif,
  FabricRoll,
  SupplierSettlementType,
  SuratJalanRetur,
} from '../../types';
import {
  formatDateWib,
  formatQty,
  formatRp,
  normalizeQrPayload,
} from '../../utils/formatters';
import {
  SETTLEMENT_LABELS,
  SJ_RETUR_STATUS_META,
  deriveSjReturStageInfo,
  padRollNum,
} from './fabricUiHelpers';

interface SuratJalanReturPrintModalProps {
  sj: SuratJalanRetur | null;
  rolls: FabricRoll[];
  motifMap: Map<string, FabricMotif>;
  actorName?: string;
  isWarehouseActor?: boolean;
  onClose: () => void;
}

export const SuratJalanReturPrintModal: React.FC<
  SuratJalanReturPrintModalProps
> = ({ sj, rolls, motifMap, actorName, isWarehouseActor = true, onClose }) => {
  const optionalStore = useOptionalAloraStore();
  const companyName = optionalStore?.companySettings.companyName?.trim();
  const stages = sj ? deriveSjReturStageInfo(sj) : null;
  return (
    <PrintA4Modal
      open={Boolean(sj)}
      documentTitle="SURAT JALAN RETUR KAIN"
      documentCode={sj?.sjNumber}
      subtitle={sj ? `Kepada Yth: ${sj.supplierName}` : undefined}
      signatures={[
        {
          roleTitle: companyName ? `Admin Gudang ${companyName}` : 'Admin Gudang',
          personName: sj?.shippedBy ?? (isWarehouseActor ? actorName : undefined),
        },
        { roleTitle: 'Pengirim / Ekspedisi' },
        { roleTitle: `Penerima (${sj?.supplierName ?? 'Supplier'})` },
      ]}
      onClose={onClose}
    >
      {sj && stages && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 rounded border border-black p-3 text-xs">
            <div className="space-y-1">
              <div>
                <span className="font-semibold">Tujuan Supplier:</span>{' '}
                {sj.supplierName}
              </div>
              <div>
                <span className="font-semibold">Status Dokumen:</span>{' '}
                {SJ_RETUR_STATUS_META[sj.status].label}
              </div>
              <div>{stages.gudang.summary}</div>
              <div>
                {stages.finance.summary}
                {sj.settlementType !== 'pending'
                  ? ` (${SETTLEMENT_LABELS[sj.settlementType]})`
                  : ''}
              </div>
            </div>
            <div className="space-y-1 text-right tabular-nums">
              <div>No. SJ: <span className="alora-code-mono font-semibold">{sj.sjNumber}</span></div>
              <div>
                Tgl Terbit: {formatDateWib(sj.createdAt, true)} WIB
              </div>
              <div>
                Tgl Kirim: {sj.shippedAt ? `${formatDateWib(sj.shippedAt, true)} WIB` : 'Belum Dikirim'}
              </div>
            </div>
          </div>

          <table className="w-full border-collapse border border-black text-xs">
            <thead>
              <tr className="border-b border-black bg-alora-linen text-left font-bold">
                <th className="border-r border-black py-1.5 px-2">No</th>
                <th className="border-r border-black py-1.5 px-2">QR &amp; Kode Roll</th>
                <th className="border-r border-black py-1.5 px-2">Motif &amp; Warna</th>
                <th className="border-r border-black py-1.5 px-2 text-right">Yd Awal</th>
                <th className="border-r border-black py-1.5 px-2 text-right">Terpakai</th>
                <th className="border-r border-black py-1.5 px-2 text-right">Yd Retur</th>
                <th className="py-1.5 px-2">Alasan Cacat</th>
              </tr>
            </thead>
            <tbody>
              {rolls.map((r, i) => {
                const motif = motifMap.get(r.motifId);
                const safeQr = normalizeQrPayload(r.qrCode);
                return (
                  <tr key={r.id} className="border-b border-black">
                    <td className="border-r border-black py-1.5 px-2 tabular-nums">
                      {i + 1}
                    </td>
                    <td className="border-r border-black py-1.5 px-2">
                      <div className="flex items-center gap-2">
                        <QRCodeSVG
                          value={safeQr}
                          size={30}
                          level="Q"
                          bgColor="#FFFFFF"
                          fgColor="#000000"
                          marginSize={0}
                        />
                        <span className="alora-code-mono font-bold">{safeQr}</span>
                      </div>
                    </td>
                    <td className="border-r border-black py-1.5 px-2">
                      <div className="font-semibold">
                        {motif?.motifName ?? r.motifId} ({padRollNum(r.rollNumber)})
                      </div>
                      <div className="text-xs">
                        <span className="alora-code-mono">{motif?.motifCode}</span> • {motif?.colorVariant}
                      </div>
                    </td>
                    <td className="border-r border-black py-1.5 px-2 text-right tabular-nums">
                      {formatQty(r.yardInitial)}
                    </td>
                    <td className="border-r border-black py-1.5 px-2 text-right tabular-nums">
                      {formatQty(r.yardUsedInSpk)}
                    </td>
                    <td className="border-r border-black py-1.5 px-2 text-right font-bold tabular-nums">
                      {formatQty(r.yardReturned)} yd
                    </td>
                    <td className="py-1.5 px-2">
                      {r.defectReason || 'Reject meja gelar'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-alora-linen font-bold">
                <td colSpan={5} className="border-r border-black py-1.5 px-2 text-right">
                  TOTAL YARD DIRETUR ({rolls.length} ROLL)
                </td>
                <td className="border-r border-black py-1.5 px-2 text-right tabular-nums">
                  {formatQty(
                    rolls.reduce((s, r) => s + r.yardReturned, 0),
                    'yd'
                  )}
                </td>
                <td className="py-1.5 px-2">{sj.notes || '-'}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </PrintA4Modal>
  );
};

interface SettleReturModalProps {
  target: SuratJalanRetur | null;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  onConfirm: (settlementType: SupplierSettlementType, settlementAmountRp: number) => void;
  onClose: () => void;
}

export const SettleReturModal: React.FC<SettleReturModalProps> = ({
  target,
  isSubmitting = false,
  errorMessage = null,
  onConfirm,
  onClose,
}) => {
  const [settlementType, setSettlementType] =
    useState<Exclude<SupplierSettlementType, 'pending'>>('no_settlement');
  const [amountRp, setAmountRp] = useState<number>(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const busy = Boolean(isSubmitting);

  useEffect(() => {
    if (!target) {
      setConfirmOpen(false);
      return;
    }
    setSettlementType('no_settlement');
    setAmountRp(0);
    setConfirmOpen(false);
  }, [target]);

  const handleCloseSafe = () => {
    if (busy) return;
    onClose();
  };

  useModalDialogA11y({
    open: Boolean(target),
    containerRef: dialogRef,
    onClose: handleCloseSafe,
    locked: busy,
  });

  if (!target) return null;

  const isNoSettlement = settlementType === 'no_settlement';
  const minRequired = settlementType === 'refund' ? 1 : 0;
  const effectiveAmountRp = isNoSettlement ? 0 : amountRp;
  const amountValid = isNoSettlement || (Number.isFinite(amountRp) && amountRp >= minRequired);

  return (
    <>
      <div
        className="alora-scrim-frost fixed inset-0 z-40 flex items-end justify-center p-0 sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label={`Tahap 2 Selesai Penyelesaian ${target.sjNumber}`}
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          className="alora-modal-enter max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-alora-border bg-white p-4 shadow-lg focus:outline-none sm:rounded-2xl sm:p-5"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="alora-type-subheading">
                Tahap 2: Selesai Penyelesaian ({target.sjNumber})
              </h3>
              <p className="alora-type-caption mt-1">
                Tutup dokumen fisik retur atau catat penerimaan uang refund / memo dari {target.supplierName}.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleCloseSafe}
              aria-label="Tutup dialog"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#334155] hover:bg-alora-linen hover:text-[#14171A] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-3.5 space-y-3.5">
            {errorMessage && !confirmOpen ? (
              <div role="alert" className="rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3 py-2 text-xs font-medium text-alora-danger-ink">
                {errorMessage}
              </div>
            ) : null}
            <div>
              <label htmlFor="alora-settle-retur-type" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                Skema Penyelesaian Supplier
              </label>
              <AloraSelect
                id="alora-settle-retur-type"
                aria-label="Skema Penyelesaian Supplier"
                disabled={busy}
                value={settlementType}
                onChange={(e) => {
                  const next = e.target.value as Exclude<SupplierSettlementType, 'pending'>;
                  setSettlementType(next);
                  if (next === 'no_settlement') setAmountRp(0);
                }}
                className="min-w-0 w-full font-semibold"
              >
                <option value="no_settlement">
                  Tutup Dokumen Fisik (Tanpa Refund, Barang Baru via Penerimaan Kain Normal)
                </option>
                <option value="refund">Catat Uang Masuk Refund Supplier</option>
                <option value="credit_note">Nota Kredit / Catatan Memo</option>
              </AloraSelect>
            </div>
            {!isNoSettlement ? (
              <div>
                <label
                  htmlFor="alora-settle-retur-amount"
                  className="mb-1.5 block text-xs font-semibold text-[#14171A]"
                >
                  {settlementType === 'refund'
                    ? 'Nominal Uang Masuk Refund (Rp)'
                    : 'Nominal Catatan Memo / Nota Kredit (Rp)'}
                </label>
                <NumericInput
                  id="alora-settle-retur-amount"
                  name="settlementAmountRp"
                  disabled={busy}
                  value={amountRp}
                  onChange={setAmountRp}
                  min={minRequired}
                  formatThousands
                  ariaLabel="Nominal Penyelesaian Dikonfirmasi (Rp)"
                  inputClassName="rounded-xl font-bold text-[#14171A]"
                />
              </div>
            ) : (
              <p className="rounded-xl border border-alora-border bg-alora-linen px-3 py-2.5 text-xs text-[#334155]">
                Dokumen ditutup secara fisik tanpa pencatatan klaim nilai. Apabila supplier mengirim roll pengganti, terima sebagai kiriman kain baru normal melalui Penerimaan Kain di Gudang Kain.
              </p>
            )}
          </div>
          <div className="mt-5 grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:justify-end sm:gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleCloseSafe}
              className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-semibold text-[#334155] hover:bg-alora-linen disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10 sm:px-4 sm:text-xs"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!amountValid || busy}
              onClick={() => setConfirmOpen(true)}
              className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10 sm:px-4 sm:text-xs"
            >
              {busy ? 'Menyimpan...' : 'Lanjut Konfirmasi'}
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Konfirmasi Tahap 2: Selesai Penyelesaian"
        description="Tahap 2 Finance akan diselesaikan dan status dokumen dikunci menjadi Selesai Retur."
        confirmLabel="Selesai Penyelesaian"
        details={[
          { label: 'No. Surat Jalan', value: target.sjNumber },
          { label: 'Supplier', value: target.supplierName },
          { label: 'Skema Penyelesaian', value: SETTLEMENT_LABELS[settlementType] },
          { label: 'Nominal Dikonfirmasi', value: formatRp(effectiveAmountRp) },
        ]}
        isSubmitting={busy}
        errorMessage={errorMessage}
        onConfirm={() => {
          if (busy) return;
          onConfirm(settlementType, effectiveAmountRp);
        }}
        onCancel={() => {
          if (!busy) setConfirmOpen(false);
        }}
      />
    </>
  );
};
