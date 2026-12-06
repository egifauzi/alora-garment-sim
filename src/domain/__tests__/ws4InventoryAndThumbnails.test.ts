import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import {
  EntityThumbnail,
  getInventoryCategoryIconUri,
  resolveInventorySampleSrc,
} from '../../components/shared';
import { createInitialAloraState } from '../../data/seedIndex';
import {
  applyAddInventoryItem,
  applyEditInventoryItem,
  computeMinStockAlerts,
} from '../../store/inventoryActions';
import {
  INVENTORY_SAMPLE_MAX_DIMENSION,
  INVENTORY_SAMPLE_TARGET_BYTES,
  INVENTORY_SAMPLE_WEBP_QUALITY,
} from '../../utils/imageCompressor';
import {
  DEFAULT_LOCAL_STORAGE_QUOTA_BYTES,
  measureLocalStorageQuota,
  persistLocalStorageJson,
} from '../../utils/storageQuota';
import { calculateFactoryValuation } from '../valuationEngine';

const SAMPLE_SUPABASE_URL =
  'https://alora-project.supabase.co/storage/v1/object/public/inventory-samples/acc-knc-14.webp';
const SAMPLE_WEBP_DATA_URI =
  'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';

function evaluateDrift(state: ReturnType<typeof createInitialAloraState>): number {
  const report = calculateFactoryValuation({
    models: state.models,
    motifs: state.fabricMotifs,
    rolls: state.fabricRolls,
    spks: state.spks,
    spkMotifs: state.spkMotifs,
    qcInspections: state.qcInspections,
    fgBatches: state.fgBatches,
    outboundLogs: state.outboundLogs,
    customerReturns: state.customerReturns,
    inventoryItems: state.inventoryItems,
    inventoryTransactions: state.inventoryTransactions,
    pieceRateLedger: state.pieceRateLedger,
    wasteLogs: state.wasteLogs,
  });
  return report.conservationDriftExactRp;
}

