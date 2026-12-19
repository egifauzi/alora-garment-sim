import type { SupabaseClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AuditLogEntry, UserRole } from '../types';
import { supabase } from './supabaseClient';

export const AUDIT_SYNC_QUEUE_STORAGE_KEY = 'alora_garment_audit_sync_queue_v1';

export interface AuditRpcPayload {
  actor_name: string;
  actor_role: UserRole;
  action_code: string;
  entity_type: string;
  entity_id: string;
  summary: string;
}

export interface AuditRpcError {
  message: string;
  code?: string;
}

export interface AuditRpcResponse {
  data: string | null;
  error: AuditRpcError | null;
}

export type AuditRpcTransport = (payload: AuditRpcPayload) => Promise<AuditRpcResponse>;
export type AuditSyncStatus = 'pending' | 'failed';

export interface AuditSyncQueueItem {
  entry: AuditLogEntry;
  status: AuditSyncStatus;
  errorMessage?: string;
  attempts: number;
  updatedAt: string;
}

export type AuditRpcSyncResult =
  | { ok: true; remoteId: string }
  | { ok: false; errorMessage: string; errorCode?: string };

export interface AuditLogSyncController {
  isAuditSyncActive: boolean;
  auditSyncQueue: AuditSyncQueueItem[];
  auditSyncPendingCount: number;
  auditSyncFailedCount: number;
  auditSyncLastError: string | null;
  enqueueAuditLogs: (entries: AuditLogEntry[]) => void;
  retryFailedAuditSync: () => Promise<void>;
  resumePendingAuditSync: () => Promise<void>;
  dismissAuditSyncError: () => void;
  clearAuditSyncQueue: () => void;
}

const STRICTLY_FINANCIAL_AUDIT_ACTIONS: ReadonlySet<string> = new Set([
  'COMMIT_PAYROLL',
  'PAYROLL_PAID',
  'ADJUST_PAYROLL_LEDGER',
  'SET_INVENTORY_ITEM_PRICE',
  'ADJUST_INVENTORY_ITEM_PRICE',
  'CORRECT_ROLL_PRICE',
  'SETTLE_ROLL_PRICE',
]);

export function isStrictlyFinancialAuditEntry(
  entry: Pick<AuditLogEntry, 'actionCode' | 'summary'>
): boolean {
  if (STRICTLY_FINANCIAL_AUDIT_ACTIONS.has(entry.actionCode)) return true;
  if (
    entry.actionCode === 'UPDATE_COMPANY_SETTINGS' &&
    (/aturan penyesuaian Grade B/i.test(entry.summary) ||
      (/(?:Grade B|HPP|upah|tarif)/i.test(entry.summary) &&
        /(?:\bRp\s?[+-]?[\d.,]+|\b\d+(?:[.,]\d+)?%)/i.test(entry.summary)))
  ) {
    return true;
  }
  return false;
}

export function redactFinancialAuditSummary(summary: string, showFinancials: boolean): string {
  if (showFinancials) return summary;
  const hadFinancialMarker =
    /(?:[+-]\s*)?\b(?:Rp\.?|IDR)\s*[+-]?[\d.,]+/i.test(summary) ||
    /\b\d+(?:[.,]\d+)?%/.test(summary) ||
    summary.includes('[Nominal Disembunyikan]') ||
    summary.includes('[Persentase Disembunyikan]') ||
    /Harga faktur|penyesuaian harga|koreksi harga/i.test(summary);
  let redacted = summary
    .replace(
      /\s*[•|-]?\s*Nilai dikeluarkan dari buku:\s*(?:[+-]\s*)?\b(?:Rp\.?|IDR)\s*[+-]?[\d.,]+(?:\s*\/\s*[a-zA-Z]+)?/gi,
      ''
    )
    .replace(
      /[Dd]ikoreksi\s+(?:[+-]\s*)?\b(?:Rp\.?|IDR)\s*[+-]?[\d.,]+(?:\s*\/\s*[a-zA-Z]+)?\s*->\s*(?:[+-]\s*)?\b(?:Rp\.?|IDR)\s*[+-]?[\d.,]+(?:\s*\/\s*[a-zA-Z]+)?(?:\s*\([^•\n]*\))?/gi,
      'Harga faktur diperbarui Finance ([Nominal Disembunyikan])'
    );
  if (
    hadFinancialMarker ||
    redacted.includes('[Nominal Disembunyikan]') ||
    redacted.includes('[Persentase Disembunyikan]')
  ) {
    redacted = redacted
      .replace(/\s*\|\s*Alasan:[^•\n]*/gi, '')
      .replace(/\s*\(\s*alasan\s*:[^)\n]*\)/gi, ' ([Keterangan Finansial Disembunyikan])')
      .replace(/\s+—\s*[^•\n]*/g, ' ([Keterangan Finansial Disembunyikan])');
  }
  return redacted
    .replace(/(?:[+-]\s*)?\b(?:Rp\.?|IDR)\s*[+-]?[\d.,]+(?:\s*\/\s*[a-zA-Z]+)?/gi, '[Nominal Disembunyikan]')
    .replace(/\b\d+(?:[.,]\d+)?%/g, '[Persentase Disembunyikan]')
    .trim();
}

