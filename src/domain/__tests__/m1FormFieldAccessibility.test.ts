import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { ListSearchBar } from '../../components/shared';
import { createInitialAloraState, createRichDemoAloraState } from '../../data/seedIndex';
import { LoginPage } from '../../features/auth/LoginPage';
import { PengaturanPage } from '../../features/auth/PengaturanPage';
import { PayrollBoronganPage } from '../../features/payroll-borongan/PayrollBoronganPage';
import { PayrollWorkerDesktopTable } from '../../features/payroll-borongan/PayrollWorkerDesktopTable';
import { WorkerMobileLedgerCards } from '../../features/payroll-borongan/WorkerMobileLedgerCards';
import { FinalQcButtoningSelector } from '../../features/produksi-wip/FinalQcButtoningSelector';
import { TabFinalQcSortir } from '../../features/produksi-wip/TabFinalQcSortir';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { ButtoningAssignment, UserRole } from '../../types';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

interface NodeDirEntry { name: string; isDirectory(): boolean; isFile(): boolean; }
interface NodeFsModule {
  readdirSync(dir: string, options: { withFileTypes: true }): NodeDirEntry[];
  readFileSync(filePath: string, encoding: 'utf8'): string;
}
interface NodePathModule {
  dirname(filePath: string): string;
  join(...segments: string[]): string;
  relative(from: string, to: string): string;
  resolve(...segments: string[]): string;
}
interface NodeUrlModule { fileURLToPath(url: string): string; }

async function importNodeBuiltin<T>(specifier: string): Promise<T> {
  const mod: unknown = await import(/* @vite-ignore */ specifier);
  return mod as T;
}

function scanJsxOpeningTags(source: string, tagNames: ReadonlySet<string>): Array<{ tag: string; raw: string; index: number }> {
  const results: Array<{ tag: string; raw: string; index: number }> = [];
  const re = /<([A-Za-z][A-Za-z0-9]*)\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    const tag = m[1];
    if (!tagNames.has(tag)) continue;
    let i = m.index + m[0].length;
    let braceDepth = 0;
    let quote: '"' | "'" | '`' | null = null;
    while (i < source.length) {
      const ch = source[i];
      if (quote) {
        if (ch === '\\') { i += 2; continue; }
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'" || ch === '`') quote = ch;
      else if (ch === '{') braceDepth += 1;
      else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
      else if (ch === '>' && braceDepth === 0) {
        results.push({ tag, raw: source.slice(m.index, i + 1), index: m.index });
        break;
      }
      i += 1;
    }
  }
  return results;
}

function parseHtmlAttrs(tagRaw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /\b([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:="([^"]*)"|='([^']*)')?/g;
  const body = tagRaw.replace(/^<[a-zA-Z0-9]+\b/, '').replace(/\/?>$/, '');
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(body)) !== null) attrs[m[1]] = m[2] ?? m[3] ?? 'true';
  return attrs;
}

const CLEAN_AUDIT = { duplicateIds: [], unlabeledControls: [], missingIdOrName: [], brokenLabels: [] };

function auditRenderedFormHtml(html: string) {
  const idCounts = new Map<string, number>();
  const labelableIds = new Set<string>();
  const tagRe = /<([a-zA-Z0-9]+)\b[^>]*>/g;
  let tm: RegExpExecArray | null;
  while ((tm = tagRe.exec(html)) !== null) {
    const tag = tm[1].toLowerCase();
    const attrs = parseHtmlAttrs(tm[0]);
    if (attrs.id) {
      idCounts.set(attrs.id, (idCounts.get(attrs.id) ?? 0) + 1);
      if (['input', 'textarea', 'select', 'button'].includes(tag)) labelableIds.add(attrs.id);
    }
  }
  const duplicateIds = Array.from(idCounts.entries()).filter(([, c]) => c > 1).map(([id, c]) => `${id} (${c}x)`);

  const labelForTargets = new Set<string>();
  const brokenLabels: string[] = [];
  const nestedLabeledControlIds = new Set<string>();
  const labelBlockRe = /<label\b([^>]*)>([\s\S]*?)<\/label>/gi;
  let lm: RegExpExecArray | null;
  while ((lm = labelBlockRe.exec(html)) !== null) {
    const attrs = parseHtmlAttrs(`<label ${lm[1]}>`);
    const inner = lm[2];
    const nestedCtrl = inner.match(/<(?:input|textarea|select|button)\b[^>]*>/i);
    if (attrs.for) {
      labelForTargets.add(attrs.for);
      if (!labelableIds.has(attrs.for)) brokenLabels.push(`label[for="${attrs.for}"]`);
    } else if (!nestedCtrl) {
      brokenLabels.push(`orphan <label>${inner.slice(0, 40)}`);
    }
    if (nestedCtrl) {
      const nestedAttrs = parseHtmlAttrs(nestedCtrl[0]);
      if (nestedAttrs.id) nestedLabeledControlIds.add(nestedAttrs.id);
    }
  }

  const missingIdOrName: string[] = [];
  const unlabeledControls: string[] = [];
  const ctrlRe = /<(input|textarea|select)\b[^>]*>/gi;
  let cm: RegExpExecArray | null;
  while ((cm = ctrlRe.exec(html)) !== null) {
    const tag = cm[1].toLowerCase();
    const attrs = parseHtmlAttrs(cm[0]);
    const type = (attrs.type ?? 'text').toLowerCase();
    if (tag === 'input' && ['hidden', 'button', 'submit', 'reset'].includes(type)) continue;
    if (!attrs.id || !attrs.name) { missingIdOrName.push(cm[0]); continue; }
    if (!labelForTargets.has(attrs.id) && !nestedLabeledControlIds.has(attrs.id)) {
      unlabeledControls.push(`${tag}#${attrs.id}[name="${attrs.name}"]`);
    }
  }
  return { duplicateIds, unlabeledControls, missingIdOrName, brokenLabels };
}

