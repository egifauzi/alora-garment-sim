import React from 'react';
import { AloraSelect } from '../../components/shared';
import { reconcileAssignedAndDefaultWarehouse } from '../../domain/warehouseAccessGuards';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type UserRole, type WarehouseSite } from '../../types';

export interface UserWarehouseAccessFieldsProps {
  idPrefix: string;
  role: UserRole;
  warehouses: readonly WarehouseSite[];
  defaultWarehouseId?: string;
  assignedWarehouseIds?: readonly string[];
  compact?: boolean;
  showDefaultLabel?: boolean;
  onChange: (next: {
    defaultWarehouseId: string | undefined;
    assignedWarehouseIds: string[];
  }) => void;
}

export const UserWarehouseAccessFields: React.FC<UserWarehouseAccessFieldsProps> = ({
  idPrefix,
  role,
  warehouses,
  defaultWarehouseId,
  assignedWarehouseIds,
  compact = false,
  showDefaultLabel = true,
  onChange,
}) => {
  const store = useOptionalAloraStore();
  if (store && !isMultiWarehouseEnabled(store.companySettings)) return null;
  const validIds = new Set(warehouses.map((w) => w.id));
  const assignedList = (assignedWarehouseIds ?? []).filter((id) => validIds.has(id));
  const checkboxSites = warehouses.filter((w) => w.isActive || assignedList.includes(w.id));
  if (checkboxSites.length === 0) return null;

  const isOwnerRole = role === 'owner';
  const hasRestriction = !isOwnerRole && assignedList.length > 0;
  const selectSites = hasRestriction
    ? checkboxSites.filter((w) => assignedList.includes(w.id))
    : warehouses.filter((w) => w.isActive || w.id === defaultWarehouseId);
  const effectiveDefaultValue = hasRestriction
    ? (defaultWarehouseId && assignedList.includes(defaultWarehouseId)
        ? defaultWarehouseId
        : assignedList[0] ?? '')
    : (defaultWarehouseId ?? '');

  const handleToggleWarehouse = (whId: string) => {
    const exists = assignedList.includes(whId);
    const nextRaw = exists
      ? assignedList.filter((id) => id !== whId)
      : warehouses
          .filter((w) => w.id === whId || assignedList.includes(w.id))
          .map((w) => w.id);
    const reconciled = reconcileAssignedAndDefaultWarehouse({
      role,
      assignedWarehouseIds: nextRaw,
      defaultWarehouseId,
      warehouses,
    });
    onChange({
      defaultWarehouseId: reconciled.defaultWarehouseId,
      assignedWarehouseIds: reconciled.assignedWarehouseIds,
    });
  };

  const handleDefaultChange = (nextWhId: string) => {
    const reconciled = reconcileAssignedAndDefaultWarehouse({
      role,
      assignedWarehouseIds: assignedList,
      defaultWarehouseId: nextWhId.trim() || undefined,
      warehouses,
    });
    onChange({
      defaultWarehouseId: reconciled.defaultWarehouseId,
      assignedWarehouseIds: reconciled.assignedWarehouseIds,
    });
  };

  const selectId = `${idPrefix}-default-wh`;
  const groupLabelId = `${idPrefix}-assigned-wh-label`;
  const scopeNote = isOwnerRole
    ? 'Owner selalu memiliki akses penuh ke seluruh gudang'
    : assignedList.length === 0
      ? 'Semua gudang aktif (tidak dibatasi)'
      : `Dibatasi ke ${assignedList.length} gudang tercentang`;

  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      <div>
        {showDefaultLabel && (
          <label htmlFor={selectId} className="mb-1.5 block text-xs font-semibold text-[#14171A]">
            Lokasi Gudang Default (Opsional)
          </label>
        )}
        <AloraSelect
          id={selectId}
          name={`${idPrefix}_defaultWarehouseId`}
          aria-label="Lokasi Gudang Default"
          value={effectiveDefaultValue}
          onChange={(e) => handleDefaultChange(e.target.value)}
          className="w-full min-w-0 font-normal"
        >
          {!hasRestriction && <option value="">Semua Gudang (Default)</option>}
          {selectSites.map((wh) => (
            <option key={wh.id} value={wh.id}>
              {wh.name} ({wh.code}){wh.isActive ? '' : ' [Nonaktif]'}
            </option>
          ))}
        </AloraSelect>
      </div>

      <div>
        <div id={groupLabelId} className="mb-1 text-xs font-semibold text-[#14171A]">
          Akses Gudang Diizinkan
        </div>
        <div
          role="group"
          aria-labelledby={groupLabelId}
          className="flex flex-wrap gap-1.5"
        >
          {checkboxSites.map((wh) => {
            const checked = assignedList.includes(wh.id);
            const checkboxId = `${idPrefix}-assign-${wh.id}`;
            return (
              <label
                key={wh.id}
                htmlFor={checkboxId}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  compact ? 'min-h-9' : 'min-h-10'
                } ${
                  isOwnerRole
                    ? 'cursor-not-allowed border-alora-border bg-alora-linen text-alora-muted opacity-70'
                    : checked
                      ? 'cursor-pointer border-alora-navy bg-alora-navy text-white'
                      : 'cursor-pointer border-alora-border-strong bg-white text-[#14171A] hover:bg-alora-linen'
                }`}
              >
                <input
                  id={checkboxId}
                  name={checkboxId}
                  type="checkbox"
                  checked={checked}
                  disabled={isOwnerRole}
                  onChange={() => handleToggleWarehouse(wh.id)}
                  className="h-3.5 w-3.5 rounded border-alora-border-strong accent-alora-gold"
                />
                <span>{wh.name}</span>
                <span
                  className={`alora-code-mono text-[0.6875rem] ${
                    checked && !isOwnerRole ? 'text-alora-gold-light' : 'text-alora-muted'
                  }`}
                >
                  {wh.code}
                </span>
              </label>
            );
          })}
        </div>
        <p className="mt-1 text-xs text-alora-muted">{scopeNote}</p>
      </div>
    </div>
  );
};
