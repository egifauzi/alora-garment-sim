import type {
  NavIntent,
  NavTabId,
  UserProfile,
  WarehouseTransferRecord,
} from '../types';
import { hasRoleCapability } from '../utils/formatters';
import type { OperationalInsightCard } from './operationalInsights';
import type { RoleWorkspaceHomeModel } from './roleWorkspaceHelpers';

function buildTargetKey(targetTab: NavTabId, targetIntent?: NavIntent): string {
  return `${targetTab}::${targetIntent?.subTab ?? ''}`;
}

export function buildWarehouseTransitInsight(
  viewer: UserProfile | null,
  allowedTabs: ReadonlySet<NavTabId>,
  warehouseTransfers?: readonly WarehouseTransferRecord[],
): OperationalInsightCard | null {
  if (!warehouseTransfers || warehouseTransfers.length === 0) return null;
  const canGudang = hasRoleCapability(viewer, 'admin_gudang');
  const canAcc = hasRoleCapability(viewer, 'admin_inventory');
  if (!canGudang && !canAcc) return null;

  const pending = warehouseTransfers.filter((tr) => {
    if (tr.status !== 'in_transit') return false;
    return tr.assetKind === 'accessory' ? canAcc : canGudang;
  });
  if (pending.length === 0) return null;

  let targetTab: NavTabId;
  let targetIntent: NavIntent;
  if (pending.some((t) => t.assetKind === 'fabric_roll') && allowedTabs.has('gudang_kain')) {
    targetTab = 'gudang_kain';
    targetIntent = { subTab: 'stok_masuk' };
  } else if (pending.some((t) => t.assetKind === 'fg_batch') && allowedTabs.has('gudang_jadi')) {
    targetTab = 'gudang_jadi';
    targetIntent = { subTab: 'stok_ready' };
  } else if (
    pending.some((t) => t.assetKind === 'accessory') &&
    allowedTabs.has('aksesoris_sparepart')
  ) {
    targetTab = 'aksesoris_sparepart';
    targetIntent = { subTab: 'daftar_barang' };
  } else if (canGudang && allowedTabs.has('gudang_kain')) {
    targetTab = 'gudang_kain';
    targetIntent = { subTab: 'stok_masuk' };
  } else if (canAcc && allowedTabs.has('aksesoris_sparepart')) {
    targetTab = 'aksesoris_sparepart';
    targetIntent = { subTab: 'daftar_barang' };
  } else {
    return null;
  }

  return {
    id: 'ins-transit-gudang',
    severity: 'warning',
    category: 'Transfer Gudang',
    title: 'Kiriman Antar Gudang Menunggu Terima',
    metricBadge: `${pending.length} Kiriman`,
    detail:
      'Terdapat kiriman stok antar lokasi gudang dalam perjalanan yang menunggu konfirmasi penerimaan.',
    actionLabel: 'Terima Kiriman Gudang',
    targetTab,
    targetIntent,
    isFinancial: false,
  };
}

export function filterNonDuplicateDashboardInsights(
  insights: OperationalInsightCard[],
  roleHome: RoleWorkspaceHomeModel,
): OperationalInsightCard[] {
  const coveredTargets = new Set(
    roleHome.cards.map((card) => buildTargetKey(card.targetTab, card.targetIntent)),
  );

  return insights.filter((card) => {
    if (card.severity === 'healthy') return false;
    if (card.severity === 'critical' || card.severity === 'warning') return true;
    return !coveredTargets.has(buildTargetKey(card.targetTab, card.targetIntent));
  });
}