describe('WS4 Paket 2 — Optional Sample Photo per-SKU, Edit Master & Storage Quota', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it('enforces 480px WebP q0.72 constants for optional inventory sample compression', () => {
    expect(INVENTORY_SAMPLE_MAX_DIMENSION).toBe(480);
    expect(INVENTORY_SAMPLE_WEBP_QUALITY).toBe(0.72);
    expect(INVENTORY_SAMPLE_TARGET_BYTES).toBe(25 * 1024);
  });

  it('keeps 0-byte localStorage photo footprint when photoUrl is omitted and uses code-constant SVG icons', () => {
    const state = createInitialAloraState();
    const res = applyAddInventoryItem(state, {
      skuCode: 'SPR-MNY-TEST',
      name: 'Minyak Mesin Jahit Putih',
      category: 'sparepart',
      unit: 'liter',
      minStock: 5,
      unitPriceRp: 32000,
    });

    expect(res.ok).toBe(true);
    expect(res.data).toBeDefined();
    const created = res.data!.item;
    expect(created.photoUrl).toBeUndefined();
    expect(JSON.stringify(created)).not.toContain('photoUrl');
    expect(JSON.stringify(created)).not.toContain('data:image/svg+xml');

    const svgUri = resolveInventorySampleSrc(created.photoUrl, created.category);
    expect(svgUri).toBe(getInventoryCategoryIconUri('sparepart'));
    expect(svgUri.startsWith('data:image/svg+xml;utf8,')).toBe(true);

    const html = renderToStaticMarkup(
      React.createElement(EntityThumbnail, {
        src: created.photoUrl,
        fallbackSrc: getInventoryCategoryIconUri(created.category),
        alt: created.name,
        fallbackCode: created.skuCode,
        size: 'md',
      })
    );
    expect(html).toContain('<img');
    expect(html).toContain('data:image/svg+xml;utf8,');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('decoding="async"');
  });

  it('accepts and renders Supabase Storage https:// URL and WebP data URI identically', () => {
    const state = createInitialAloraState();

    const httpsRes = applyAddInventoryItem(state, {
      skuCode: 'ACC-KNC-HTTPS',
      name: 'Kancing Mutiara 14mm',
      category: 'aksesoris',
      unit: 'pcs',
      minStock: 200,
      unitPriceRp: 250,
      photoUrl: `  ${SAMPLE_SUPABASE_URL}  `,
    });
    expect(httpsRes.ok).toBe(true);
    expect(httpsRes.data!.item.photoUrl).toBe(SAMPLE_SUPABASE_URL);

    const webpRes = applyAddInventoryItem(httpsRes.data!.next, {
      skuCode: 'KEM-HTG-WEBP',
      name: 'Hangtag Atelier Emas',
      category: 'kemasan',
      unit: 'pcs',
      minStock: 300,
      unitPriceRp: 450,
      photoUrl: SAMPLE_WEBP_DATA_URI,
    });
    expect(webpRes.ok).toBe(true);
    expect(webpRes.data!.item.photoUrl).toBe(SAMPLE_WEBP_DATA_URI);

    const httpsHtml = renderToStaticMarkup(
      React.createElement(EntityThumbnail, {
        src: httpsRes.data!.item.photoUrl,
        fallbackSrc: getInventoryCategoryIconUri('aksesoris'),
        alt: httpsRes.data!.item.name,
        size: 'md',
      })
    );
    const webpHtml = renderToStaticMarkup(
      React.createElement(EntityThumbnail, {
        src: webpRes.data!.item.photoUrl,
        fallbackSrc: getInventoryCategoryIconUri('kemasan'),
        alt: webpRes.data!.item.name,
        size: 'md',
      })
    );

    expect(httpsHtml).toContain(`src="${SAMPLE_SUPABASE_URL}"`);
    expect(httpsHtml).toContain('loading="lazy"');
    expect(httpsHtml).toContain('decoding="async"');
    expect(webpHtml).toContain(`src="${SAMPLE_WEBP_DATA_URI}"`);
    expect(webpHtml).toContain('loading="lazy"');
    expect(webpHtml).toContain('decoding="async"');
  });

  it('edits master inventory item while preserving currentStock, validating duplicate SKU, and keeping Rp 0 conservation drift', () => {
    const state = createInitialAloraState();
    const actor = state.users.find((u) => u.role === 'admin_inventory') ?? null;
    const target = state.inventoryItems[0];
    const other = state.inventoryItems[1];
    expect(target).toBeDefined();
    expect(other).toBeDefined();

    const originalStock = target.currentStock;
    expect(evaluateDrift(state)).toBe(0);

    // Duplicate SKU must fail
    const dupRes = applyEditInventoryItem(state, actor, {
      itemId: target.id,
      skuCode: other.skuCode,
      name: target.name,
      category: target.category,
      unit: target.unit,
      minStock: target.minStock,
      unitPriceRp: target.unitPriceRp,
    });
    expect(dupRes.ok).toBe(false);

    // Valid edit with Supabase photo URL preserves currentStock & logs audit
    const editRes = applyEditInventoryItem(state, actor, {
      itemId: target.id,
      skuCode: target.skuCode,
      name: `${target.name} (Revisi)`,
      category: target.category,
      unit: target.unit,
      minStock: target.minStock + 25,
      unitPriceRp: target.unitPriceRp,
      photoUrl: SAMPLE_SUPABASE_URL,
    });
    expect(editRes.ok).toBe(true);
    expect(editRes.data!.item.currentStock).toBe(originalStock);
    expect(editRes.data!.item.photoUrl).toBe(SAMPLE_SUPABASE_URL);
    expect(editRes.data!.next.auditLogs[0]?.actionCode).toBe('EDIT_INVENTORY_ITEM');
    expect(evaluateDrift(editRes.data!.next)).toBe(0);

    // Clearing photo via null removes photoUrl cleanly without altering stock
    const clearRes = applyEditInventoryItem(editRes.data!.next, actor, {
      itemId: target.id,
      skuCode: target.skuCode,
      name: target.name,
      category: target.category,
      unit: target.unit,
      minStock: target.minStock,
      unitPriceRp: target.unitPriceRp,
      photoUrl: null,
    });
    expect(clearRes.ok).toBe(true);
    expect(clearRes.data!.item.photoUrl).toBeUndefined();
    expect(clearRes.data!.item.currentStock).toBe(originalStock);
    expect(JSON.stringify(clearRes.data!.item)).not.toContain('photoUrl');
    expect(evaluateDrift(clearRes.data!.next)).toBe(0);
  });

  it('propagates photoUrl in computeMinStockAlerts for both kain and inventory items', () => {
    const base = createInitialAloraState();
    const targetMotif = base.fabricMotifs[0];
    const targetItem = base.inventoryItems[0];

    const state = {
      ...base,
      fabricMotifs: base.fabricMotifs.map((m) =>
        m.id === targetMotif.id
          ? { ...m, minStockYards: 999_999, photoUrl: SAMPLE_SUPABASE_URL }
          : m
      ),
      inventoryItems: base.inventoryItems.map((i) =>
        i.id === targetItem.id
          ? {
              ...i,
              currentStock: 0,
              minStock: 100,
              photoUrl: SAMPLE_WEBP_DATA_URI,
            }
          : i
      ),
    };

    const alerts = computeMinStockAlerts(state);
    const kainAlert = alerts.find(
      (a) => a.source === 'kain' && a.code === targetMotif.motifCode
    );
    const invAlert = alerts.find(
      (a) => a.source === targetItem.category && a.code === targetItem.skuCode
    );

    expect(kainAlert?.photoUrl).toBe(SAMPLE_SUPABASE_URL);
    expect(invAlert?.photoUrl).toBe(SAMPLE_WEBP_DATA_URI);
  });

  it('evaluates storageQuota safe/warning/critical thresholds and catches QuotaExceededError explicitly', () => {
    const quota = 1000;
    const safe = measureLocalStorageQuota('a'.repeat(749), quota);
    const warning = measureLocalStorageQuota('a'.repeat(750), quota);
    const critical = measureLocalStorageQuota('a'.repeat(900), quota);

    expect(DEFAULT_LOCAL_STORAGE_QUOTA_BYTES).toBe(5 * 1024 * 1024);
    expect(safe.level).toBe('safe');
    expect(warning.level).toBe('warning');
    expect(warning.usagePercent).toBe(75);
    expect(critical.level).toBe('critical');
    expect(critical.usagePercent).toBe(90);

    const quotaErr = Object.assign(new Error('Storage full'), {
      name: 'QuotaExceededError',
      code: 22,
    });
    const fakeStorage = {
      length: 0,
      key: () => null,
      getItem: () => null,
      removeItem: () => undefined,
      clear: () => undefined,
      setItem: () => {
        throw quotaErr;
      },
    };
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: fakeStorage },
      configurable: true,
      writable: true,
    });

    const result = persistLocalStorageJson('alora_test_key', { ok: true });
    expect(result.ok).toBe(false);
    expect(result.quotaExceeded).toBe(true);
    expect(result.snapshot.level).toBe('critical');
  });
});