export function toAuditRpcPayload(entry: AuditLogEntry): AuditRpcPayload {
  return {
    actor_name: entry.actorName,
    actor_role: entry.actorRole,
    action_code: entry.actionCode,
    entity_type: entry.entityType,
    entity_id: entry.entityId,
    summary: entry.summary,
  };
}

export function createSupabaseAuditRpcTransport(
  client: SupabaseClient | null = supabase
): AuditRpcTransport | null {
  if (!client) return null;
  return async (payload: AuditRpcPayload): Promise<AuditRpcResponse> => {
    try {
      const { data, error } = await client.rpc('record_audit_log', payload);
      if (error) {
        return { data: null, error: { message: error.message || 'Gagal mencatat riwayat aktivitas ke server data pabrik.', code: error.code } };
      }
      return { data: typeof data === 'string' ? data : null, error: null };
    } catch (err) {
      const message = err instanceof Error && err.message.trim() ? err.message : 'Koneksi ke server data pabrik gagal.';
      return { data: null, error: { message } };
    }
  };
}

export async function syncAuditEntryViaRpc(
  transport: AuditRpcTransport,
  entry: AuditLogEntry
): Promise<AuditRpcSyncResult> {
  try {
    const res = await transport(toAuditRpcPayload(entry));
    if (!res.error && typeof res.data === 'string' && res.data.trim().length > 0) {
      return { ok: true, remoteId: res.data.trim() };
    }
    const errorMessage = res.error?.message?.trim() || 'Server data pabrik tidak mengembalikan ID catatan aktivitas yang valid.';
    return { ok: false, errorMessage, errorCode: res.error?.code };
  } catch (err) {
    const errorMessage = err instanceof Error && err.message.trim() ? err.message : 'Gagal mengirim catatan aktivitas ke koneksi server.';
    return { ok: false, errorMessage };
  }
}

function isValidQueueItem(item: unknown): item is AuditSyncQueueItem {
  if (!item || typeof item !== 'object') return false;
  const rec = item as Partial<AuditSyncQueueItem>;
  if ((rec.status !== 'pending' && rec.status !== 'failed') || !rec.entry || typeof rec.entry !== 'object') return false;
  const e = rec.entry as Partial<AuditLogEntry>;
  return (
    typeof e.id === 'string' && typeof e.actorName === 'string' && typeof e.actorRole === 'string' &&
    typeof e.actionCode === 'string' && typeof e.entityType === 'string' &&
    typeof e.entityId === 'string' && typeof e.summary === 'string'
  );
}

export function loadAuditSyncQueue(): AuditSyncQueueItem[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(AUDIT_SYNC_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isValidQueueItem) : [];
  } catch {
    return [];
  }
}

export function persistAuditSyncQueue(queue: AuditSyncQueueItem[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (queue.length === 0) window.localStorage.removeItem(AUDIT_SYNC_QUEUE_STORAGE_KEY);
    else window.localStorage.setItem(AUDIT_SYNC_QUEUE_STORAGE_KEY, JSON.stringify(queue));
  } catch {
    // Ignore storage quota errors for auxiliary retry queue persistence
  }
}

