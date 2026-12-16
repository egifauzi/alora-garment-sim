import type { InventoryTransaction, ProductionSpk } from '../types';

export interface SpkAccessoryReturnAllowance {
  issuedQty: number;
  returnedQty: number;
  netIssuedQty: number;
  issuedCostRp: number;
  returnedCostRp: number;
  netIssuedCostRp: number;
  returnUnitCostRp: number;
}

export function isSpkEligibleForAccessoryMutation(
  spk: ProductionSpk | undefined
): spk is ProductionSpk {
  return Boolean(spk && spk.status !== 'completed' && spk.status !== 'cancelled');
}

const clampDecimalQty = (v: number): number =>
  !Number.isFinite(v) || Math.abs(v) <= 1e-9 ? 0 : Math.round(v * 1e6) / 1e6;

export function getSpkAccessoryReturnAllowance(
  inventoryTransactions: readonly InventoryTransaction[],
  spkId: string,
  itemId: string
): SpkAccessoryReturnAllowance {
  let rawIssuedQty = 0;
  let rawReturnedQty = 0;
  let issuedCostRp = 0;
  let returnedCostRp = 0;

  for (const tx of inventoryTransactions) {
    if (tx.spkId !== spkId || tx.itemId !== itemId) continue;
    if (tx.txType === 'out' && tx.allocationTarget === 'spk') {
      rawIssuedQty += tx.qty;
      issuedCostRp += tx.qty * tx.unitPriceRp;
    } else if (tx.txType === 'return_from_spk') {
      rawReturnedQty += tx.qty;
      returnedCostRp += tx.qty * tx.unitPriceRp;
    }
  }

  const issuedQty = clampDecimalQty(rawIssuedQty);
  const returnedQty = clampDecimalQty(rawReturnedQty);
  const netIssuedQty = clampDecimalQty(Math.max(0, issuedQty - returnedQty));
  const rawNetCostRp = issuedCostRp - returnedCostRp;
  const netIssuedCostRp = Math.abs(rawNetCostRp) <= 1e-6 ? 0 : Math.max(0, rawNetCostRp);
  const returnUnitCostRp = netIssuedQty > 0 ? netIssuedCostRp / netIssuedQty : 0;

  return {
    issuedQty,
    returnedQty,
    netIssuedQty,
    issuedCostRp,
    returnedCostRp,
    netIssuedCostRp,
    returnUnitCostRp,
  };
}
