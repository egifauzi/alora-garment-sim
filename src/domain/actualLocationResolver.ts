import type { FabricRoll, FinishedGoodsBatch } from '../types';
import { isReturRackCode } from './spkRollAndQuarantineMetrics';

export interface ActualPhysicalLocation {
  /** Where the roll or FG batch physically sits right now. */
  currentLocation: string;
  /** Optional origin or destination rack context (e.g. "Asal RAK-C2" or "Tujuan FG-A1"). */
  historyLabel?: string;
  /** True only when physically resting on a warehouse storage rack. */
  isAtWarehouseRack: boolean;
}

const NON_WAREHOUSE_RACK_CODES = new Set([
  '',
  'AREA-TERIMA',
  'KARANTINA-RETUR',
  'RETUR-SUPPLIER',
  'DIKIRIM-SUPPLIER',
  'SELESAI-RETUR',
  'RUANG-PRODUKSI',
  'MEJA-CUTTING',
  'DI MEJA CUTTING',
  'TEMPAT-UAP',
  'TEMPAT UAP',
  'TRANSIT-QC',
  'TRANSIT QC',
  'KARANTINA-REJECT',
  'AREA-REJECT',
  'TRANSIT-ANTAR-GUDANG',
  'TRANSIT ANTAR GUDANG',
]);

export function isStoredWarehouseRackCode(value: string | undefined): boolean {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return false;
  return !NON_WAREHOUSE_RACK_CODES.has(trimmed.toUpperCase());
}

/**
 * Single source of physical location truth for a raw fabric roll.
 * Stored `roll.rackLocation` is preserved as origin/target rack history without mutating ledger data.
 */
export function resolveActualFabricRollLocation(
  roll: Pick<FabricRoll, 'status' | 'rackLocation' | 'lastReceivingLocation'>,
): ActualPhysicalLocation {
  const storedRack = roll.rackLocation?.trim() ?? '';
  const hasWarehouseRack = isStoredWarehouseRackCode(storedRack);

  switch (roll.status) {
    case 'in_stock':
      return {
        currentLocation: storedRack || 'Gudang Kain',
        historyLabel: undefined,
        isAtWarehouseRack: true,
      };
    case 'pending_scan_in': {
      if (/^(?:RAK|BP|SMB|WH)-/i.test(storedRack)) {
        return {
          currentLocation: roll.lastReceivingLocation?.trim() || 'AREA-TERIMA',
          historyLabel: `Tujuan ${storedRack}`,
          isAtWarehouseRack: false,
        };
      }
      return {
        currentLocation: storedRack || roll.lastReceivingLocation?.trim() || 'AREA-TERIMA',
        historyLabel: undefined,
        isAtWarehouseRack: false,
      };
    }
    case 'issued_to_cutting':
      return {
        currentLocation: 'Di Meja Cutting',
        historyLabel: hasWarehouseRack ? `Asal ${storedRack}` : undefined,
        isAtWarehouseRack: false,
      };
    case 'consumed_in_spk':
      return {
        currentLocation: 'Terpakai SPK',
        historyLabel: hasWarehouseRack ? `Asal ${storedRack}` : undefined,
        isAtWarehouseRack: false,
      };
    case 'menunggu_kembali_rak':
      return {
        currentLocation: 'Ruang Produksi (Tunggu Rak)',
        historyLabel: hasWarehouseRack ? `Asal ${storedRack}` : undefined,
        isAtWarehouseRack: false,
      };
    case 'ditahan_meja_gelar':
      return {
        currentLocation: 'Ruang Produksi (Meja Gelar)',
        historyLabel: hasWarehouseRack ? `Asal ${storedRack}` : undefined,
        isAtWarehouseRack: false,
      };
    case 'menunggu_terima_retur':
      return {
        currentLocation: 'Ruang Produksi (Menunggu Dijemput)',
        historyLabel: hasWarehouseRack ? `Asal ${storedRack}` : undefined,
        isAtWarehouseRack: false,
      };
    case 'karantina_retur':
      if (isReturRackCode(storedRack)) {
        return {
          currentLocation: `Rak Retur (${storedRack})`,
          historyLabel: undefined,
          isAtWarehouseRack: false,
        };
      }
      return {
        currentLocation: 'Rak Retur Supplier',
        historyLabel: hasWarehouseRack ? `Asal ${storedRack}` : undefined,
        isAtWarehouseRack: false,
      };
    case 'dikirim_ke_supplier':
      return {
        currentLocation: 'Dikirim ke Supplier',
        historyLabel: hasWarehouseRack ? `Asal ${storedRack}` : undefined,
        isAtWarehouseRack: false,
      };
    case 'selesai_retur':
      return {
        currentLocation: 'Selesai Retur',
        historyLabel: hasWarehouseRack ? `Asal ${storedRack}` : undefined,
        isAtWarehouseRack: false,
      };
    case 'in_transit_warehouse':
      return {
        currentLocation: 'Transit Antar Gudang',
        historyLabel: hasWarehouseRack ? `Asal ${storedRack}` : undefined,
        isAtWarehouseRack: false,
      };
  }
}

/**
 * Single source of physical location truth for a Finished Goods batch.
 * Pre-scan-in batches sit physically at Transit QC even when a target FG rack is pre-assigned.
 */
export function resolveActualFgBatchLocation(
  batch: Pick<FinishedGoodsBatch, 'status' | 'rackLocation'>,
  pendingUnitCount = 0,
): ActualPhysicalLocation {
  const storedRack = batch.rackLocation?.trim() ?? '';
  const hasTargetRack = isStoredWarehouseRackCode(storedRack);

  switch (batch.status) {
    case 'pending_scan_in':
      return {
        currentLocation: 'Transit QC',
        historyLabel: hasTargetRack ? `Tujuan ${storedRack}` : undefined,
        isAtWarehouseRack: false,
      };
    case 'in_stock':
      return {
        currentLocation: storedRack || 'Gudang Jadi',
        historyLabel: pendingUnitCount > 0 ? `${pendingUnitCount} Pcs di Transit QC` : undefined,
        isAtWarehouseRack: pendingUnitCount <= 0,
      };
    case 'depleted':
      if (pendingUnitCount > 0) {
        return {
          currentLocation: 'Transit QC',
          historyLabel: `${pendingUnitCount} Pcs menunggu scan masuk${hasTargetRack ? ` • Tujuan ${storedRack}` : ''}`,
          isAtWarehouseRack: false,
        };
      }
      return {
        currentLocation: 'Habis Terkirim',
        historyLabel: hasTargetRack ? `Asal ${storedRack}` : undefined,
        isAtWarehouseRack: false,
      };
    case 'in_transit_warehouse':
      return {
        currentLocation: 'Transit Antar Gudang',
        historyLabel: hasTargetRack ? `Asal ${storedRack}` : undefined,
        isAtWarehouseRack: false,
      };
  }
}
