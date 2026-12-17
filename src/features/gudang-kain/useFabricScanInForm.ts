import { useCallback, useEffect, useRef, useState } from 'react';
import type { ScanInEntryRequest } from './fabricScanInEntryHelpers';
import type { ScanInEntryType, UserProfile, WarehouseSite } from '../../types';
import { resolveDefaultFabricScanInWarehouseId } from './fabricScanSpkHelpers';
import { SCAN_IN_ENTRY_META, resolveScanInDefaultRack } from './fabricScanInEntryHelpers';

export interface UseFabricScanInFormParams {
  warehouseFilter?: string;
  currentUser: UserProfile | null | undefined;
  warehouses: readonly WarehouseSite[];
  allowedWarehouses?: readonly WarehouseSite[];
  entryRequest?: ScanInEntryRequest | null;
  onEntryRequestHandled?: () => void;
}

/** Menjaga jenis penerimaan, lokasi terima, rak tujuan, dan gudang tujuan Scan Masuk tetap serasi. */
export function useFabricScanInForm({
  warehouseFilter, currentUser, warehouses, allowedWarehouses, entryRequest, onEntryRequestHandled,
}: UseFabricScanInFormParams) {
  const [entryType, setEntryType] = useState<ScanInEntryType>('supplier_receipt');
  const [warehouseId, setWarehouseId] = useState(() =>
    resolveDefaultFabricScanInWarehouseId({ warehouseFilter, currentUser, warehouses }),
  );
  const [receivingLocation, setReceivingLocation] = useState(SCAN_IN_ENTRY_META.supplier_receipt.defaultReceivingLocation);
  const [rackTarget, setRackTarget] = useState(() =>
    resolveScanInDefaultRack('supplier_receipt', warehouseId, warehouses),
  );
  const rackIsDefaultRef = useRef(true);
  const entryTypeRef = useRef(entryType);
  entryTypeRef.current = entryType;

  const changeWarehouse = useCallback(
    (nextId: string) => {
      setWarehouseId(nextId);
      if (rackIsDefaultRef.current) {
        setRackTarget(resolveScanInDefaultRack(entryTypeRef.current, nextId, warehouses));
      }
    },
    [warehouses],
  );

  const changeEntryType = useCallback(
    (next: ScanInEntryType, warehouseOverride?: string) => {
      const whId = warehouseOverride ?? warehouseId;
      if (warehouseOverride) setWarehouseId(warehouseOverride);
      entryTypeRef.current = next;
      setEntryType(next);
      setReceivingLocation(SCAN_IN_ENTRY_META[next].defaultReceivingLocation);
      rackIsDefaultRef.current = true;
      setRackTarget(resolveScanInDefaultRack(next, whId, warehouses));
    },
    [warehouseId, warehouses],
  );

  const changeRackTarget = useCallback((value: string) => {
    rackIsDefaultRef.current = false;
    setRackTarget(value);
  }, []);

  useEffect(() => {
    changeWarehouse(resolveDefaultFabricScanInWarehouseId({ warehouseFilter, currentUser, warehouses }));
  }, [warehouseFilter, currentUser?.id, currentUser?.defaultWarehouseId, warehouses, changeWarehouse]);

  const lastRequestSeqRef = useRef(0);
  useEffect(() => {
    if (!entryRequest || entryRequest.seq === lastRequestSeqRef.current) return;
    lastRequestSeqRef.current = entryRequest.seq;
    const wh = entryRequest.warehouseId;
    changeEntryType(entryRequest.entryType, wh && allowedWarehouses?.some((w) => w.id === wh) ? wh : undefined);
    onEntryRequestHandled?.();
  }, [entryRequest, allowedWarehouses, changeEntryType, onEntryRequestHandled]);

  return {
    entryType, warehouseId, receivingLocation, rackTarget,
    changeEntryType, changeWarehouse, changeRackTarget, setReceivingLocation,
  };
}
