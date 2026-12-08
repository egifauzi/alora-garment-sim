import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AloraLogo } from '../../components/brand/AloraLogo';
import { AloraPrintBrandLockup } from '../../components/brand/AloraPrintBrandLockup';
import { PrintA4Modal } from '../../components/shared/PrintA4Modal';
import { ThermalLabelModal } from '../../components/shared/ThermalLabelModal';
import {
  AloraSplashScreen,
  DEFAULT_SPLASH_DURATION_MS,
  REDUCED_MOTION_EXIT_DURATION_MS,
  REDUCED_MOTION_SPLASH_DURATION_MS,
  SETTLED_FRAME,
  SPLASH_EXIT_DURATION_MS,
} from '../../components/splash/AloraSplashScreen';
import { SPLASH_CHOREOGRAPHY_STYLES } from '../../components/splash/splashStyles';
import { createInitialAloraState } from '../../data/seedIndex';
import { GrnPrintA4Modal } from '../../features/finance-hpp/GrnPrintA4Modal';
import { SuratJalanReturPrintModal } from '../../features/gudang-kain/SuratJalanReturPrintModal';
import { PayrollPrintModal } from '../../features/payroll-borongan/PayrollPrintModal';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { SuratJalanRetur } from '../../types';
import { buildPayrollRangeSummary } from '../payrollEngine';
import { calculateFactoryValuation } from '../valuationEngine';

interface NodeFsModule {
  readFileSync(filePath: string, encoding: 'utf8'): string;
}

interface NodePathModule {
  dirname(filePath: string): string;
  join(...segments: string[]): string;
  resolve(...segments: string[]): string;
}

interface NodeUrlModule {
  fileURLToPath(url: string): string;
}

async function importNodeBuiltin<T>(specifier: string): Promise<T> {
  const mod: unknown = await import(/* @vite-ignore */ specifier);
  return mod as T;
}

async function resolveProjectPaths(): Promise<{
  fs: NodeFsModule;
  path: NodePathModule;
  srcRoot: string;
  repoRoot: string;
}> {
  const [fs, path, url] = await Promise.all([
    importNodeBuiltin<NodeFsModule>('node:fs'),
    importNodeBuiltin<NodePathModule>('node:path'),
    importNodeBuiltin<NodeUrlModule>('node:url'),
  ]);
  const here = path.dirname(url.fileURLToPath(import.meta.url));
  const srcRoot = path.resolve(here, '../..');
  const repoRoot = path.resolve(srcRoot, '..');
  return { fs, path, srcRoot, repoRoot };
}

function countLines(content: string): number {
  return content.replace(/\r?\n$/, '').split(/\r?\n/).length;
}

