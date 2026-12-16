import type { SupabaseClient } from '@supabase/supabase-js';
import { normalizeAccountIdentifier } from '../store/authSessionHelpers';
import type { ActionResult, UserProfile, UserRole } from '../types';
import type { CloudLedgerNotice } from './demoLedgerTypes';

export const GO_LIVE_AUTH_REQUIRED_MESSAGE =
  'Sesi autentikasi server diperlukan (Mode Keamanan Go-Live aktif). Masuk ulang dengan akun terdaftar.';

const VALID_ROLES: ReadonlySet<string> = new Set<UserRole>([
  'owner',
  'admin_finance',
  'koordinator_produksi',
  'admin_gudang',
  'admin_produksi',
  'admin_inventory',
]);

export function isGoLiveAuthRequiredError(rawMessage?: string | null): boolean {
  if (!rawMessage) return false;
  return (
    rawMessage.includes('GO_LIVE_AUTH_REQUIRED') ||
    rawMessage === GO_LIVE_AUTH_REQUIRED_MESSAGE
  );
}

export function mapDemoLedgerRpcError(rawMessage: string | undefined, fallback: string): string {
  if (isGoLiveAuthRequiredError(rawMessage)) {
    return GO_LIVE_AUTH_REQUIRED_MESSAGE;
  }
  return rawMessage && rawMessage.trim() ? rawMessage.trim() : fallback;
}

export function buildCloudHydrateErrorNotice(isBoot: boolean, rawErr: string): CloudLedgerNotice {
  const isAuthReq = isGoLiveAuthRequiredError(rawErr);
  const detail = rawErr ? ` (${rawErr})` : '';
  return {
    kind: isBoot ? 'boot_offline' : 'offline_refused',
    title: isAuthReq
      ? 'Autentikasi Server Diperlukan'
      : isBoot ? 'Gagal Terhubung ke Server Data Pabrik' : 'Gagal Memuat Ulang dari Server Data Pabrik',
    message: isAuthReq
      ? GO_LIVE_AUTH_REQUIRED_MESSAGE
      : `Koneksi ke server data pabrik terputus${detail}. Penyimpanan dinonaktifkan agar tidak terbentuk salinan lokal terpisah. Periksa internet lalu muat ulang.`,
  };
}

export function buildCloudSaveErrorNotice(
  errorMessage: string | undefined,
  unsavedSummary: string,
): { message: string; notice: CloudLedgerNotice } {
  const isAuthReq = isGoLiveAuthRequiredError(errorMessage);
  const message = isAuthReq
    ? GO_LIVE_AUTH_REQUIRED_MESSAGE
    : 'Koneksi ke server data pabrik terputus saat menyimpan. Perubahan dikembalikan dan tidak disimpan secara lokal agar data bersama tetap konsisten.';
  return {
    message,
    notice: {
      kind: 'offline_refused',
      title: isAuthReq ? 'Autentikasi Server Diperlukan' : 'Gagal Menyimpan ke Server Data Pabrik',
      message,
      unsavedSummary,
    },
  };
}

export interface AuthenticatedProfileRecord {
  id: string;
  email: string;
  username?: string;
  fullName: string;
  role: UserRole;
  extraCapabilities: UserRole[];
  defaultWarehouseId?: string;
  assignedWarehouseIds: string[];
  isActive: boolean;
}

export interface SupabaseAuthSignInData {
  user: UserProfile;
  authEmail: string;
  authUserId: string;
}

export interface SupabaseHydratedSession {
  authenticated: boolean;
  user: UserProfile | null;
  authEmail: string | null;
  authUserId: string | null;
  notice?: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function parseRole(value: unknown): UserRole | null {
  return typeof value === 'string' && VALID_ROLES.has(value) ? (value as UserRole) : null;
}

function parseRoleArray(value: unknown): UserRole[] {
  if (!Array.isArray(value)) return [];
  const out: UserRole[] = [];
  for (const item of value) {
    const parsed = parseRole(item);
    if (parsed && !out.includes(parsed)) out.push(parsed);
  }
  return out;
}

function parseStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function parseAuthenticatedProfileRpc(raw: unknown): AuthenticatedProfileRecord | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const id = typeof rec.id === 'string' ? rec.id.trim() : '';
  const email = typeof rec.email === 'string' ? rec.email.trim().toLowerCase() : '';
  const fullName = typeof rec.fullName === 'string' ? rec.fullName.trim() : '';
  const role = parseRole(rec.role);
  const isActive = rec.isActive === true;
  if (!id || !email || !role || !isActive) return null;
  const username = typeof rec.username === 'string' && rec.username.trim() ? rec.username.trim() : undefined;
  const defaultWarehouseId =
    typeof rec.defaultWarehouseId === 'string' && rec.defaultWarehouseId.trim()
      ? rec.defaultWarehouseId.trim()
      : undefined;
  return {
    id,
    email,
    username,
    fullName: fullName || username || email.split('@')[0] || 'Staf Alora',
    role,
    extraCapabilities: parseRoleArray(rec.extraCapabilities).filter((cap) => cap !== role),
    defaultWarehouseId,
    assignedWarehouseIds: parseStringArray(rec.assignedWarehouseIds),
    isActive,
  };
}

