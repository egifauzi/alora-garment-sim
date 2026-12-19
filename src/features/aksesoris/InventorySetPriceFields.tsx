import React from 'react';
import {
  EntityThumbnail,
  getInventoryCategoryIconUri,
  MarqueeTextInput,
  NumericInput,
  OverflowMarqueeText,
  StatusBadge,
} from '../../components/shared';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type InventoryItem, type UserProfile, type WarehouseSite } from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';
import { AccessoryWarehouseStockChips } from './AccessoryWarehouseStrip';

const INPUT_CLS =
  'min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none';

export interface InventorySetPriceFieldsProps {
  item: InventoryItem;
  currentUser: UserProfile | null;
  warehouses?: readonly WarehouseSite[];
  showWarehouse?: boolean;
  unitPriceInput: string;
  onChangeUnitPriceInput: (v: string) => void;
  reason: string;
  onChangeReason: (v: string) => void;
}

export const InventorySetPriceFields: React.FC<InventorySetPriceFieldsProps> = ({
  item,
  currentUser,
  warehouses,
  showWarehouse,
  unitPriceInput,
  onChangeUnitPriceInput,
  reason,
  onChangeReason,
}) => {
  const optionalStore = useOptionalAloraStore();
  const showWh = showWarehouse ?? (optionalStore ? isMultiWarehouseEnabled(optionalStore.companySettings) : true);
  const isAdjustment = item.unitPriceRp > 0;
  const parsedNewPrice = unitPriceInput.trim() !== '' && Number.isFinite(Number(unitPriceInput))
    ? Math.max(0, Math.round(Number(unitPriceInput)))
    : 0;
  const oldStockValueRp = item.currentStock * item.unitPriceRp;
  const newStockValueRp = item.currentStock * parsedNewPrice;
  const deltaValueRp = newStockValueRp - oldStockValueRp;

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-xl border border-alora-border bg-alora-linen px-4 py-3">
        <EntityThumbnail
          src={item.photoUrl}
          fallbackSrc={getInventoryCategoryIconUri(item.category)}
          alt={item.name}
          fallbackCode={item.skuCode}
          size="md"
        />
        <div className="min-w-0 flex-1">
          <OverflowMarqueeText text={item.name} className="font-display text-sm font-bold text-[#14171A]" />
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs tabular-nums text-alora-muted">
            <StatusBadge label={item.skuCode} tone="neutral" size="sm" />
            <span>•</span>
            <span>Total Stok: {formatQty(item.currentStock, item.unit)}</span>
            <span>•</span>
            <span>Saat ini: {formatRp(item.unitPriceRp, currentUser)}/{item.unit}</span>
            {item.unitPriceRp <= 0 ? (
              <StatusBadge label="Menunggu Harga" tone="warning" size="sm" />
            ) : null}
          </div>
          <AccessoryWarehouseStockChips item={item} warehouses={warehouses} compact />
        </div>
      </div>

      <div className="rounded-xl border border-alora-border bg-alora-linen px-3.5 py-2.5 text-xs text-alora-muted">
        {isAdjustment
          ? (showWh
            ? 'Penyesuaian harga satuan memperbarui nilai persediaan lintas gudang secara serentak sambil menjaga biaya historis SPK tetap konsisten.'
            : 'Penyesuaian harga satuan memperbarui nilai persediaan secara serentak sambil menjaga biaya historis SPK tetap konsisten.')
          : 'Harga satuan baru memperbarui nilai persediaan gudang dan melengkapi mutasi SPK barang ini yang belum memiliki harga.'}
      </div>

      <div>
        <label htmlFor="inv-set-price-rp" className="mb-1.5 block font-semibold text-[#14171A]">
          {isAdjustment
            ? `Harga Satuan Penyesuaian (Rp / ${item.unit})`
            : `Harga Satuan Baru (Rp / ${item.unit})`}
        </label>
        <NumericInput
          id="inv-set-price-rp"
          name="setUnitPriceRp"
          allowEmpty
          min={1}
          formatThousands
          ariaLabel={`Harga satuan baru per ${item.unit} Rp`}
          value={unitPriceInput === '' ? null : Number(unitPriceInput)}
          onChange={(next) => onChangeUnitPriceInput(String(next))}
          onChangeNullable={(next) => onChangeUnitPriceInput(next === null ? '' : String(next))}
          placeholder="Masukkan harga satuan (Rp)"
          inputClassName="rounded-xl bg-white text-xs font-semibold text-[#14171A]"
        />
      </div>

      {parsedNewPrice > 0 ? (
        <div className="rounded-xl border border-alora-border bg-alora-linen p-3 text-xs tabular-nums">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#14171A]">Ringkasan Revaluasi Persediaan</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-alora-border pt-2">
            <span className="text-alora-muted">Nilai Stok Lama → Baru</span>
            <span className="font-bold text-alora-navy">
              {formatRp(oldStockValueRp, currentUser)} → {formatRp(newStockValueRp, currentUser)}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-alora-muted">Perubahan Valuasi Gudang</span>
            <span
              className={`font-semibold ${
                deltaValueRp > 0
                  ? 'text-alora-success-ink'
                  : deltaValueRp < 0
                    ? 'text-alora-danger-ink'
                    : 'text-alora-muted'
              }`}
            >
              {deltaValueRp > 0
                ? `+${formatRp(deltaValueRp, currentUser)}`
                : deltaValueRp < 0
                  ? `-${formatRp(Math.abs(deltaValueRp), currentUser)}`
                  : 'Tetap (Rp 0)'}
            </span>
          </div>
        </div>
      ) : null}

      <div>
        <label htmlFor="inv-set-price-reason" className="mb-1.5 block font-semibold text-[#14171A]">
          Catatan Penyesuaian Harga (Opsional)
        </label>
        <MarqueeTextInput
          id="inv-set-price-reason"
          name="priceReason"
          type="text"
          autoComplete="off"
          value={reason}
          onChange={(e) => onChangeReason(e.target.value)}
          placeholder="Contoh: Kenaikan nota supplier terbaru / konfirmasi pembelian awal..."
          className={INPUT_CLS}
        />
      </div>
    </div>
  );
};