describe('R6 Global Print Brand Wordmark & R7 Splash Screen Choreography', () => {
  it('1. loads Cinzel (500;600;700) in index.html alongside the intact 7-weight operational font link', async () => {
    const { fs, path, repoRoot } = await resolveProjectPaths();
    const html = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf8');
    const links = [...html.matchAll(/href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)"/g)].map(
      (m) => m[1]
    );

    expect(links).toHaveLength(2);
    expect(links[0]).toContain('family=Cormorant+Garamond:wght@600');
    expect(links[0]).toContain('family=Inter:wght@400;500;600');
    expect(links[0]).toContain('family=JetBrains+Mono:wght@500');
    expect(links[0]).toContain('family=Plus+Jakarta+Sans:wght@600;700');
    expect(links[1]).toBe(
      'https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700&display=swap'
    );
  });

  it('2. renders AloraPrintBrandLockup variants & AloraLogo optical symmetry cleanly without altering SVG paths', () => {
    const a4HeaderHtml = renderToStaticMarkup(
      React.createElement(AloraPrintBrandLockup, {
        variant: 'a4-header',
        companyName: 'Alora Garment',
        address: 'Tasikmalaya, Jawa Barat',
        phone: '0812-2345-6789',
      })
    );
    expect(a4HeaderHtml).toContain('alora-brand-wordmark');
    expect(a4HeaderHtml).toContain('viewBox="0 0 120 120"');
    expect(a4HeaderHtml).toContain('width="54"');
    expect(a4HeaderHtml).toContain('height="54"');
    expect(a4HeaderHtml).toContain('h-9 w-px');
    expect(a4HeaderHtml).toContain('Telp: 0812-2345-6789');
    expect(a4HeaderHtml).not.toContain('font-editorial');

    const a4SlipHtml = renderToStaticMarkup(
      React.createElement(AloraPrintBrandLockup, {
        variant: 'a4-slip',
        companyName: 'Alora Garment',
        address: 'Tasikmalaya, Jawa Barat',
      })
    );
    expect(a4SlipHtml).toContain('alora-brand-wordmark');
    expect(a4SlipHtml).toContain('width="28"');
    expect(a4SlipHtml).toContain('height="28"');
    expect(a4SlipHtml).not.toContain('font-editorial');

    const thermalHtml = renderToStaticMarkup(
      React.createElement(AloraPrintBrandLockup, {
        variant: 'thermal',
      })
    );
    expect(thermalHtml).toContain('alora-brand-wordmark');
    expect(thermalHtml).toContain('ALORA GARMENT');
    expect(thermalHtml).toContain('width="18"');
    expect(thermalHtml).toContain('height="18"');
    expect(thermalHtml).not.toContain('<linearGradient');

    const stackedLogoHtml = renderToStaticMarkup(
      React.createElement(AloraLogo, {
        variant: 'navy',
        size: 'lg',
        layout: 'stacked',
        showWordmark: true,
      })
    );
    expect(stackedLogoHtml).toContain('viewBox="0 0 120 120"');
    expect(stackedLogoHtml).toContain('font-editorial');
    expect(stackedLogoHtml).toContain('alora-brand-wordmark');
    expect(stackedLogoHtml).toContain('pl-[0.20em]');
  });

  it('3. renders alora-brand-wordmark & 120x120 AloraLogo across PrintA4Modal, PayrollPrintModal (header + cut-slips), GrnPrintA4Modal, SuratJalanReturPrintModal, and ThermalLabelModal', () => {
    const seed = createInitialAloraState();

    const genericA4Html = renderToStaticMarkup(
      React.createElement(
        AloraStoreProvider,
        null,
        React.createElement(PrintA4Modal, {
          open: true,
          documentTitle: 'Dokumen Pengujian',
          documentCode: 'DOC-001',
          onClose: () => undefined,
          children: React.createElement('div', null, 'Isi dokumen'),
        })
      )
    );
    expect(genericA4Html).toContain('alora-brand-wordmark');
    expect(genericA4Html).toContain('viewBox="0 0 120 120"');
    expect(genericA4Html).toContain('width="54"');

    const payrollSummary = buildPayrollRangeSummary({
      ledger: seed.pieceRateLedger,
      workers: seed.workers,
      fromDate: '2026-01-01',
      toDate: '2026-12-31',
      includePaid: true,
    });
    const workerSlipCount = payrollSummary.tailors.length + payrollSummary.buttoners.length;
    expect(workerSlipCount).toBeGreaterThan(0);

    const payrollHtml = renderToStaticMarkup(
      React.createElement(
        AloraStoreProvider,
        null,
        React.createElement(PayrollPrintModal, {
          open: true,
          documentCode: 'PAY-20261207-001',
          subtitle: 'Periode Uji',
          summary: payrollSummary,
          companySettings: seed.companySettings,
          spks: seed.spks,
          models: seed.models,
          onClose: () => undefined,
        })
      )
    );
    const payrollWordmarkCount = (payrollHtml.match(/alora-brand-wordmark/g) ?? []).length;
    expect(payrollWordmarkCount).toBe(1 + workerSlipCount);
    expect(payrollHtml).toContain('width="54"');
    expect(payrollHtml).toContain('width="28"');
    expect(payrollHtml).toContain('viewBox="0 0 120 120"');

    const report = calculateFactoryValuation({
      models: seed.models,
      motifs: seed.fabricMotifs,
      rolls: seed.fabricRolls,
      spks: seed.spks,
      spkMotifs: seed.spkMotifs,
      qcInspections: seed.qcInspections,
      fgBatches: seed.fgBatches,
      outboundLogs: seed.outboundLogs,
      customerReturns: seed.customerReturns,
      inventoryItems: seed.inventoryItems,
      inventoryTransactions: seed.inventoryTransactions,
      pieceRateLedger: seed.pieceRateLedger,
      wasteLogs: seed.wasteLogs,
    });
    const grnHtml = renderToStaticMarkup(
      React.createElement(
        AloraStoreProvider,
        null,
        React.createElement(GrnPrintA4Modal, {
          open: true,
          report,
          assetRows: [{ bucket: 'Kain', physicalNote: '2 roll', amountRp: 9_500_000, category: 'fabric' }],
          totalOnHandAndClaimRp: 9_500_000,
          isBalanced: true,
          onClose: () => undefined,
        })
      )
    );
    expect(grnHtml).toContain('alora-brand-wordmark');
    expect(grnHtml).toContain('viewBox="0 0 120 120"');

    const sjSample: SuratJalanRetur = seed.suratJalanReturs[0] ?? {
      id: 'sj-test-1',
      sjNumber: 'SJR-TEST-001',
      supplierName: 'PT Tekstil Uji',
      rollIds: [seed.fabricRolls[0].id],
      status: 'karantina_retur',
      settlementType: 'pending',
      settlementAmountRp: 0,
      createdAt: '2026-12-07T08:00:00+07:00',
      notes: 'Uji cetak',
    };
    const sjHtml = renderToStaticMarkup(
      React.createElement(
        AloraStoreProvider,
        null,
        React.createElement(SuratJalanReturPrintModal, {
          sj: sjSample,
          rolls: [seed.fabricRolls[0]],
          motifMap: new Map(seed.fabricMotifs.map((m) => [m.id, m])),
          onClose: () => undefined,
        })
      )
    );
    expect(sjHtml).toContain('alora-brand-wordmark');
    expect(sjHtml).toContain('viewBox="0 0 120 120"');

    const thermalModalHtml = renderToStaticMarkup(
      React.createElement(ThermalLabelModal, {
        open: true,
        items: [
          {
            qrCode: 'ALR-ROLL-001',
            title: 'Polkadot Navy',
            subtitle: '60 yd • Rak A1',
            metaRight: '60 YD',
          },
        ],
        onClose: () => undefined,
      })
    );
    expect(thermalModalHtml).toContain('alora-brand-wordmark');
    expect(thermalModalHtml).toContain('viewBox="0 0 120 120"');
    expect(thermalModalHtml).toContain('width="18"');
    expect(thermalModalHtml).toContain('ALORA GARMENT');
  });

  it('4. enforces stacked ~5s splash lockup, masked stagger choreography, wavy gold thread loader (no %), bowed_silk_logo default, reduced-motion, and clean unmount contract', async () => {
    const { fs, path, srcRoot } = await resolveProjectPaths();
    const appSrc = fs.readFileSync(path.join(srcRoot, 'App.tsx'), 'utf8');
    const splashSrc = fs.readFileSync(
      path.join(srcRoot, 'components/splash/AloraSplashScreen.tsx'),
      'utf8'
    );
    const stylesSrc = fs.readFileSync(
      path.join(srcRoot, 'components/splash/splashStyles.ts'),
      'utf8'
    );
    const lockupSrc = fs.readFileSync(
      path.join(srcRoot, 'components/brand/AloraPrintBrandLockup.tsx'),
      'utf8'
    );

    expect(appSrc).not.toContain('alora_splash_seen_v1');
    expect(appSrc).not.toContain('sessionStorage');
    expect(appSrc).toContain('oncePerSession={false}');
    expect(appSrc).toContain('destinationContext="login"');
    expect(appSrc).toContain('destinationContext="app"');

    expect(SETTLED_FRAME).toBe(122);
    expect(DEFAULT_SPLASH_DURATION_MS).toBe(5250);
    expect(REDUCED_MOTION_SPLASH_DURATION_MS).toBe(1400);
    expect(SPLASH_EXIT_DURATION_MS).toBe(700);
    expect(REDUCED_MOTION_EXIT_DURATION_MS).toBe(220);
    expect(DEFAULT_SPLASH_DURATION_MS + SPLASH_EXIT_DURATION_MS).toBe(5950);

    expect(countLines(splashSrc)).toBeLessThanOrEqual(395);
    expect(countLines(stylesSrc)).toBeLessThanOrEqual(245);
    expect(countLines(lockupSrc)).toBeLessThanOrEqual(140);
    expect(splashSrc).toContain('if (!visible) return null;');
    expect(splashSrc).toContain('oncePerSession = false');
    expect(splashSrc).toContain('--alora-splash-center-shift');
    expect(splashSrc).toContain('ResizeObserver');
    expect(splashSrc).not.toContain('font-mono');

    expect(SPLASH_CHOREOGRAPHY_STYLES).toContain('--alora-splash-center-shift');
    expect(SPLASH_CHOREOGRAPHY_STYLES).toContain('900ms cubic-bezier(0.76, 0, 0.24, 1) 1900ms both');
    expect(SPLASH_CHOREOGRAPHY_STYLES).toContain('560ms cubic-bezier(0.16, 1, 0.3, 1) 2220ms both');
    expect(SPLASH_CHOREOGRAPHY_STYLES).toContain('860ms cubic-bezier(0.16, 1, 0.3, 1) 2440ms both');
    expect(SPLASH_CHOREOGRAPHY_STYLES).toContain('840ms cubic-bezier(0.16, 1, 0.3, 1) 2545ms both');
    expect(SPLASH_CHOREOGRAPHY_STYLES).toContain('800ms cubic-bezier(0.16, 1, 0.3, 1) 2680ms both');
    expect(SPLASH_CHOREOGRAPHY_STYLES).toContain('950ms cubic-bezier(0.42, 0, 0.58, 1) 3180ms 1 forwards');
    expect(SPLASH_CHOREOGRAPHY_STYLES).toContain('600ms cubic-bezier(0.16, 1, 0.3, 1) 750ms both');
    expect(SPLASH_CHOREOGRAPHY_STYLES).toContain('aloraSplashThreadFlow 1800ms linear infinite');
    expect(SPLASH_CHOREOGRAPHY_STYLES).toContain('aloraSplashThreadBreath 1350ms cubic-bezier(0.45, 0, 0.55, 1) infinite alternate');
    expect(SPLASH_CHOREOGRAPHY_STYLES).toContain('translate(-72px, 0)');
    expect(SPLASH_CHOREOGRAPHY_STYLES).toContain('transition-duration: 220ms;');
    expect(SPLASH_CHOREOGRAPHY_STYLES).toContain('@media (prefers-reduced-motion: reduce)');
    expect(SPLASH_CHOREOGRAPHY_STYLES).not.toContain('letter-spacing:');

    const splashHtml = renderToStaticMarkup(React.createElement(AloraSplashScreen));
    expect(splashHtml).toContain('data-splash-transition-effect="bowed_silk_logo"');
    expect(splashHtml).toContain('data-testid="alora-splash-lockup"');
    expect(splashHtml).toContain('data-testid="alora-splash-emblem"');
    expect(splashHtml).toContain('data-testid="alora-splash-wavy-divider"');
    expect(splashHtml).toContain('data-testid="alora-splash-text-stack"');
    expect(splashHtml).toContain('data-testid="alora-splash-wordmark-alora"');
    expect(splashHtml).toContain('data-testid="alora-splash-wordmark-garment"');
    expect(splashHtml).toContain('data-testid="alora-splash-subtitle"');
    expect(splashHtml).toContain('data-testid="alora-splash-loader"');
    expect(splashHtml).toContain('data-testid="alora-splash-tap-hint"');
    expect(splashHtml).toContain('alora-splash-emblem-shift');
    expect(splashHtml).toContain('alora-splash-thread-flow');
    expect(splashHtml).toContain('alora-splash-thread-breath');
    expect(splashHtml).toContain('viewBox="0 0 216 18"');
    expect(splashHtml).toContain('spreadMethod="repeat"');
    expect(splashHtml).toContain('stop-color="#FFF2D1"');
    expect(splashHtml).toContain('>ALORA<');
    expect(splashHtml).toContain('>GARMENT<');
    expect(splashHtml).toContain('Inventory &amp; Production System');
    expect(splashHtml).toContain('Menyiapkan ruang kerja Alora Garment');
    expect(splashHtml).toContain('Ketuk di mana saja untuk melanjutkan');
    expect(splashHtml).toContain('font-editorial');
    expect(splashHtml).toContain('alora-brand-wordmark');
    expect(splashHtml).toContain('whitespace-nowrap');
    expect(splashHtml).not.toContain('Lewati');
    expect(splashHtml).not.toContain('alora-splash-spinner');
    expect(splashHtml).not.toContain('Memuat ruang kerja...');
    expect(splashHtml).not.toContain('font-mono');
    const loaderStart = splashHtml.indexOf('<div data-testid="alora-splash-loader"');
    const loaderEnd = splashHtml.indexOf('<div data-testid="alora-splash-tap-hint"');
    const loaderSection = splashHtml.slice(loaderStart, loaderEnd);
    const loaderText = loaderSection.replace(/<[^>]+>/g, '').trim();
    expect(loaderText).toBe('Menyiapkan ruang kerja Alora Garment');
    expect(loaderText).not.toContain('%');
  });
});
