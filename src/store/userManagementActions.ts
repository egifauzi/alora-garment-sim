import { WEAK_DEMO_PINS } from '../config/runtimeMode';
import { reconcileAssignedAndDefaultWarehouse } from '../domain/warehouseAccessGuards';
import type { ActionResult, UserProfile, UserRole } from '../types';
import { hasRoleCapability } from '../utils/formatters';
import { createUniqueEntityId } from '../utils/idGenerator';
import { normalizeAccountIdentifier } from './authSessionHelpers';
import { makeAuditLog } from './fabricActions';
import type { AloraDataset } from './storeTypes';

const OWNER_ONLY_ERROR = 'Manajemen akun staf khusus untuk Owner.';
const WEAK_PIN_LOCKDOWN_ERROR =
  'Saat Mode Produksi Go-Live aktif, PIN tidak boleh memakai pola lemah atau PIN uji coba.';

function isReservedIdentifier(username: string, email: string): boolean {
  return username === 'dev' || email === 'dev@aloragarment.id' || email === 'dev@internal.aloragarment.id';
}

function findIdentifierCollision(
  users: UserProfile[],
  username: string,
  email: string,
  excludeUserId?: string
): UserProfile | undefined {
  return users.find((u) => {
    if (excludeUserId && u.id === excludeUserId) return false;
    const existingEmail = u.email.trim().toLowerCase();
    const existingUsername = (u.username?.trim() || existingEmail.split('@')[0] || '').toLowerCase();
    return existingEmail === email || (username !== '' && existingUsername === username);
  });
}

export function applyCreateUserAccount(
  state: AloraDataset,
  actor: UserProfile | null,
  params: {
    fullName: string;
    identifier: string;
    role: UserRole;
    extraCapabilities?: UserRole[];
    pinCode: string;
    defaultWarehouseId?: string;
    assignedWarehouseIds?: string[];
  }
): ActionResult<{ next: AloraDataset; user: UserProfile }> {
  if (!actor || !hasRoleCapability(actor, 'owner')) {
    return { ok: false, message: OWNER_ONLY_ERROR };
  }

  const cleanName = params.fullName.trim();
  if (!cleanName) return { ok: false, message: 'Nama lengkap staf wajib diisi.' };

  const normalized = normalizeAccountIdentifier(params.identifier);
  if (!normalized.valid) {
    return { ok: false, message: normalized.error ?? 'Username atau email tidak valid.' };
  }
  if (isReservedIdentifier(normalized.username, normalized.email)) {
    return { ok: false, message: 'Identifier "dev" dicadangkan untuk sesi sistem.' };
  }

  const cleanPin = params.pinCode.trim();
  if (cleanPin.length < 4) return { ok: false, message: 'PIN login minimal 4 karakter.' };
  if (state.companySettings.goLiveLockdown && WEAK_DEMO_PINS.has(cleanPin)) {
    return { ok: false, message: WEAK_PIN_LOCKDOWN_ERROR };
  }

  const collision = findIdentifierCollision(state.users, normalized.username, normalized.email);
  if (collision) {
    return {
      ok: false,
      message: `Username/email tersebut sudah digunakan oleh ${collision.fullName}.`,
    };
  }

  const cleanDefaultWhId = params.defaultWarehouseId?.trim() || undefined;
  if (cleanDefaultWhId && !state.warehouses.some((w) => w.id === cleanDefaultWhId)) {
    return { ok: false, message: 'Lokasi gudang default yang dipilih tidak ditemukan.' };
  }
  const reconciledWh = reconcileAssignedAndDefaultWarehouse({
    role: params.role,
    assignedWarehouseIds: params.assignedWarehouseIds,
    defaultWarehouseId: cleanDefaultWhId,
    warehouses: state.warehouses,
  });
  const cleanExtras = Array.from(
    new Set((params.extraCapabilities ?? []).filter((cap) => cap !== params.role && cap !== 'owner'))
  );
  const now = new Date().toISOString();
  const user: UserProfile = {
    id: createUniqueEntityId('usr', new Set(state.users.map((u) => u.id))),
    username: normalized.username,
    email: normalized.email,
    fullName: cleanName,
    role: params.role,
    extraCapabilities: cleanExtras,
    isActive: true,
    pinCode: cleanPin,
    ...(reconciledWh.defaultWarehouseId ? { defaultWarehouseId: reconciledWh.defaultWarehouseId } : {}),
    ...(reconciledWh.assignedWarehouseIds.length > 0 ? { assignedWarehouseIds: reconciledWh.assignedWarehouseIds } : {}),
    createdAt: now,
    updatedAt: now,
  };

  const displayId = normalized.isEmail ? user.email : user.username;
  const log = makeAuditLog(
    actor,
    'CREATE_USER_ACCOUNT',
    'profiles',
    user.id,
    `Tambah akun staf ${user.fullName} (${displayId}) sebagai ${user.role}`
  );

  return {
    ok: true,
    message: `Akun staf ${user.fullName} (${displayId}) berhasil dibuat.`,
    data: {
      user,
      next: { ...state, users: [...state.users, user], auditLogs: [log, ...state.auditLogs] },
    },
  };
}

