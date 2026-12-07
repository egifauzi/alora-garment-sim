import React, { useId, useMemo } from 'react';
import {
  AloraSelect,
  type AloraSelectOption,
  EntityThumbnail,
  getInventoryCategoryIconUri,
  NumericInput,
} from '../../components/shared';
import type {
  FabricMotif,
  InventoryAllocationTarget,
  InventoryItem,
  InventoryTxType,
  MasterModel,
  ProductionSpk,
  SpkMotifItem,
} from '../../types';
import { formatQty } from '../../utils/formatters';

const INPUT_CLS =
  'min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none';

interface InventoryTxFormFieldsProps {
  txType: InventoryTxType;
  item: InventoryItem;
  activeSpks: ProductionSpk[];
  modelMap: Map<string, MasterModel>;
  spkMotifs?: SpkMotifItem[];
  fabricMotifs?: FabricMotif[];
  qty: number;
  onChangeQty: (v: number) => void;
  inUnitPriceInput: string;
  onChangeInUnitPriceInput: (v: string) => void;
  allocationTarget: InventoryAllocationTarget;
  onChangeAllocationTarget: (v: InventoryAllocationTarget) => void;
  spkId: string;
  onChangeSpkId: (v: string) => void;
  notes: string;
  onChangeNotes: (v: string) => void;
  opnameDelta: number;
}

