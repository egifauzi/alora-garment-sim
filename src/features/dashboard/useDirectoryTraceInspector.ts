import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ThermalLabelItem } from '../../components/shared';
import type { WarehouseDirectoryItem } from '../../domain/warehouseDirectoryEngine';
import {
  resolveQrToTraceTarget,
  resolveWarehouseTraceDetail,
  type ResolveWarehouseTraceParams,
  type TraceTarget,
  type WarehouseTraceDetail,
} from '../../domain/warehouseTraceResolver';
import { useAloraStore } from '../../store/useAloraStore';
import { hasRoleCapability, normalizeQrPayload } from '../../utils/formatters';
import { buildTraceThermalItems } from './traceThermalHelpers';

export interface DirectoryQrNotice {
  ok: boolean;
  text: string;
}

export interface DirectoryTraceInspector {
  detail: WarehouseTraceDetail | null;
  backLabel?: string;
  canGoBack: boolean;
  canPrintLabels: boolean;
  printItems: ThermalLabelItem[] | null;
  companyName: string;
  qrNotice: DirectoryQrNotice | null;
  dismissQrNotice: () => void;
  openItem: (item: WarehouseDirectoryItem) => void;
  drill: (target: TraceTarget) => void;
  back: () => void;
  close: () => void;
  scanQr: (rawCode: string) => void;
  printQr: (unitQr?: string) => void;
  closePrint: () => void;
}

export function useDirectoryTraceInspector(
  multiWh: boolean,
  includeFinancials: boolean,
  allowedWarehouseIds: readonly string[] | null,
): DirectoryTraceInspector {
  const store = useAloraStore();
  const {
    fabricTypes, fabricMotifs, fabricRolls, remnantPermakStocks, fgBatches, fgUnits, outboundLogs,
    customerReturns, suratJalanReturs, warehouseTransfers, inventoryItems, inventoryTransactions,
    models, spks, spkMotifs, warehouses, companySettings, currentUser,
  } = store;
  const [stack, setStack] = useState<TraceTarget[]>([]);
  const [printItems, setPrintItems] = useState<ThermalLabelItem[] | null>(null);
  const [qrNotice, setQrNotice] = useState<DirectoryQrNotice | null>(null);

  const params = useMemo<ResolveWarehouseTraceParams>(
    () => ({
      fabricTypes, fabricMotifs, fabricRolls, remnantPermakStocks, fgBatches, fgUnits, outboundLogs,
      customerReturns, suratJalanReturs, warehouseTransfers, inventoryItems, inventoryTransactions,
      models, spks, spkMotifs, warehouses, includeWarehouseMeta: multiWh,
      allowedWarehouseIds: multiWh ? allowedWarehouseIds : null, includeFinancials,
    }),
    [
      fabricTypes, fabricMotifs, fabricRolls, remnantPermakStocks, fgBatches, fgUnits, outboundLogs,
      customerReturns, suratJalanReturs, warehouseTransfers, inventoryItems, inventoryTransactions,
      models, spks, spkMotifs, warehouses, multiWh, allowedWarehouseIds, includeFinancials,
    ],
  );

  const top = stack[stack.length - 1];
  const previous = stack.length > 1 ? stack[stack.length - 2] : undefined;
  const detail = useMemo(() => (top ? resolveWarehouseTraceDetail(top, params) : null), [top, params]);
  const previousDetail = useMemo(
    () => (previous ? resolveWarehouseTraceDetail(previous, params) : null),
    [previous, params],
  );

  useEffect(() => {
    if (top && detail === null) setStack([]);
  }, [top, detail]);

  const userId = currentUser?.id;
  const userRole = currentUser?.role;
  useEffect(() => {
    setStack([]);
    setPrintItems(null);
    setQrNotice(null);
  }, [userId, userRole]);

  const openItem = useCallback((item: WarehouseDirectoryItem) => {
    setStack([{ kind: item.entityKind, id: item.entityId }]);
  }, []);
  const drill = useCallback((target: TraceTarget) => setStack((prev) => [...prev, target]), []);
  const back = useCallback(() => setStack((prev) => prev.slice(0, -1)), []);
  const close = useCallback(() => setStack([]), []);

  const scanQr = useCallback(
    (rawCode: string) => {
      const clean = normalizeQrPayload(rawCode);
      const target = resolveQrToTraceTarget(rawCode, params);
      const resolved = target ? resolveWarehouseTraceDetail(target, params) : null;
      if (target && resolved) {
        setStack([target]);
        setQrNotice({ ok: true, text: `Kode QR "${clean}" cocok dengan ${resolved.name} (${resolved.categoryLabel}).` });
      } else {
        setQrNotice({ ok: false, text: `Kode QR "${clean}" tidak ditemukan di direktori persediaan.` });
      }
    },
    [params],
  );

  const canPrintLabels = hasRoleCapability(currentUser, 'owner') || hasRoleCapability(currentUser, 'admin_gudang');

  const printQr = useCallback(
    (unitQr?: string) => {
      if (!canPrintLabels || !detail || (detail.kind !== 'roll' && detail.kind !== 'fg_batch')) return;
      const items = buildTraceThermalItems(
        detail,
        { fabricRolls, fabricMotifs, fabricTypes, fgBatches, fgUnits, spks, models, warehouses, multiWh },
        unitQr,
      );
      if (items.length > 0) setPrintItems(items);
    },
    [canPrintLabels, detail, fabricRolls, fabricMotifs, fabricTypes, fgBatches, fgUnits, spks, models, warehouses, multiWh],
  );

  return {
    detail,
    backLabel: previousDetail?.name,
    canGoBack: stack.length > 1,
    canPrintLabels,
    printItems,
    companyName: companySettings.companyName,
    qrNotice,
    dismissQrNotice: () => setQrNotice(null),
    openItem, drill, back, close, scanQr, printQr,
    closePrint: () => setPrintItems(null),
  };
}
