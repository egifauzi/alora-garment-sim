import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import appShellSrc from '../../features/auth/AppShell.tsx?raw';
import flowSvgSrc from '../../features/dashboard/WholeSystemFlowSvgView.tsx?raw';
import useCaseSvgSrc from '../../features/dashboard/WholeSystemUseCaseSvgView.tsx?raw';
import { CodeGlossarySection } from '../../features/dashboard/CodeGlossarySection';
import { CODE_GLOSSARY, CODE_GLOSSARY_GROUPS, glossaryEntryId } from '../../features/dashboard/codeGlossaryData';
import { GlossaryLinkedText } from '../../features/dashboard/GlossaryLinkedText';
import { WholeSystemFlowModal } from '../../features/dashboard/WholeSystemFlowModal';
import { WholeSystemFlowSvgView } from '../../features/dashboard/WholeSystemFlowSvgView';
import { WholeSystemUseCaseSvgView } from '../../features/dashboard/WholeSystemUseCaseSvgView';
import { FIELD_CASES, FLOW_STAGES, UC_LINKS } from '../../features/dashboard/wholeSystemFlowData';
import { resolveFlowGuideDataset } from '../../features/dashboard/wholeSystemFlowFilter';

const noop = (): void => undefined;

describe('R32.2 Panduan Editorial Upgrade, Clickable Glossary & Lazy-Load', () => {
  it('1. calibrates Panduan SVGs to calm architectural surfaces without rainbow pastel bands', () => {
    for (const forbiddenPastel of ['#EFF4EE', '#FBF5E8', '#F9F1EE', '#EEF2F7', '#F5EFE6']) {
      expect(flowSvgSrc).not.toContain(forbiddenPastel);
      expect(useCaseSvgSrc).not.toContain(forbiddenPastel);
    }
    const flowHtml = renderToStaticMarkup(React.createElement(WholeSystemFlowSvgView));
    expect(flowHtml).toContain('width="3"');
    expect(flowHtml).toContain('#FAF8F4');
    const ucHtml = renderToStaticMarkup(React.createElement(WholeSystemUseCaseSvgView));
    expect(ucHtml).toContain('#FAF8F4');
    expect(ucHtml).toContain('data-testid="uc-access-legend"');
  });

  it('2. distinguishes 4 relationship kinds (input, control, monitor, physical) in UC_LINKS & UseCase SVG', () => {
    const byId = new Map(UC_LINKS.map((l) => [l.id, l]));
    expect(byId.get('ul-ow-02')?.accessType).toBe('monitor');
    expect(byId.get('ul-kr-02')?.accessType).toBe('input');
    expect(byId.get('ul-ow-10')?.accessType).toBe('control');
    expect(byId.get('ul-ow-09')?.accessType).toBe('control');
    expect(byId.get('ul-fn-01')?.accessType).toBe('input');
    expect(byId.get('ul-fn-04')?.accessType).toBe('input');
    expect(byId.get('ul-fn-06')?.accessType).toBe('monitor');
    expect(byId.get('ul-fn-09')?.accessType).toBe('input');
    expect(byId.get('ul-fn-10')?.accessType).toBe('monitor');
    expect(byId.get('pl-sup-01')?.accessType).toBe('physical');

    const ownerSelectedHtml = renderToStaticMarkup(
      React.createElement(WholeSystemUseCaseSvgView, {
        guideFlags: { enablePayrollModule: true },
        selectedId: 'uc-act-owner',
        onSelectId: noop,
        onGlossaryJump: noop,
      }),
    );
    expect(ownerSelectedHtml).toContain('Input / Kerjakan');
    expect(ownerSelectedHtml).toContain('Kontrol / Pengaturan');
    expect(ownerSelectedHtml).toContain('Pantau Saja (Tanpa Input)');
    expect(ownerSelectedHtml).toContain('Serah Terima Fisik (Tanpa Login)');
    expect(ownerSelectedHtml).toContain('data-access-type="control"');
    expect(ownerSelectedHtml).toContain('data-access-type="monitor"');
    expect(ownerSelectedHtml).toContain('Kontrol / Sakelar');
    expect(ownerSelectedHtml).toContain('Pantau Saja');
  });

  it('3. renders 4 cause-and-effect slots and removes jargon (konservasi/Disposisi/bucket/settlement) in Panduan', () => {
    expect(FLOW_STAGES).toHaveLength(12);
    const modalHtml = renderToStaticMarkup(React.createElement(WholeSystemFlowModal, { open: true, onClose: noop }));
    expect(modalHtml).toContain('Siapa Input &amp; Data Masuk');
    expect(modalHtml).toContain('Proses &amp; Hitungan Sistem');
    expect(modalHtml).toContain('Output / Hasil');
    expect(modalHtml).toContain('Diterima Siapa &amp; Lanjut / Cabang');
    expect(modalHtml).toContain('8 Skenario Kasus Lapangan');

    const jargonRe = /konservasi|terkonservasi|disposisi|bucket aset|settlement retur/i;
    for (const enablePayrollModule of [false, true]) {
      const ds = resolveFlowGuideDataset({ enablePayrollModule, enableMultiWarehouse: false });
      expect(JSON.stringify(ds)).not.toMatch(jargonRe);
      const flowSvg = renderToStaticMarkup(React.createElement(WholeSystemFlowSvgView, { guideFlags: { enablePayrollModule } }));
      const ucSvg = renderToStaticMarkup(React.createElement(WholeSystemUseCaseSvgView, { guideFlags: { enablePayrollModule } }));
      expect(`${modalHtml} ${flowSvg} ${ucSvg}`).not.toMatch(jargonRe);
    }
  });

  it('4. expands Kamus Kode with operacional terms and makes terms clickable via GlossaryLinkedText', () => {
    expect(CODE_GLOSSARY_GROUPS.some((g) => g.id === 'operasional')).toBe(true);
    const codes = new Set(CODE_GLOSSARY.map((e) => e.code));
    for (const required of [
      'ALR-U', 'Majun', 'Selisih Rp 0', 'Cadangan Permak', 'Tindak Lanjut Reject',
      'Menunggu Nota', 'All Size', 'MIX', 'Grade A', 'Grade B', 'Rework',
      'CMT', 'COGS', 'Stock Opname', 'Oper Garapan', 'Titik Kancing',
    ]) {
      expect(codes.has(required)).toBe(true);
    }

    const linkedHtml = renderToStaticMarkup(
      React.createElement(GlossaryLinkedText, {
        text: 'Sisa Cadangan Permak dan Majun dicatat agar tetap Selisih Rp 0.',
        onJump: noop,
      }),
    );
    expect(linkedHtml).toContain('data-glossary-term="Cadangan Permak"');
    expect(linkedHtml).toContain('data-glossary-term="Majun"');
    expect(linkedHtml).toContain('data-glossary-term="Selisih Rp 0"');

    const glossaryHtml = renderToStaticMarkup(
      React.createElement(CodeGlossarySection, {
        focusCode: 'Majun',
        focusNonce: 1,
        returnLabel: 'Alur 12 Tahap',
        onReturn: noop,
      }),
    );
    expect(glossaryHtml).toContain(`id="${glossaryEntryId('Majun')}"`);
    expect(glossaryHtml).toContain('data-focused="true"');
    expect(glossaryHtml).toContain('data-testid="glossary-return-btn"');
    expect(glossaryHtml).toContain('Kembali ke Alur 12 Tahap');
  });

  it('5. expands FIELD_CASES to 8 scenarios and lazy-loads WholeSystemFlowModal in AppShell', () => {
    expect(FIELD_CASES).toHaveLength(8);
    expect(FIELD_CASES.map((c) => c[0])).toEqual(['01', '02', '03', '04', '05', '06', '07', '08']);
    expect(FIELD_CASES[5]?.[1]).toBe('Oper Garapan');
    expect(FIELD_CASES[6]?.[1]).toBe('Keluar Sebagian');
    expect(FIELD_CASES[7]?.[1]).toBe('Retur Sisa SPK & Opname');

    expect(appShellSrc).not.toMatch(/import\s+\{\s*WholeSystemFlowModal\s*\}\s+from/);
    expect(appShellSrc).toMatch(/lazy\(\s*\(\)\s*=>\s*import\(['"]\.\.\/dashboard\/WholeSystemFlowModal['"]\)/);
    expect(appShellSrc).toContain('{guideOpen && (');
    expect(appShellSrc).toContain('<Suspense');
    expect(appShellSrc).toContain('AloraSurfaceSkeleton');
  });
});
