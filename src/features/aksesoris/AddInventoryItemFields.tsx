import React from 'react';
import type { InventoryCategory } from '../../types';

const ITEM_PRESETS: Array<{
  sku: string;
  name: string;
  category: InventoryCategory;
  unit: string;
  min: number;
}> = [
  { sku: 'ACC-BNG-NVY', name: 'Benang Jahit Astra Navy 40/2', category: 'aksesoris', unit: 'cones', min: 40 },
  { sku: 'ACC-KNC-14', name: 'Kancing Kemeja Alora 14mm', category: 'aksesoris', unit: 'pcs', min: 500 },
  { sku: 'ACC-ZIP-25', name: 'Resleting Jepang 25cm', category: 'aksesoris', unit: 'pcs', min: 150 },
  { sku: 'KEM-HTG-ALR', name: 'Hangtag Alora Garment', category: 'kemasan', unit: 'pcs', min: 500 },
  { sku: 'KEM-WVN-ALR', name: 'Woven Label Alora', category: 'kemasan', unit: 'pcs', min: 500 },
  { sku: 'SPR-JRM-DB1', name: 'Jarum Mesin DBx1 #11', category: 'sparepart', unit: 'bungkus', min: 10 },
  { sku: 'SPR-MNY-01', name: 'Minyak Mesin Jahit Putih', category: 'sparepart', unit: 'liter', min: 5 },
];

const INPUT_CLS =
  'min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:bg-white focus:outline-none';

interface AddInventoryItemFieldsProps {
  skuCode: string;
  onChangeSkuCode: (v: string) => void;
  itemName: string;
  onChangeItemName: (v: string) => void;
  category: InventoryCategory;
  onChangeCategory: (v: InventoryCategory) => void;
  unit: string;
  onChangeUnit: (v: string) => void;
  minStock: number;
  onChangeMinStock: (v: number) => void;
  unitPriceRp: number;
  onChangeUnitPriceRp: (v: number) => void;
}

export const AddInventoryItemFields: React.FC<AddInventoryItemFieldsProps> = ({
  skuCode,
  onChangeSkuCode,
  itemName,
  onChangeItemName,
  category,
  onChangeCategory,
  unit,
  onChangeUnit,
  minStock,
  onChangeMinStock,
  unitPriceRp,
  onChangeUnitPriceRp,
}) => {
  return (
    <div className="space-y-3.5">
      <div>
        <span className="mb-1.5 block text-xs font-semibold text-[#334155]">
          Pilihan Cepat Komponen Pabrik:
        </span>
        <div className="flex flex-wrap gap-1.5">
          {ITEM_PRESETS.map((p) => (
            <button
              key={p.sku}
              type="button"
              onClick={() => {
                onChangeSkuCode(p.sku);
                onChangeItemName(p.name);
                onChangeCategory(p.category);
                onChangeUnit(p.unit);
                onChangeMinStock(p.min);
              }}
              className="rounded-lg border border-alora-border-strong bg-alora-linen px-2.5 py-1 text-[11px] font-semibold text-[#14171A] hover:border-alora-navy hover:bg-white"
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
            Kode Barang
          </label>
          <input
            type="text"
            value={skuCode}
            onChange={(e) => onChangeSkuCode(e.target.value.toUpperCase())}
            placeholder="ACC-BNG-01"
            className={`${INPUT_CLS} font-mono uppercase`}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
            Kategori
          </label>
          <select
            value={category}
            onChange={(e) => onChangeCategory(e.target.value as InventoryCategory)}
            className={`${INPUT_CLS} appearance-none min-w-0 pr-9 font-medium`}
          >
            <option value="aksesoris">Aksesoris Garmen</option>
            <option value="kemasan">Label, Hangtag &amp; Kemasan</option>
            <option value="sparepart">Sparepart Mesin Jahit</option>
          </select>
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
          Nama Barang
        </label>
        <input
          type="text"
          value={itemName}
          onChange={(e) => onChangeItemName(e.target.value)}
          placeholder="Contoh: Woven Label Alora Garment"
          className={INPUT_CLS}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
            Satuan Hitung
          </label>
          <input
            type="text"
            value={unit}
            onChange={(e) => onChangeUnit(e.target.value)}
            placeholder="pcs / cones / set"
            className={`${INPUT_CLS} font-mono`}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
            Batas Stok Minimum
          </label>
          <input
            type="number"
            min={0}
            value={minStock}
            onChange={(e) => onChangeMinStock(Math.max(0, Number(e.target.value)))}
            className={`${INPUT_CLS} font-mono font-semibold tabular-nums`}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#14171A]">
            Harga Beli / Satuan (Rp)
          </label>
          <input
            type="number"
            min={0}
            placeholder="0"
            value={unitPriceRp || ''}
            onChange={(e) => onChangeUnitPriceRp(Math.max(0, Number(e.target.value)))}
            className={`${INPUT_CLS} font-mono font-semibold tabular-nums`}
          />
        </div>
      </div>
    </div>
  );
};
