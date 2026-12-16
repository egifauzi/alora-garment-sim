import React, { useMemo } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { SEED_WAREHOUSES, getWarehouseNameById } from '../../data/seedWarehouses';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type { WarehouseSite, WarehouseTransferRecord } from '../../types';
import { formatDateWib, formatQty, normalizeQrPayload } from '../../utils/formatters';
import { PrintA4Modal } from '../shared';

export interface SuratJalanTransferPrintModalProps {
  transfer: WarehouseTransferRecord | null;
  warehouses?: readonly WarehouseSite[];
  onClose: () => void;
}

const ASSET_KIND_LABEL: Record<WarehouseTransferRecord['assetKind'], string> = {
  fabric_roll: 'Roll Kain Mentah',
  fg_batch: 'Barang Jadi (FG)',
  accessory: 'Aksesoris & Sparepart',
};

const TRANSFER_STATUS_LABEL: Record<WarehouseTransferRecord['status'], string> = {
  in_transit: 'Dalam Perjalanan (Transit)',
  received: 'Sudah Diterima',
  cancelled: 'Dibatalkan',
};

export const SuratJalanTransferPrintModal: React.FC<SuratJalanTransferPrintModalProps> = ({
  transfer,
  warehouses: warehousesProp,
  onClose,
}) => {
  const store = useOptionalAloraStore();
  const warehouses = warehousesProp ?? store?.warehouses ?? SEED_WAREHOUSES;

  const fromSite = useMemo(
    () => (transfer ? warehouses.find((w) => w.id === transfer.fromWarehouseId) : undefined),
    [transfer, warehouses],
  );
  const toSite = useMemo(
    () => (transfer ? warehouses.find((w) => w.id === transfer.toWarehouseId) : undefined),
    [transfer, warehouses],
  );

  const fromName = transfer ? fromSite?.name ?? getWarehouseNameById(transfer.fromWarehouseId, warehouses) : '';
  const toName = transfer ? toSite?.name ?? getWarehouseNameById(transfer.toWarehouseId, warehouses) : '';
  const totalQty = transfer ? transfer.items.reduce((sum, item) => sum + item.qty, 0) : 0;
  const primaryUnit = transfer?.items[0]?.unit ?? 'unit';

  return (
    <PrintA4Modal
      open={Boolean(transfer)}
      documentTitle="SURAT JALAN PINDAH GUDANG"
      documentCode={transfer?.sjNumber}
      subtitle={transfer ? `${fromName} -> ${toName}` : undefined}
      signatures={[
        { roleTitle: 'Pengirim Gudang Asal', personName: transfer?.createdBy },
        { roleTitle: 'Kurir / Driver' },
        { roleTitle: 'Penerima Gudang Tujuan', personName: transfer?.receivedBy },
      ]}
      onClose={onClose}
    >
      {transfer ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 rounded border border-black p-3 text-xs">
            <div className="space-y-1.5">
              <div>
                <div className="font-bold text-[#14171A] print:text-black">Gudang Asal</div>
                <div className="font-semibold">
                  {fromName}{fromSite?.code ? ` (${fromSite.code})` : ''}
                </div>
                {fromSite?.address ? (
                  <div className="text-[#334155] print:text-black">{fromSite.address}</div>
                ) : null}
              </div>
              <div className="pt-1">
                <div className="font-bold text-[#14171A] print:text-black">Gudang Tujuan</div>
                <div className="font-semibold">
                  {toName}{toSite?.code ? ` (${toSite.code})` : ''}
                </div>
                {toSite?.address ? (
                  <div className="text-[#334155] print:text-black">{toSite.address}</div>
                ) : null}
              </div>
            </div>

            <div className="space-y-1 text-right tabular-nums">
              <div>
                No. SJ:{' '}
                <span className="font-bold tracking-wide">{transfer.sjNumber}</span>
              </div>
              <div>Jenis Aset: {ASSET_KIND_LABEL[transfer.assetKind]}</div>
              <div>
                Mode Transfer:{' '}
                <span className="font-semibold">
                  {transfer.mode === 'instant' ? 'Pindah Langsung' : '2-Tahap Transit'}
                </span>
              </div>
              <div>Status: {TRANSFER_STATUS_LABEL[transfer.status]}</div>
              <div>Tgl Kirim: {formatDateWib(transfer.createdAt, true)} WIB</div>
              {transfer.receivedAt ? (
                <div>Tgl Terima: {formatDateWib(transfer.receivedAt, true)} WIB</div>
              ) : null}
            </div>
          </div>

          <table className="w-full border-collapse border border-black text-xs tabular-nums">
            <thead>
              <tr className="border-b border-black bg-alora-linen text-left font-bold">
                <th className="border-r border-black px-2 py-1.5">No</th>
                <th className="border-r border-black px-2 py-1.5">QR / SKU</th>
                <th className="border-r border-black px-2 py-1.5">Nama Barang &amp; Rincian</th>
                <th className="border-r border-black px-2 py-1.5 text-right">Jumlah</th>
                <th className="px-2 py-1.5">Rak Tujuan</th>
              </tr>
            </thead>
            <tbody>
              {transfer.items.map((item, idx) => {
                const safeCode = normalizeQrPayload(item.code);
                return (
                  <tr key={`${item.refId}-${idx}`} className="border-b border-black">
                    <td className="border-r border-black px-2 py-1.5">{idx + 1}</td>
                    <td className="border-r border-black px-2 py-1.5">
                      <div className="flex items-center gap-2">
                        <QRCodeSVG
                          value={safeCode}
                          size={28}
                          level="Q"
                          bgColor="#FFFFFF"
                          fgColor="#000000"
                          marginSize={0}
                        />
                        <span className="font-bold tracking-wide">{safeCode}</span>
                      </div>
                    </td>
                    <td className="border-r border-black px-2 py-1.5">
                      <div className="font-semibold">{item.label}</div>
                      {item.unitQrs && item.unitQrs.length > 0 ? (
                        <div className="mt-0.5 text-xs text-[#334155] print:text-black">
                          Polybag QR ({item.unitQrs.length}): {item.unitQrs.slice(0, 4).join(', ')}
                          {item.unitQrs.length > 4 ? ` (+${item.unitQrs.length - 4} lainnya)` : ''}
                        </div>
                      ) : null}
                    </td>
                    <td className="border-r border-black px-2 py-1.5 text-right font-bold">
                      {formatQty(item.qty)} {item.unit}
                    </td>
                    <td className="px-2 py-1.5 font-semibold tracking-wide">
                      {item.targetRackLocation || '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-alora-linen font-bold">
                <td colSpan={3} className="border-r border-black px-2 py-1.5 text-right">
                  TOTAL ({transfer.items.length} ITEM)
                </td>
                <td className="border-r border-black px-2 py-1.5 text-right">
                  {formatQty(totalQty)} {primaryUnit}
                </td>
                <td className="px-2 py-1.5 font-normal">
                  Catatan: {transfer.notes || '-'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : null}
    </PrintA4Modal>
  );
};