export function useAuditLogSyncController(
  customTransport?: AuditRpcTransport | null
): AuditLogSyncController {
  const defaultTransport = useMemo(() => createSupabaseAuditRpcTransport(supabase), []);
  const activeTransport = customTransport !== undefined ? customTransport : defaultTransport;
  const isAuditSyncActive = activeTransport !== null;

  const [auditSyncQueue, setAuditSyncQueue] = useState<AuditSyncQueueItem[]>(() =>
    isAuditSyncActive ? loadAuditSyncQueue() : []
  );
  const [auditSyncLastError, setAuditSyncLastError] = useState<string | null>(() => {
    if (!isAuditSyncActive) return null;
    return loadAuditSyncQueue().find((item) => item.status === 'failed')?.errorMessage ?? null;
  });

  const transportRef = useRef<AuditRpcTransport | null>(activeTransport);
  transportRef.current = activeTransport;
  const queueRef = useRef<AuditSyncQueueItem[]>(auditSyncQueue);
  queueRef.current = auditSyncQueue;
  const inFlightIdsRef = useRef<Set<string>>(new Set());
  const epochRef = useRef<number>(0);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    if (isAuditSyncActive) persistAuditSyncQueue(auditSyncQueue);
  }, [isAuditSyncActive, auditSyncQueue]);

  const updateQueue = useCallback((updater: (prev: AuditSyncQueueItem[]) => AuditSyncQueueItem[]) => {
    const next = updater(queueRef.current);
    queueRef.current = next;
    if (transportRef.current) persistAuditSyncQueue(next);
    setAuditSyncQueue(next);
    return next;
  }, []);

  const sendSingleEntry = useCallback(async (entry: AuditLogEntry, myEpoch: number): Promise<void> => {
    const transport = transportRef.current;
    if (!transport) {
      inFlightIdsRef.current.delete(entry.id);
      return;
    }
    const result = await syncAuditEntryViaRpc(transport, entry);
    inFlightIdsRef.current.delete(entry.id);
    if (!mountedRef.current || epochRef.current !== myEpoch) return;

    if (result.ok) {
      const next = updateQueue((prev) => prev.filter((item) => item.entry.id !== entry.id));
      if (!next.some((item) => item.status === 'failed')) setAuditSyncLastError(null);
      return;
    }
    const now = new Date().toISOString();
    updateQueue((prev) =>
      prev.map((item) =>
        item.entry.id === entry.id
          ? { ...item, status: 'failed' as const, errorMessage: result.errorMessage, updatedAt: now }
          : item
      )
    );
    setAuditSyncLastError(result.errorMessage);
  }, [updateQueue]);

  const enqueueAuditLogs = useCallback((entries: AuditLogEntry[]) => {
    if (!transportRef.current || entries.length === 0) return;
    const seen = new Set<string>();
    const unique = entries.filter((entry) => {
      if (seen.has(entry.id) || inFlightIdsRef.current.has(entry.id)) return false;
      seen.add(entry.id);
      return true;
    });
    if (unique.length === 0) return;

    const myEpoch = epochRef.current;
    const now = new Date().toISOString();
    for (const entry of unique) inFlightIdsRef.current.add(entry.id);

    updateQueue((prev) => {
      const byId = new Map(prev.map((item) => [item.entry.id, item]));
      for (const entry of unique) {
        const existing = byId.get(entry.id);
        byId.set(entry.id, { entry, status: 'pending', attempts: (existing?.attempts ?? 0) + 1, updatedAt: now });
      }
      return Array.from(byId.values());
    });
    for (const entry of unique) void sendSingleEntry(entry, myEpoch);
  }, [sendSingleEntry, updateQueue]);

  const retryFailedAuditSync = useCallback(async (): Promise<void> => {
    if (!transportRef.current) return;
    const targets = queueRef.current.filter(
      (item) => (item.status === 'failed' || item.status === 'pending') && !inFlightIdsRef.current.has(item.entry.id)
    );
    if (targets.length === 0) return;

    const myEpoch = epochRef.current;
    const now = new Date().toISOString();
    const targetIds = new Set(targets.map((item) => item.entry.id));
    for (const id of targetIds) inFlightIdsRef.current.add(id);

    setAuditSyncLastError(null);
    updateQueue((prev) =>
      prev.map((item) =>
        targetIds.has(item.entry.id)
          ? { entry: item.entry, status: 'pending' as const, attempts: item.attempts + 1, updatedAt: now }
          : item
      )
    );
    await Promise.all(targets.map((item) => sendSingleEntry(item.entry, myEpoch)));
  }, [sendSingleEntry, updateQueue]);

  const resumePendingAuditSync = useCallback(async (): Promise<void> => {
    const orphaned = queueRef.current.filter(
      (item) => item.status === 'pending' && !inFlightIdsRef.current.has(item.entry.id)
    );
    if (orphaned.length === 0) return;
    if (!transportRef.current) {
      const now = new Date().toISOString();
      const msg = 'Sinkronisasi audit terputus sebelum selesai.';
      updateQueue((prev) =>
        prev.map((item) =>
          item.status === 'pending' ? { ...item, status: 'failed' as const, errorMessage: msg, updatedAt: now } : item
        )
      );
      setAuditSyncLastError(msg);
      return;
    }
    const myEpoch = epochRef.current;
    for (const item of orphaned) inFlightIdsRef.current.add(item.entry.id);
    await Promise.all(orphaned.map((item) => sendSingleEntry(item.entry, myEpoch)));
  }, [sendSingleEntry, updateQueue]);

  useEffect(() => {
    void resumePendingAuditSync();
  }, [isAuditSyncActive, resumePendingAuditSync]);

  const dismissAuditSyncError = useCallback(() => setAuditSyncLastError(null), []);
  const clearAuditSyncQueue = useCallback(() => {
    epochRef.current += 1;
    inFlightIdsRef.current.clear();
    queueRef.current = [];
    setAuditSyncQueue([]);
    setAuditSyncLastError(null);
    persistAuditSyncQueue([]);
  }, []);

  const auditSyncPendingCount = useMemo(
    () => auditSyncQueue.filter((item) => item.status === 'pending').length,
    [auditSyncQueue]
  );
  const auditSyncFailedCount = useMemo(
    () => auditSyncQueue.filter((item) => item.status === 'failed').length,
    [auditSyncQueue]
  );

  return {
    isAuditSyncActive, auditSyncQueue, auditSyncPendingCount, auditSyncFailedCount,
    auditSyncLastError, enqueueAuditLogs, retryFailedAuditSync, resumePendingAuditSync,
    dismissAuditSyncError, clearAuditSyncQueue,
  };
}