function renderWithSession(dataset: AloraDataset, role: UserRole, el: React.ReactElement): string {
  const user = dataset.users.find((u) => u.role === role)!;
  const mem = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', user.id],
    ['alora_garment_preset_v1', 'ringkas'],
  ]);
  const fakeStorage = {
    get length() { return mem.size; },
    key: (i: number) => Array.from(mem.keys())[i] ?? null,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => mem.clear(),
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: fakeStorage, sessionStorage: fakeStorage, scrollTo: () => {} },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, el));
}

describe('M1 — Repo-Wide Chromium DevTools Form Field Accessibility & Priority Surfaces', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('1. Source-wide TSX invariant: 0 <input>/<textarea>/<select> missing id/name/autoComplete and 0 orphan <label> across all src/**/*.tsx', async () => {
    const [fs, path, url] = await Promise.all([
      importNodeBuiltin<NodeFsModule>('node:fs'),
      importNodeBuiltin<NodePathModule>('node:path'),
      importNodeBuiltin<NodeUrlModule>('node:url'),
    ]);
    const srcRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
    const walkTsx = (dir: string, acc: string[] = []): string[] => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) walkTsx(full, acc);
        else if (ent.isFile() && ent.name.endsWith('.tsx')) acc.push(full);
      }
      return acc;
    };

    const tsxFiles = walkTsx(srcRoot);
    expect(tsxFiles.length).toBeGreaterThanOrEqual(130);
    const violations: string[] = [];

    for (const file of tsxFiles) {
      const rel = path.relative(srcRoot, file);
      const content = fs.readFileSync(file, 'utf8');
      for (const { tag, raw, index } of scanJsxOpeningTags(content, new Set(['input', 'textarea', 'select']))) {
        if (/\{\s*\.\.\./.test(raw)) continue;
        const line = content.slice(0, index).split('\n').length;
        const typeMatch = raw.match(/\btype="([^"]+)"/);
        const inputType = typeMatch ? typeMatch[1] : 'text';
        if (tag === 'input' && ['hidden', 'button', 'submit', 'reset'].includes(inputType)) continue;
        if (!/\bid=/.test(raw)) violations.push(`${rel}:${line} <${tag}> missing id`);
        if (!/\bname=/.test(raw)) violations.push(`${rel}:${line} <${tag}> missing name`);
        if (tag === 'input' && (!typeMatch || ['text', 'search', 'tel', 'email', 'password', 'url'].includes(inputType)) && !/\bautoComplete=/.test(raw)) {
          violations.push(`${rel}:${line} <input> missing autoComplete`);
        }
      }
      for (const { raw, index } of scanJsxOpeningTags(content, new Set(['label']))) {
        if (/\bhtmlFor=/.test(raw) || raw.endsWith('/>')) continue;
        const closeIdx = content.indexOf('</label>', index + raw.length);
        if (closeIdx === -1) continue;
        const inner = content.slice(index + raw.length, closeIdx);
        if (!/<(?:input|textarea|select|NumericInput|AloraSelect|MotifCombobox)\b/.test(inner)) {
          violations.push(`${rel}:${content.slice(0, index).split('\n').length} orphan <label>`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('2. SSR Priority Surface #1 & #2: Final QC (TabFinalQcSortir + Buttoning Selector) & ListSearchBar have 100% unique IDs, names, and matching labels', () => {
    const seed = createInitialAloraState();
    const qcHtml = renderToStaticMarkup(
      React.createElement(TabFinalQcSortir, {
        canWrite: true, canPrintQr: true, spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
        fabricMotifs: seed.fabricMotifs, workers: seed.workers, sewingAssignments: seed.sewingAssignments,
        buttoningAssignments: seed.buttoningAssignments, qcInspections: seed.qcInspections,
        pieceRateLedger: seed.pieceRateLedger, remnantPermakStocks: seed.remnantPermakStocks,
        customerReturns: seed.customerReturns, fgBatches: seed.fgBatches,
        onRecordQcInspection: () => ({ ok: true, message: 'ok' }),
        onResolveCustomerReturnQc: () => ({ ok: true, message: 'ok' }),
        onPrintThermalLabels: () => {}, onFeedback: () => {},
      }),
    );
    expect(auditRenderedFormHtml(qcHtml)).toEqual(CLEAN_AUDIT);
    for (const expectedId of [
      'final-qc-grade-a', 'final-qc-rework-seam', 'final-qc-rework-panel', 'final-qc-permak-meters',
      'final-qc-gradeb-cacat-kain', 'final-qc-gradeb-habis-bahan', 'final-qc-gradeb-rework',
      'final-qc-gradeb-kesalahan-penjahit', 'final-qc-gradeb-note', 'final-qc-reject-pcs',
      'final-qc-reject-note', 'final-qc-notes',
    ]) {
      expect(qcHtml).toContain(`id="${expectedId}"`);
      expect(qcHtml).toContain(`for="${expectedId}"`);
    }

    const extraBtn: ButtoningAssignment = { ...seed.buttoningAssignments[1], id: 'btn-extra-fifo', qtyPcs: 10 };
    const btnSelHtml = renderToStaticMarkup(
      React.createElement(FinalQcButtoningSelector, {
        titikKancing: 5, spkMotifId: seed.buttoningAssignments[1].spkMotifId,
        buttoningAssignments: [...seed.buttoningAssignments, extraBtn], qcInspections: seed.qcInspections,
        pieceRateLedger: seed.pieceRateLedger, workers: seed.workers, value: '', onChange: () => {}, defaultOpen: true,
      }),
    );
    expect(auditRenderedFormHtml(btnSelHtml)).toEqual(CLEAN_AUDIT);

    const dualSearchHtml = renderToStaticMarkup(
      React.createElement(
        'div', null,
        React.createElement(ListSearchBar, { value: '', onChange: () => {}, ariaLabel: 'Cari daftar pertama' }),
        React.createElement(ListSearchBar, { value: 'tes', onChange: () => {}, ariaLabel: 'Cari daftar kedua' }),
      ),
    );
    expect(auditRenderedFormHtml(dualSearchHtml)).toEqual(CLEAN_AUDIT);
  });

  it('3. SSR Priority Surface #3 & #4 + Baselines: Tarif/Koreksi Desktop+Mobile simultaneous mount, PengaturanPage, LoginPage & Ringkas/Kaya Rp 0 drift', () => {
    const ringkas = createInitialAloraState();
    const finance = ringkas.users.find((u) => u.role === 'admin_finance')!;
    const prl002 = ringkas.pieceRateLedger.find((r) => r.id === 'prl-002')!;
    const maps = {
      spkMap: new Map(ringkas.spks.map((s) => [s.id, s])),
      spkMotifMap: new Map(ringkas.spkMotifs.map((m) => [m.id, m])),
      modelMap: new Map(ringkas.models.map((m) => [m.id, m])),
      motifMap: new Map(ringkas.fabricMotifs.map((f) => [f.id, f])),
    };
    const activeDraft = { rowId: prl002.id, unitRateRp: '6500', adjustmentRp: '-1300', adjustmentNote: 'Koreksi -20%' };

    const combinedTariffHtml = renderToStaticMarkup(
      React.createElement(
        'div', null,
        React.createElement(WorkerMobileLedgerCards, {
          rows: ringkas.pieceRateLedger, isButtonSection: false, draft: activeDraft, ...maps,
          currentUser: finance, companySettings: ringkas.companySettings,
          onBeginEdit: () => {}, onChangeDraft: () => {}, onSaveEdit: () => {},
        }),
        React.createElement(PayrollWorkerDesktopTable, {
          rows: ringkas.pieceRateLedger, isButtonSection: false, draft: activeDraft, ...maps,
          currentUser: finance, companySettings: ringkas.companySettings,
          onBeginEdit: () => {}, onChangeDraft: () => {}, onSaveEdit: () => {},
        }),
      ),
    );
    expect(auditRenderedFormHtml(combinedTariffHtml)).toEqual(CLEAN_AUDIT);
    for (const id of [
      `payroll-desktop-rate-${prl002.id}`, `payroll-desktop-adj-${prl002.id}`, `payroll-desktop-note-${prl002.id}`,
      `payroll-mobile-rate-${prl002.id}`, `payroll-mobile-adj-${prl002.id}`, `payroll-mobile-note-${prl002.id}`,
    ]) {
      expect(combinedTariffHtml).toContain(`id="${id}"`);
    }

    expect(auditRenderedFormHtml(renderWithSession(ringkas, 'admin_finance', React.createElement(PayrollBoronganPage)))).toEqual(CLEAN_AUDIT);

    const settingsHtml = renderWithSession(ringkas, 'owner', React.createElement(PengaturanPage));
    expect(auditRenderedFormHtml(settingsHtml)).toEqual(CLEAN_AUDIT);
    expect(settingsHtml).toContain('name="companyName"');
    expect(settingsHtml).toMatch(/autocomplete="organization"/i);
    expect(settingsHtml).toContain('name="companyPhone"');
    expect(settingsHtml).toMatch(/autocomplete="tel"/i);
    expect(settingsHtml).toContain('name="companyAddress"');
    expect(settingsHtml).toMatch(/autocomplete="street-address"/i);

    const loginHtml = renderWithSession(ringkas, 'owner', React.createElement(LoginPage));
    expect(auditRenderedFormHtml(loginHtml)).toEqual(CLEAN_AUDIT);
    expect(loginHtml).toContain('name="username"');
    expect(loginHtml).toMatch(/autocomplete="username"/i);
    expect(loginHtml).toContain('name="pinCode"');
    expect(loginHtml).toMatch(/autocomplete="current-password"/i);

    for (const [dataset, expectedRp, expectedPcs] of [
      [ringkas, 18_074_200, 150],
      [createRichDemoAloraState(), 77_145_819, 445],
    ] as const) {
      const rep = calculateFactoryValuation({
        models: dataset.models, motifs: dataset.fabricMotifs, rolls: dataset.fabricRolls,
        suratJalanReturs: dataset.suratJalanReturs, spks: dataset.spks, spkMotifs: dataset.spkMotifs,
        qcInspections: dataset.qcInspections, fgBatches: dataset.fgBatches, outboundLogs: dataset.outboundLogs,
        customerReturns: dataset.customerReturns, inventoryItems: dataset.inventoryItems,
        inventoryTransactions: dataset.inventoryTransactions, pieceRateLedger: dataset.pieceRateLedger,
        wasteLogs: dataset.wasteLogs,
      });
      expect(getReconciledAssetDisplayBuckets(rep).totalFactoryAssetRp).toBe(expectedRp);
      expect(dataset.spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0)).toBe(expectedPcs);
      expect(rep.conservationDriftExactRp).toBe(0);
    }
  });
});