export function applyUpdateUserIdentity(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { userId: string; fullName: string; identifier: string }
): ActionResult<{ next: AloraDataset; user: UserProfile }> {
  if (!actor || !hasRoleCapability(actor, 'owner')) {
    return { ok: false, message: OWNER_ONLY_ERROR };
  }

  const existing = state.users.find((u) => u.id === params.userId);
  if (!existing) return { ok: false, message: 'Akun staf tidak ditemukan.' };

  const cleanName = params.fullName.trim();
  if (!cleanName) return { ok: false, message: 'Nama lengkap staf wajib diisi.' };

  const normalized = normalizeAccountIdentifier(params.identifier);
  if (!normalized.valid) {
    return { ok: false, message: normalized.error ?? 'Username atau email tidak valid.' };
  }
  if (isReservedIdentifier(normalized.username, normalized.email)) {
    return { ok: false, message: 'Identifier "dev" dicadangkan untuk sesi sistem.' };
  }

  const collision = findIdentifierCollision(
    state.users,
    normalized.username,
    normalized.email,
    existing.id
  );
  if (collision) {
    return {
      ok: false,
      message: `Username/email tersebut sudah digunakan oleh ${collision.fullName}.`,
    };
  }

  const now = new Date().toISOString();
  const updated: UserProfile = {
    ...existing,
    fullName: cleanName,
    username: normalized.username,
    email: normalized.email,
    updatedAt: now,
  };
  const displayId = normalized.isEmail ? updated.email : updated.username;
  const log = makeAuditLog(
    actor,
    'UPDATE_USER_IDENTITY',
    'profiles',
    updated.id,
    `Perbarui identitas akun ${updated.fullName} (${displayId})`
  );

  return {
    ok: true,
    message: `Identitas akun ${updated.fullName} berhasil diperbarui.`,
    data: {
      user: updated,
      next: {
        ...state,
        users: state.users.map((u) => (u.id === updated.id ? updated : u)),
        auditLogs: [log, ...state.auditLogs],
      },
    },
  };
}

export function applyResetUserPin(
  state: AloraDataset,
  actor: UserProfile | null,
  params: { userId: string; newPinCode: string }
): ActionResult<AloraDataset> {
  if (!actor || !hasRoleCapability(actor, 'owner')) {
    return { ok: false, message: OWNER_ONLY_ERROR };
  }

  const existing = state.users.find((u) => u.id === params.userId);
  if (!existing) return { ok: false, message: 'Akun staf tidak ditemukan.' };

  const cleanPin = params.newPinCode.trim();
  if (cleanPin.length < 4) return { ok: false, message: 'PIN baru minimal 4 karakter.' };
  if (state.companySettings.goLiveLockdown && WEAK_DEMO_PINS.has(cleanPin)) {
    return { ok: false, message: WEAK_PIN_LOCKDOWN_ERROR };
  }

  const now = new Date().toISOString();
  const nextUsers = state.users.map((u) =>
    u.id === existing.id ? { ...u, pinCode: cleanPin, updatedAt: now } : u
  );
  const log = makeAuditLog(
    actor,
    'RESET_USER_PIN',
    'profiles',
    existing.id,
    `Reset PIN login untuk akun ${existing.fullName}`
  );

  return {
    ok: true,
    message: `PIN login untuk ${existing.fullName} berhasil diperbarui.`,
    data: { ...state, users: nextUsers, auditLogs: [log, ...state.auditLogs] },
  };
}
