import React from 'react';
import { AloraSelect, HorizontalScrollSlider, MarqueeTextInput, NumericInput } from '../../components/shared';
import type { InventoryCategory } from '../../types';
import type { StorageQuotaSnapshot } from '../../utils/storageQuota';
import { InventorySamplePhotoField } from './InventorySamplePhotoField';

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
  'min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none';

interface AddInventoryItemFieldsProps {
  isEditMode?: boolean;
  showFinancials?: boolean;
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
  photoUrl: string;
  onChangePhotoUrl: (v: string) => void;
  supplierName?: string;
  onChangeSupplierName?: (v: string) => void;
  storageQuota: StorageQuotaSnapshot;
  storageQuotaExceeded: boolean;
}

export const AddInventoryItemFields: React.FC<AddInventoryItemFieldsProps> = ({
  isEditMode = false,
  showFinancials = true,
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
  photoUrl,
  onChangePhotoUrl,
  supplierName = '',
  onChangeSupplierName,
  storageQuota,
  storageQuotaExceeded,
}) => {
  return (
    <div className="space-y-3.5">
      {isEditMode ? (
        <div className="rounded-xl border border-alora-border bg-alora-linen px-3.5 py-2.5 text-xs text-[#334155]">
          Edit master hanya mengubah identitas barang, stok minimum
          {showFinancials ? ', harga acuan,' : ''} dan foto sampel. Jumlah stok fisik tidak berubah dari form ini.
        </div>
      ) : (
        <div>
          <span className="mb-1.5 block text-xs font-semibold text-[#334155]">
            Pilihan Cepat Komponen Pabrik:
          </span>
          <HorizontalScrollSlider
            ariaLabel="Pilihan cepat komponen pabrik"
            fadeBg="white"
            className="w-full max-w-full"
            trackClassName="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto pb-0.5"
          >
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
                className="inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-xs font-semibold text-[#14171A] hover:border-alora-navy hover:bg-white sm:min-h-10"
              >
                {p.name}
              </button>
            ))}
          </HorizontalScrollSlider>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="inv-sku-code" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
            Kode Barang
          </label>
          <input
            id="inv-sku-code"
            name="skuCode"
            type="text"
            autoComplete="off"
            value={skuCode}
            onChange={(e) => onChangeSkuCode(e.target.value.toUpperCase())}
            placeholder="ACC-BNG-01"
            className={`${INPUT_CLS} font-mono uppercase`}
          />
        </div>
        <div>
          <label
            htmlFor="inv-item-category"
            className="mb-1.5 block text-xs font-semibold text-[#14171A]"
          >
            Kategori
          </label>
          <AloraSelect
            id="inv-item-category"
            value={category}
            onChange={(e) => onChangeCategory(e.target.value as InventoryCategory)}
            aria-label="Kategori Barang"
            className="w-full min-w-0 font-medium"
          >
            <option value="aksesoris">Aksesoris Garmen</option>
            <option value="kemasan">Label, Hangtag &amp; Kemasan</option>
            <option value="sparepart">Sparepart Mesin Jahit</option>
          </AloraSelect>
        </div>
      </div>

      <p
        data-testid="inventory-category-guide"
        className="rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs leading-relaxed text-[#334155]"
      >
        <span className="font-semibold text-alora-navy">Panduan kategori. </span>
        Aksesoris: kancing, resleting, benang, karet, kain keras, size label • Kemasan: hangtag, woven label, polybag, karung • Sparepart: jarum, oli, sekoci, pisau potong (bukan ATK).
      </p>

      <div>
        <label htmlFor="inv-item-name" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
          Nama Barang
        </label>
        <MarqueeTextInput
          id="inv-item-name"
          name="inventoryItemName"
          type="text"
          autoComplete="off"
          value={itemName}
          onChange={(e) => onChangeItemName(e.target.value)}
          placeholder="Contoh: Woven Label Alora Garment"
          className={INPUT_CLS}
        />
      </div>

      <div className={`grid grid-cols-1 gap-3 ${showFinancials ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
        <div>
          <label
            htmlFor="inv-item-unit"
            className="mb-1.5 block text-xs font-semibold text-[#14171A]"
          >
            Satuan Hitung
          </label>
          <MarqueeTextInput
            id="inv-item-unit"
            name="inventoryUnit"
            type="text"
            autoComplete="off"
            value={unit}
            onChange={(e) => onChangeUnit(e.target.value)}
            placeholder="pcs / cones / set"
            className={`${INPUT_CLS} font-sans`}
          />
        </div>
        <div>
          <label
            htmlFor="inv-min-stock"
            className="mb-1.5 block text-xs font-semibold text-[#14171A]"
          >
            Batas Stok Minimum
          </label>
          <NumericInput
            id="inv-min-stock"
            name="minStock"
            allowDecimal
            maxDecimals={2}
            min={0}
            ariaLabel="Batas Stok Minimum"
            value={minStock}
            onChange={onChangeMinStock}
            inputClassName="rounded-xl bg-white text-xs font-semibold text-[#14171A]"
          />
        </div>
        {showFinancials ? (
          <div>
            <label
              htmlFor="inv-unit-price"
              className="mb-1.5 block text-xs font-semibold text-[#14171A]"
            >
              Harga Beli / Satuan (Rp)
            </label>
            <NumericInput
              id="inv-unit-price"
              name="unitPriceRp"
              min={0}
              formatThousands
              placeholder="0"
              ariaLabel="Harga Beli per Satuan Rp"
              value={unitPriceRp}
              onChange={onChangeUnitPriceRp}
              inputClassName="rounded-xl bg-white text-xs font-semibold text-[#14171A]"
            />
          </div>
        ) : null}
      </div>

      <div>
        <label htmlFor="inv-supplier-name" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
          Nama Supplier (Opsional)
        </label>
        <MarqueeTextInput
          id="inv-supplier-name"
          name="supplierName"
          type="text"
          autoComplete="off"
          value={supplierName}
          onChange={(e) => onChangeSupplierName?.(e.target.value)}
          placeholder="cth: Toko Benang Jaya"
          className={INPUT_CLS}
        />
      </div>

      <InventorySamplePhotoField
        photoUrl={photoUrl}
        onChangePhotoUrl={onChangePhotoUrl}
        category={category}
        skuCode={skuCode}
        itemName={itemName}
        storageQuota={storageQuota}
        storageQuotaExceeded={storageQuotaExceeded}
      />
    </div>
  );
};
