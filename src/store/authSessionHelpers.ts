import { IS_DEV_PANEL_ENABLED } from '../config/runtimeMode';
import type { UserProfile } from '../types';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;
const INTERNAL_EMAIL_DOMAIN = 'internal.aloragarment.id';

export interface NormalizedAccountIdentifier {
  isEmail: boolean;
  username: string;
  email: string;
  valid: boolean;
  error?: string;
}

export type HybridLoginMatch =
  | { kind: 'dev'; ownerUser: UserProfile }
  | { kind: 'user'; user: UserProfile }
  | { kind: 'error'; message: string };

/**
 * Normalizes a hybrid login identifier (short username OR standard email) into
 * both a clean username and a Supabase-Auth-compatible email address.
 */
export function normalizeAccountIdentifier(raw: string): NormalizedAccountIdentifier {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) {
    return { isEmail: false, username: '', email: '', valid: false, error: 'Username atau email wajib diisi.' };
  }

  if (cleaned.includes('@')) {
    if (!EMAIL_PATTERN.test(cleaned)) {
      return {
        isEmail: true,
        username: '',
        email: cleaned,
        valid: false,
        error: 'Format email tidak valid. Contoh: nama@aloragarment.id.',
      };
    }
    const localPart = cleaned.split('@')[0] ?? '';
    return {
      isEmail: true,
      username: localPart.replace(/[^a-z0-9._-]/g, ''),
      email: cleaned,
      valid: true,
    };
  }

  if (!USERNAME_PATTERN.test(cleaned)) {
    return {
      isEmail: false,
      username: cleaned,
      email: '',
      valid: false,
      error: 'Username minimal 3 karakter (huruf, angka, titik, garis bawah, atau strip tanpa spasi).',
    };
  }

  return {
    isEmail: false,
    username: cleaned,
    email: `${cleaned}@${INTERNAL_EMAIL_DOMAIN}`,
    valid: true,
  };
}

/**
 * Matches hybrid credentials (username, email, or email local-part + PIN),
 * including the DEV session shortcut (`dev` / `dev@aloragarment.id` + `9999`).
 */
export function matchHybridUserLogin(
  users: UserProfile[],
  identifier: string,
  pinOrPassword: string,
  options?: { devPanelEnabled?: boolean }
): HybridLoginMatch {
  const normId = identifier.trim().toLowerCase();
  const normPin = pinOrPassword.trim();
  const devPanelEnabled = options?.devPanelEnabled ?? IS_DEV_PANEL_ENABLED;

  if (!normId || !normPin) {
    return { kind: 'error', message: 'Username/email dan PIN wajib diisi.' };
  }

  if (devPanelEnabled && (normId === 'dev@aloragarment.id' || normId === 'dev') && normPin === '9999') {
    const ownerUser =
      users.find((u) => u.id === 'usr-owner-salas' && u.isActive) ??
      users.find((u) => u.role === 'owner' && u.isActive);
    if (!ownerUser) return { kind: 'error', message: 'Akun Owner aktif tidak ditemukan.' };
    return { kind: 'dev', ownerUser };
  }

  const matched = users.find((u) => {
    const emailLower = u.email.trim().toLowerCase();
    const usernameLower = u.username?.trim().toLowerCase();
    const emailLocal = emailLower.split('@')[0];
    return emailLower === normId || usernameLower === normId || emailLocal === normId;
  });

  if (!matched || matched.pinCode !== normPin) {
    return {
      kind: 'error',
      message: 'Username/email atau PIN salah. Periksa kembali kredensial Anda.',
    };
  }

  if (!matched.isActive) {
    return { kind: 'error', message: 'Akun ini sedang dinonaktifkan oleh Owner.' };
  }

  return { kind: 'user', user: matched };
}
