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

export function getSpkAccessoryReturnAllowance(
  inventoryTransactions: readonly InventoryTransaction[],
  spkId: string,
  itemId: string
): SpkAccessoryReturnAllowance {
  let issuedQty = 0;
  let returnedQty = 0;
  let issuedCostRp = 0;
  let returnedCostRp = 0;

  for (const tx of inventoryTransactions) {
    if (tx.spkId !== spkId || tx.itemId !== itemId) continue;
    if (tx.txType === 'out' && tx.allocationTarget === 'spk') {
      issuedQty += tx.qty;
      issuedCostRp += tx.qty * tx.unitPriceRp;
    } else if (tx.txType === 'return_from_spk') {
      returnedQty += tx.qty;
      returnedCostRp += tx.qty * tx.unitPriceRp;
    }
  }

  const netIssuedQty = Math.max(0, issuedQty - returnedQty);
  const netIssuedCostRp = Math.max(0, issuedCostRp - returnedCostRp);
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