export const InventoryTxFormFields: React.FC<InventoryTxFormFieldsProps> = ({
  txType,
  item,
  activeSpks,
  modelMap,
  spkMotifs,
  fabricMotifs,
  qty,
  onChangeQty,
  inUnitPriceInput,
  onChangeInUnitPriceInput,
  allocationTarget,
  onChangeAllocationTarget,
  spkId,
  onChangeSpkId,
  notes,
  onChangeNotes,
  opnameDelta,
}) => {
  const allocationLabelId = useId();
  const motifMap = useMemo(
    () => new Map((fabricMotifs ?? []).map((m) => [m.id, m])),
    [fabricMotifs]
  );

  const spkSelectOptions = useMemo<AloraSelectOption[]>(() => {
    const eligibleSpks =
      txType === 'out'
        ? activeSpks.filter((spk) => spk.status !== 'cancelled')
        : activeSpks;
    return [
      { value: '', label: '-- Pilih SPK Produksi --' },
      ...eligibleSpks.map((spk) => {
        const mdl = modelMap.get(spk.modelId);
        const firstSm =
          (spkMotifs ?? []).find((sm) => sm.spkId === spk.id && motifMap.get(sm.motifId)?.photoUrl) ??
          (spkMotifs ?? []).find((sm) => sm.spkId === spk.id);
        const firstMotif = firstSm ? motifMap.get(firstSm.motifId) : undefined;
        return {
          value: spk.id,
          label: `${spk.spkCode} — ${mdl?.modelName ?? spk.modelId}`,
          thumbnailSrc: mdl?.samplePhotoUrl || firstMotif?.photoUrl,
          thumbnailAlt: mdl?.modelName ?? firstMotif?.motifName ?? spk.spkCode,
          thumbnailColorHint: mdl?.category || firstMotif?.colorVariant,
          thumbnailInitials: mdl?.modelCode ?? firstMotif?.motifCode ?? spk.spkCode,
          showThumbnail: true,
        };
      }),
    ];
  }, [txType, activeSpks, modelMap, spkMotifs, motifMap]);

  return (
    <>
      <div className="flex items-center gap-3 rounded-xl border border-alora-border bg-alora-linen px-4 py-3">
        <EntityThumbnail
          src={item.photoUrl}
          fallbackSrc={getInventoryCategoryIconUri(item.category)}
          alt={item.name}
          fallbackCode={item.skuCode}
          size="md"
        />
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-sm font-bold text-[#14171A]">
            {item.name}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums text-[#334155]">
            <span className="font-mono">{item.skuCode}</span>
            <span>
              Stok Sistem:{' '}
              <strong className="text-[#14171A]">
                {formatQty(item.currentStock, item.unit)}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {txType === 'out' ? (
        <div>
          <div id={allocationLabelId} className="mb-1.5 block font-semibold text-[#14171A]">
            Tujuan Pemakaian Barang
          </div>
          <div
            role="group"
            aria-labelledby={allocationLabelId}
            className="grid grid-cols-2 gap-2.5"
          >
            <button
              type="button"
              onClick={() => onChangeAllocationTarget('spk')}
              className={`min-h-11 rounded-xl border px-3 py-2 text-left font-semibold transition ${
                allocationTarget === 'spk'
                  ? 'border-alora-navy bg-alora-navy text-white'
                  : 'border-alora-border-strong bg-alora-linen text-[#334155]'
              }`}
            >
              Alokasi Seri SPK
            </button>
            <button
              type="button"
              onClick={() => onChangeAllocationTarget('umum')}
              className={`min-h-11 rounded-xl border px-3 py-2 text-left font-semibold transition ${
                allocationTarget === 'umum'
                  ? 'border-alora-navy bg-alora-navy text-white'
                  : 'border-alora-border-strong bg-alora-linen text-[#334155]'
              }`}
            >
              Umum / Lantai Jahit
            </button>
          </div>
        </div>
      ) : null}

      {txType === 'return_from_spk' ||
      (txType === 'out' && allocationTarget === 'spk') ? (
        <div>
          <label htmlFor="inv-tx-spk" className="mb-1.5 block font-semibold text-[#14171A]">
            Pilih Seri SPK Produksi
          </label>
          <AloraSelect
            id="inv-tx-spk"
            value={spkId}
            onChange={(e) => onChangeSpkId(e.target.value)}
            options={spkSelectOptions}
            showSelectedThumbnail
            aria-label="Pilih Seri SPK Produksi"
            className="w-full min-w-0 font-medium"
          />
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="inv-tx-qty" className="mb-1.5 block font-semibold text-[#14171A]">
            {txType === 'opname'
              ? `Stok Fisik Aktual (${item.unit})`
              : `Jumlah (${item.unit})`}
          </label>
          <NumericInput
            id="inv-tx-qty"
            name="mutationQty"
            showStepper
            min={txType === 'opname' ? 0 : 1}
            max={txType === 'out' ? item.currentStock : undefined}
            ariaLabel={txType === 'opname' ? 'Stok Fisik Aktual' : 'Jumlah Mutasi'}
            value={qty}
            onChange={onChangeQty}
            inputClassName="rounded-xl bg-white px-2 text-xs font-bold text-[#14171A]"
          />
        </div>

        {txType === 'in' ? (
          <div>
            <label htmlFor="inv-tx-unit-price" className="mb-1.5 block font-semibold text-[#14171A]">
              Harga Beli Satuan Baru Rp (Opsional)
            </label>
            <NumericInput
              id="inv-tx-unit-price"
              name="inUnitPriceRp"
              allowEmpty
              min={0}
              formatThousands
              ariaLabel="Harga Beli Satuan Baru Rp"
              value={inUnitPriceInput === '' ? null : Number(inUnitPriceInput)}
              onChange={(next) => onChangeInUnitPriceInput(String(next))}
              onChangeNullable={(next) =>
                onChangeInUnitPriceInput(next === null ? '' : String(next))
              }
              placeholder="Kosongkan jika tetap"
              inputClassName="rounded-xl bg-white text-xs text-[#14171A]"
            />
          </div>
        ) : null}

        {txType === 'opname' ? (
          <div className="flex flex-col justify-end rounded-xl border border-alora-border bg-alora-linen px-3 py-2 tabular-nums">
            <span className="text-xs text-[#334155]">Selisih Hitung:</span>
            <span
              className={`text-sm font-bold tabular-nums ${
                opnameDelta < 0
                  ? 'text-alora-danger'
                  : opnameDelta > 0
                  ? 'text-alora-success'
                  : 'text-[#14171A]'
              }`}
            >
              {opnameDelta > 0 ? `+${opnameDelta}` : opnameDelta} {item.unit}
            </span>
          </div>
        ) : null}
      </div>

      <div>
        <label htmlFor="inv-tx-notes" className="mb-1.5 block font-semibold text-[#14171A]">
          Catatan Mutasi
        </label>
        <input
          id="inv-tx-notes"
          name="mutationNotes"
          type="text"
          autoComplete="off"
          value={notes}
          onChange={(e) => onChangeNotes(e.target.value)}
          placeholder="Contoh: Nota beli #812 / Sisa kancing SPK / Hitung rak..."
          className={INPUT_CLS}
        />
      </div>
    </>
  );
};
