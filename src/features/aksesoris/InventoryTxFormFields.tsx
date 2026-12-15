import React, { useId, useMemo } from 'react';
import {
  AloraSelect,
  type AloraSelectOption,
  AtelierChoiceCard,
  EntityThumbnail,
  getInventoryCategoryIconUri,
  MarqueeTextInput,
  NumericInput,
  StatusBadge,
} from '../../components/shared';
import {
  getSpkAccessoryReturnAllowance,
  isSpkEligibleForAccessoryMutation,
  type SpkAccessoryReturnAllowance,
} from '../../domain/inventoryReturnAllowance';
import type {
  FabricMotif,
  InventoryAllocationTarget,
  InventoryItem,
  InventoryTransaction,
  InventoryTxType,
  MasterModel,
  ProductionSpk,
  SpkMotifItem,
  UserProfile,
} from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';

const INPUT_CLS =
  'min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none';

interface InventoryTxFormFieldsProps {
  txType: InventoryTxType;
  item: InventoryItem;
  activeSpks: ProductionSpk[];
  inventoryTransactions?: readonly InventoryTransaction[];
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
  showFinancials?: boolean;
}

export const InventoryTxFormFields: React.FC<InventoryTxFormFieldsProps> = ({
  txType,
  item,
  activeSpks,
  inventoryTransactions,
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
  showFinancials = true,
}) => {
  const allocationLabelId = useId();
  const motifMap = useMemo(
    () => new Map((fabricMotifs ?? []).map((m) => [m.id, m])),
    [fabricMotifs]
  );

  const returnAllowanceMap = useMemo(() => {
    const map = new Map<string, SpkAccessoryReturnAllowance>();
    if (txType !== 'return_from_spk' || inventoryTransactions === undefined) return map;
    for (const spk of activeSpks) {
      if (!isSpkEligibleForAccessoryMutation(spk)) continue;
      map.set(spk.id, getSpkAccessoryReturnAllowance(inventoryTransactions, spk.id, item.id));
    }
    return map;
  }, [txType, inventoryTransactions, activeSpks, item.id]);

  const { spkSelectOptions, returnEligibleCount } = useMemo(() => {
    const isReturnScoped = txType === 'return_from_spk' && inventoryTransactions !== undefined;
    const eligibleSpks = isReturnScoped
      ? activeSpks.filter(
          (spk) =>
            isSpkEligibleForAccessoryMutation(spk) &&
            (returnAllowanceMap.get(spk.id)?.netIssuedQty ?? 0) > 0
        )
      : txType === 'out'
      ? activeSpks.filter((spk) => isSpkEligibleForAccessoryMutation(spk))
      : activeSpks;

    const options: AloraSelectOption[] = [
      { value: '', label: '-- Pilih SPK Produksi --' },
      ...eligibleSpks.map((spk) => {
        const mdl = modelMap.get(spk.modelId);
        const firstSm =
          (spkMotifs ?? []).find((sm) => sm.spkId === spk.id && motifMap.get(sm.motifId)?.photoUrl) ??
          (spkMotifs ?? []).find((sm) => sm.spkId === spk.id);
        const firstMotif = firstSm ? motifMap.get(firstSm.motifId) : undefined;
        const allowance = isReturnScoped ? returnAllowanceMap.get(spk.id) : undefined;
        const baseLabel = `${spk.spkCode} • ${mdl?.modelName ?? spk.modelId}`;
        return {
          value: spk.id,
          label: allowance
            ? `${baseLabel} (Terpakai di SPK: ${formatQty(allowance.netIssuedQty, item.unit)})`
            : baseLabel,
          thumbnailSrc: mdl?.samplePhotoUrl || firstMotif?.photoUrl,
          thumbnailAlt: mdl?.modelName ?? firstMotif?.motifName ?? spk.spkCode,
          thumbnailColorHint: mdl?.category || firstMotif?.colorVariant,
          thumbnailInitials: mdl?.modelCode ?? firstMotif?.motifCode ?? spk.spkCode,
          showThumbnail: true,
        };
      }),
    ];
    return { spkSelectOptions: options, returnEligibleCount: eligibleSpks.length };
  }, [txType, inventoryTransactions, activeSpks, returnAllowanceMap, modelMap, spkMotifs, motifMap, item.unit]);

  const selectedAllowance = useMemo(() => {
    if (txType !== 'return_from_spk' || inventoryTransactions === undefined || !spkId) return null;
    return returnAllowanceMap.get(spkId) ?? getSpkAccessoryReturnAllowance(inventoryTransactions, spkId, item.id);
  }, [txType, inventoryTransactions, spkId, returnAllowanceMap, item.id]);

  const qtyMax =
    txType === 'out'
      ? item.currentStock
      : txType === 'return_from_spk' && selectedAllowance
      ? selectedAllowance.netIssuedQty
      : undefined;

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
          <div className="truncate font-display text-sm font-bold text-[#14171A]">{item.name}</div>
          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums text-[#334155]">
            <span className="font-mono">{item.skuCode}</span>
            <span>
              Stok Sistem:{' '}
              <strong className="text-[#14171A]">{formatQty(item.currentStock, item.unit)}</strong>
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
            role="radiogroup"
            aria-labelledby={allocationLabelId}
            className="alora-choice-group grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            <AtelierChoiceCard
              mode="radio"
              selected={allocationTarget === 'spk'}
              onSelect={() => onChangeAllocationTarget('spk')}
              label="Alokasi Seri SPK"
              className="w-full"
            />
            <AtelierChoiceCard
              mode="radio"
              selected={allocationTarget === 'umum'}
              onSelect={() => onChangeAllocationTarget('umum')}
              label="Umum / Lantai Jahit"
              className="w-full"
            />
          </div>
        </div>
      ) : null}

      {txType === 'return_from_spk' || (txType === 'out' && allocationTarget === 'spk') ? (
        <div>
          <label htmlFor="inv-tx-spk" className="mb-1.5 block font-semibold text-[#14171A]">
            Pilih Seri SPK Produksi
          </label>
          <AloraSelect
            id="inv-tx-spk"
            value={spkId}
            onChange={(e) => onChangeSpkId(e.target.value)}
            options={spkSelectOptions}
            searchable
            searchPlaceholder="Cari kode SPK atau model..."
            showSelectedThumbnail
            aria-label="Pilih Seri SPK Produksi"
            className="w-full min-w-0 font-medium"
          />
          {txType === 'return_from_spk' && inventoryTransactions !== undefined && returnEligibleCount === 0 ? (
            <p className="mt-1.5 text-xs font-medium text-alora-warning-ink">
              Belum ada SPK aktif yang memakai barang ini.
            </p>
          ) : null}
          {selectedAllowance && selectedAllowance.netIssuedQty > 0 ? (
            <p className="mt-1.5 text-xs tabular-nums text-[#334155]">
              Batas maksimal retur SPK ini: <strong>{formatQty(selectedAllowance.netIssuedQty, item.unit)}</strong>.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="inv-tx-qty" className="mb-1.5 block font-semibold text-[#14171A]">
            {txType === 'opname' ? `Stok Fisik Aktual (${item.unit})` : `Jumlah (${item.unit})`}
          </label>
          <NumericInput
            id="inv-tx-qty"
            name="mutationQty"
            showStepper
            min={txType === 'opname' ? 0 : 1}
            max={qtyMax}
            ariaLabel={txType === 'opname' ? 'Stok Fisik Aktual' : 'Jumlah Mutasi'}
            value={qty}
            onChange={onChangeQty}
            inputClassName="rounded-xl bg-white px-2 text-xs font-bold text-[#14171A]"
          />
        </div>

        {txType === 'in' && showFinancials ? (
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
              onChangeNullable={(next) => onChangeInUnitPriceInput(next === null ? '' : String(next))}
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
        <MarqueeTextInput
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

interface InventorySetPriceFieldsProps {
  item: InventoryItem;
  currentUser: UserProfile | null;
  unitPriceInput: string;
  onChangeUnitPriceInput: (v: string) => void;
  reason: string;
  onChangeReason: (v: string) => void;
}

export const InventorySetPriceFields: React.FC<InventorySetPriceFieldsProps> = ({
  item,
  currentUser,
  unitPriceInput,
  onChangeUnitPriceInput,
  reason,
  onChangeReason,
}) => (
  <div className="space-y-4">
    <div className="flex items-center gap-3 rounded-xl border border-alora-border bg-alora-linen px-4 py-3">
      <EntityThumbnail
        src={item.photoUrl}
        fallbackSrc={getInventoryCategoryIconUri(item.category)}
        alt={item.name}
        fallbackCode={item.skuCode}
        size="md"
      />
      <div className="min-w-0 flex-1">
        <div className="truncate font-display text-sm font-bold text-[#14171A]">{item.name}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs tabular-nums text-[#334155]">
          <StatusBadge label={item.skuCode} tone="neutral" size="sm" mono />
          <span>•</span>
          <span>Stok: {formatQty(item.currentStock, item.unit)}</span>
          <span>•</span>
          <span>Saat ini: {formatRp(item.unitPriceRp, currentUser)}/{item.unit}</span>
          {item.unitPriceRp <= 0 ? (
            <StatusBadge label="Menunggu Harga" tone="warning" size="sm" />
          ) : null}
        </div>
      </div>
    </div>

    <div className="rounded-xl border border-alora-border bg-alora-linen px-3.5 py-2.5 text-xs text-[#334155]">
      Harga satuan baru memperbarui nilai persediaan gudang dan melengkapi mutasi SPK barang ini yang belum memiliki harga.
    </div>

    <div>
      <label htmlFor="inv-set-price-rp" className="mb-1.5 block font-semibold text-[#14171A]">
        Harga Satuan Baru (Rp / {item.unit})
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

    <div>
      <label htmlFor="inv-set-price-reason" className="mb-1.5 block font-semibold text-[#14171A]">
        Catatan Harga (Opsional)
      </label>
      <MarqueeTextInput
        id="inv-set-price-reason"
        name="priceReason"
        type="text"
        autoComplete="off"
        value={reason}
        onChange={(e) => onChangeReason(e.target.value)}
        placeholder="Contoh: Harga nota supplier terbaru / konfirmasi pembelian awal..."
        className={INPUT_CLS}
      />
    </div>
  </div>
);
