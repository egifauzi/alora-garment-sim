import { useMemo } from 'react';
import {
  buildWarehouseDirectoryItems,
  collectDirectoryFilterOptions,
  type DirectoryCategory,
} from '../../domain/warehouseDirectoryEngine';
import { useAloraStore } from '../../store/useAloraStore';
import { computeWarehouseDirectoryCounts, type DirectoryCountSummary } from './warehouseDirectoryCounts';

interface UseWarehouseDirectoryDataArgs {
  multiWh: boolean;
  includeFinancials: boolean;
  allowedIds: readonly string[] | null;
  warehouseId: string;
  category: DirectoryCategory;
}

export function useWarehouseDirectoryData({
  multiWh, includeFinancials, allowedIds, warehouseId, category,
}: UseWarehouseDirectoryDataArgs) {
  const {
    fabricTypes, fabricMotifs, fabricRolls, remnantPermakStocks, fgBatches,
    fgUnits, inventoryItems, inventoryTransactions, models, spks, spkMotifs, warehouses,
  } = useAloraStore();

  const scopedToWarehouse = multiWh && warehouseId !== 'all';

  const baseItems = useMemo(
    () =>
      buildWarehouseDirectoryItems({
        fabricTypes, fabricMotifs, fabricRolls, remnantPermakStocks, fgBatches,
        fgUnits, inventoryItems, inventoryTransactions, models, spks, spkMotifs,
        warehouses: multiWh ? warehouses : undefined, includeFinancials,
        allowedWarehouseIds: multiWh ? allowedIds : null,
      }),
    [
      fabricTypes, fabricMotifs, fabricRolls, remnantPermakStocks, fgBatches,
      fgUnits, inventoryItems, inventoryTransactions, models, spks, spkMotifs,
      warehouses, multiWh, includeFinancials, allowedIds,
    ],
  );

  const items = useMemo(
    () =>
      scopedToWarehouse
        ? buildWarehouseDirectoryItems({
            fabricTypes, fabricMotifs, fabricRolls, remnantPermakStocks, fgBatches,
            fgUnits, inventoryItems, inventoryTransactions, models, spks, spkMotifs,
            warehouses, includeFinancials, allowedWarehouseIds: allowedIds,
            selectedWarehouseId: warehouseId,
          })
        : baseItems,
    [
      scopedToWarehouse, baseItems, warehouseId, fabricTypes, fabricMotifs, fabricRolls,
      remnantPermakStocks, fgBatches, fgUnits, inventoryItems, inventoryTransactions, models,
      spks, spkMotifs, warehouses, includeFinancials, allowedIds,
    ],
  );

  const scopeParams = useMemo(() => ({ multiWh, warehouseId, category }), [multiWh, warehouseId, category]);
  const counts: DirectoryCountSummary = useMemo(
    () => computeWarehouseDirectoryCounts(items, scopeParams),
    [items, scopeParams],
  );
  const chipCounts: DirectoryCountSummary = useMemo(
    () => (scopedToWarehouse ? computeWarehouseDirectoryCounts(baseItems, { multiWh, warehouseId: 'all', category }) : counts),
    [scopedToWarehouse, baseItems, multiWh, category, counts],
  );
  const filterOptions = useMemo(() => collectDirectoryFilterOptions(items, scopeParams), [items, scopeParams]);

  return { items, counts, chipCounts, filterOptions };
}
