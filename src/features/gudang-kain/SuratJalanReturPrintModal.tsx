import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { AloraSelect, ConfirmDialog, NumericInput, PrintA4Modal } from '../../components/shared';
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
  const stages = sj ? deriveSjReturStageInfo(sj) : null;
  return (
    <PrintA4Modal
      open={Boolean(sj)}
      documentTitle="SURAT JALAN RETUR KAIN"
      documentCode={sj?.sjNumber}
      subtitle={sj ? `Kepada Yth: ${sj.supplierName}` : undefined}
      signatures={[
        {
          roleTitle: 'Admin Gudang Alora',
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
              <div>No. SJ: <span className="font-mono font-semibold">{sj.sjNumber}</span></div>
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
              <tr className="border-b border-black bg-slate-100 text-left font-bold">
                <th className="border-r border-black py-1.5 px-2">No</th>
                <th className="border-r border-black py-1.5 px-2">QR &amp; Kode Roll</th>
                <th className="border-r border-black py-1.5 px-2">Motif &amp; Warna</th>
                <th className="border-r border-black py-1.5 px-2 text-right">Yd Awal</th>
                <th className="border-r border-black py-1.5 px-2 text-right">Terpakai</th>
                <th className="border-r border-black py-1.5 px-2 text-right">Yd Retur</th>
                <th className="py-1.5 px-2">Alasan Cacat / Klaim</th>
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
                        <span className="font-mono font-bold">{safeQr}</span>
                      </div>
                    </td>
                    <td className="border-r border-black py-1.5 px-2">
                      <div className="font-semibold">
                        {motif?.motifName ?? r.motifId} ({padRollNum(r.rollNumber)})
                      </div>
                      <div className="text-xs">
                        <span className="font-mono">{motif?.motifCode}</span> • {motif?.colorVariant}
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
              <tr className="bg-slate-100 font-bold">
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
  onConfirm: (settlementType: SupplierSettlementType, settlementAmountRp: number) => void;
  onClose: () => void;
}

export const SettleReturModal: React.FC<SettleReturModalProps> = ({
  target,
  onConfirm,
  onClose,
}) => {
  const [settlementType, setSettlementType] =
    useState<Exclude<SupplierSettlementType, 'pending'>>('credit_note');
  const [amountRp, setAmountRp] = useState<number>(target?.settlementAmountRp ?? 0);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!target) return;
    setSettlementType('credit_note');
    setAmountRp(target.settlementAmountRp);
    setConfirmOpen(false);
  }, [target]);

  if (!target) return null;

  const minRequired = target.settlementAmountRp > 0 ? 1 : 0;
  const amountValid = Number.isFinite(amountRp) && amountRp >= minRequired;

  return (
    <>
      <div
        className="alora-scrim-frost fixed inset-0 z-40 flex items-end justify-center p-0 sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label={`Tahap 2 Selesai Penyelesaian ${target.sjNumber}`}
      >
        <div className="alora-modal-enter max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-alora-border bg-white p-4 shadow-lg sm:rounded-2xl sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="alora-type-subheading">
                Tahap 2 — Selesai Penyelesaian ({target.sjNumber})
              </h3>
              <p className="alora-type-caption mt-1">
                Konfirmasi penerimaan dana, nota kredit, atau roll pengganti dari {target.supplierName}.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#334155] hover:bg-alora-linen hover:text-[#14171A]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-3.5 space-y-3.5">
            <div>
              <label htmlFor="alora-settle-retur-type" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                Skema Penyelesaian Supplier
              </label>
              <AloraSelect
                id="alora-settle-retur-type"
                aria-label="Skema Penyelesaian Supplier"
                value={settlementType}
                onChange={(e) =>
                  setSettlementType(e.target.value as Exclude<SupplierSettlementType, 'pending'>)
                }
                className="min-w-0 w-full font-semibold"
              >
                <option value="credit_note">Potong Faktur / Nota Kredit</option>
                <option value="refund">Pengembalian Dana</option>
                <option value="replacement_roll">Ganti Roll Baru</option>
              </AloraSelect>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                Nominal Penyelesaian Dikonfirmasi (Rp)
              </label>
              <NumericInput
                value={amountRp}
                onChange={setAmountRp}
                min={minRequired}
                formatThousands
                ariaLabel="Nominal Penyelesaian Dikonfirmasi (Rp)"
                inputClassName="rounded-xl font-bold text-[#14171A]"
              />
              <p className="mt-1 text-xs tabular-nums text-[#526071]">
                Nilai klaim awal Surat Jalan: {formatRp(target.settlementAmountRp)}
              </p>
            </div>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 sm:min-h-10 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-semibold text-[#334155] hover:bg-alora-linen"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!amountValid}
              onClick={() => setConfirmOpen(true)}
              className="min-h-11 sm:min-h-10 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45"
            >
              Lanjut Konfirmasi
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Konfirmasi Tahap 2 — Selesai Penyelesaian"
        description="Tahap 2 Finance akan diselesaikan dan status dokumen dikunci menjadi Selesai Retur."
        confirmLabel="Selesai Penyelesaian"
        details={[
          { label: 'No. Surat Jalan', value: target.sjNumber },
          { label: 'Supplier', value: target.supplierName },
          { label: 'Skema Penyelesaian', value: SETTLEMENT_LABELS[settlementType] },
          { label: 'Nominal Dikonfirmasi', value: formatRp(amountRp) },
        ]}
        onConfirm={() => {
          setConfirmOpen(false);
          onConfirm(settlementType, amountRp);
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
};