export function reconcileProfileWithUsers(
  users: ReadonlyArray<UserProfile>,
  profile: AuthenticatedProfileRecord,
  authEmailFallback?: string | null,
): UserProfile {
  const targetEmail = (profile.email || authEmailFallback || '').trim().toLowerCase();
  const matched =
    users.find((u) => u.id === profile.id) ??
    users.find((u) => targetEmail !== '' && u.email.trim().toLowerCase() === targetEmail) ??
    null;

  if (!matched) {
    return {
      id: profile.id,
      email: targetEmail,
      ...(profile.username ? { username: profile.username } : {}),
      fullName: profile.fullName,
      role: profile.role,
      extraCapabilities: profile.extraCapabilities,
      isActive: profile.isActive,
      pinCode: '',
      ...(profile.defaultWarehouseId ? { defaultWarehouseId: profile.defaultWarehouseId } : {}),
      ...(profile.assignedWarehouseIds.length > 0
        ? { assignedWarehouseIds: profile.assignedWarehouseIds }
        : {}),
    };
  }

  return {
    ...matched,
    email: targetEmail || matched.email,
    ...(profile.username ? { username: profile.username } : {}),
    fullName: profile.fullName || matched.fullName,
    role: profile.role,
    extraCapabilities: profile.extraCapabilities,
    isActive: profile.isActive,
    ...(profile.defaultWarehouseId !== undefined
      ? { defaultWarehouseId: profile.defaultWarehouseId }
      : {}),
    ...(profile.assignedWarehouseIds.length > 0
      ? { assignedWarehouseIds: profile.assignedWarehouseIds }
      : {}),
  };
}

async function fetchAuthoritativeProfile(
  client: SupabaseClient,
): Promise<AuthenticatedProfileRecord | null> {
  const { data, error } = await client.rpc('get_authenticated_profile');
  if (error) return null;
  return parseAuthenticatedProfileRpc(data);
}

export async function signOutSupabaseSession(client: SupabaseClient | null): Promise<void> {
  if (!client) return;
  try {
    await client.auth.signOut();
  } catch {
    /* Ignore sign-out network noise so local state still clears */
  }
}

export async function signInWithSupabasePassword(
  client: SupabaseClient | null,
  users: ReadonlyArray<UserProfile>,
  identifier: string,
  password: string,
): Promise<ActionResult<SupabaseAuthSignInData>> {
  if (!client) {
    return { ok: false, message: 'Koneksi autentikasi Supabase belum terkonfigurasi.' };
  }
  const normalized = normalizeAccountIdentifier(identifier);
  if (!normalized.valid) {
    return { ok: false, message: normalized.error ?? 'Username atau email kerja tidak valid.' };
  }
  if (!password || password.trim().length === 0) {
    return { ok: false, message: 'Kata sandi wajib diisi.' };
  }
  if (password.length < 6) {
    return { ok: false, message: 'Kata sandi minimal 6 karakter.' };
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: normalized.email,
    password,
  });
  if (error || !data?.user) {
    const rawMsg = error?.message ?? '';
    const friendly = /invalid login credentials/i.test(rawMsg)
      ? 'Username/email atau kata sandi salah. Periksa kembali kredensial Anda.'
      : rawMsg || 'Autentikasi server gagal. Periksa koneksi atau hubungi Owner.';
    return { ok: false, message: friendly };
  }

  const profile = await fetchAuthoritativeProfile(client);
  if (!profile) {
    await signOutSupabaseSession(client);
    return {
      ok: false,
      message: 'Akun belum memiliki profil aktif pada server (public.profiles). Hubungi Owner.',
    };
  }

  const resolvedUser = reconcileProfileWithUsers(users, profile, data.user.email);
  return {
    ok: true,
    message: `Masuk sebagai ${resolvedUser.fullName}`,
    data: {
      user: resolvedUser,
      authEmail: profile.email || resolvedUser.email,
      authUserId: profile.id,
    },
  };
}

export async function hydrateSupabaseAuthSession(
  client: SupabaseClient | null,
  users: ReadonlyArray<UserProfile>,
): Promise<SupabaseHydratedSession> {
  if (!client) {
    return { authenticated: false, user: null, authEmail: null, authUserId: null };
  }
  try {
    const { data, error } = await client.auth.getSession();
    const authUser = data?.session?.user;
    if (error || !authUser) {
      return { authenticated: false, user: null, authEmail: null, authUserId: null };
    }
    const profile = await fetchAuthoritativeProfile(client);
    if (!profile) {
      await signOutSupabaseSession(client);
      return {
        authenticated: false,
        user: null,
        authEmail: null,
        authUserId: null,
        notice: 'Sesi diakhiri karena profil server tidak aktif.',
      };
    }
    const resolvedUser = reconcileProfileWithUsers(users, profile, authUser.email);
    return {
      authenticated: true,
      user: resolvedUser,
      authEmail: profile.email || resolvedUser.email,
      authUserId: profile.id,
    };
  } catch {
    return { authenticated: false, user: null, authEmail: null, authUserId: null };
  }
}

export function stripPlaintextPinsForAuthCutover(
  users: ReadonlyArray<UserProfile>,
): UserProfile[] {
  return users.map((u) => ({ ...u, pinCode: '' }));
}
