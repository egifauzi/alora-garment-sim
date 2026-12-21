import React, { useMemo, useState } from 'react';
import { Maximize2, Minimize2, RotateCcw } from 'lucide-react';
import { GlossaryLinkedText } from './GlossaryLinkedText';
import { CauseEffectSlots } from './WholeSystemFlowCasesPanel';
import { UC_ACCESS_META, type UcAccessType, type UcActor, type UcCase, type UcGroup } from './wholeSystemFlowData';
import { resolveFlowGuideDataset, type FlowGuideFeatureFlags } from './wholeSystemFlowFilter';

export interface WholeSystemUseCaseSvgViewProps {
  printMode?: boolean;
  guideFlags?: FlowGuideFeatureFlags;
  selectedId?: string | null;
  onSelectId?: (id: string | null) => void;
  onGlossaryJump?: (code: string) => void;
}

const ACCESS_ORDER: readonly UcAccessType[] = ['input', 'control', 'monitor', 'physical'];

const GROUP_BANDS: ReadonlyArray<{ group: UcGroup; y: number; h: number; fill: string; stroke: string }> = [
  { group: 'hulu', y: 66, h: 186, fill: '#FAF8F4', stroke: '#D8D2C5' },
  { group: 'produksi', y: 255, h: 184, fill: '#FFFFFF', stroke: '#D8D2C5' },
  { group: 'hilir', y: 442, h: 120, fill: '#FAF8F4', stroke: '#D8D2C5' },
  { group: 'keuangan', y: 565, h: 124, fill: '#F5F3EC', stroke: '#C8C1B2' },
];

const GROUP_DOT: Record<UcGroup, string> = {
  hulu: '#0B1D3A',
  produksi: '#526071',
  hilir: '#3D6647',
  keuangan: '#B5895A',
};

function wrapTwoLines(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];
  const first: string[] = [];
  const second: string[] = [];
  for (const w of text.split(' ')) {
    const candidate = [...first, w].join(' ');
    if (second.length === 0 && candidate.length <= maxChars) first.push(w);
    else second.push(w);
  }
  return second.length > 0 ? [first.join(' '), second.join(' ')] : [text];
}

function renderStickIcon(cx: number, cy: number, stroke: string, dashed?: boolean): React.ReactNode {
  return (
    <g stroke={stroke} strokeWidth="1.55" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <circle cx={cx} cy={cy - 14} r="5.5" fill={dashed ? '#FAF8F4' : '#FFFFFF'} strokeDasharray={dashed ? '2.5 2' : undefined} />
      <path d={`M ${cx} ${cy - 8.5} L ${cx} ${cy + 5} M ${cx - 8} ${cy - 2.5} L ${cx + 8} ${cy - 2.5} M ${cx} ${cy + 5} L ${cx - 6.5} ${cy + 15.5} M ${cx} ${cy + 5} L ${cx + 6.5} ${cy + 15.5}`} />
    </g>
  );
}

const AccessLegend: React.FC<{ printMode?: boolean }> = ({ printMode = false }) => (
  <div className="space-y-1.5" data-testid="uc-access-legend">
    <ul className={`grid grid-cols-1 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2 ${printMode ? 'text-[#334155]' : 'text-alora-muted'}`}>
      {ACCESS_ORDER.map((type) => {
        const meta = UC_ACCESS_META[type];
        return (
          <li key={type} className="flex items-center gap-2">
            <svg width="36" height="8" viewBox="0 0 36 8" aria-hidden="true" className="shrink-0">
              <line x1="2" y1="4" x2="34" y2="4" stroke={meta.stroke} strokeWidth="2" strokeDasharray={meta.dash} strokeLinecap="round" />
            </svg>
            <span><strong className="font-semibold text-[#14171A]">{meta.label}:</strong> {meta.hint}</span>
          </li>
        );
      })}
    </ul>
    <p className={`text-xs ${printMode ? 'text-[#334155]' : 'text-alora-muted'}`}>
      Kiri = akun login di dalam SIM, kanan = mitra tanpa akun. Penanda Emas: 100% Rp Terbuka. Penanda Navy: Fisik 0% Rp.
      {printMode ? ' Catatan: Admin Gudang dapat diberi akses Inventory via akses tambahan.' : ''}
    </p>
  </div>
);

export const WholeSystemUseCaseSvgView: React.FC<WholeSystemUseCaseSvgViewProps> = ({
  printMode = false,
  guideFlags,
  selectedId: controlledId,
  onSelectId,
  onGlossaryJump,
}) => {
  const [internalId, setInternalId] = useState<string | null>(null);
  const [zoomDetail, setZoomDetail] = useState(false);
  const selectedId = onSelectId ? (controlledId ?? null) : internalId;
  const setSelectedId = (next: string | null): void => {
    if (onSelectId) onSelectId(next);
    else setInternalId(next);
  };

  const { ucUserActors, ucNonUserActors, ucCases, ucLinks } = useMemo(
    () => resolveFlowGuideDataset(guideFlags),
    [guideFlags?.enablePayrollModule, guideFlags?.enableMultiWarehouse],
  );

  const allActors = useMemo<readonly UcActor[]>(() => [...ucUserActors, ...ucNonUserActors], [ucUserActors, ucNonUserActors]);
  const actorMap = useMemo(() => new Map(allActors.map((a) => [a.id, a])), [allActors]);
  const caseMap = useMemo(() => new Map(ucCases.map((c) => [c.id, c])), [ucCases]);
  const activeSelection = printMode ? null : selectedId;

  const { relatedIds, relatedLinkIds } = useMemo(() => {
    const nodeSet = new Set<string>();
    const linkSet = new Set<string>();
    if (!activeSelection) return { relatedIds: nodeSet, relatedLinkIds: linkSet };
    nodeSet.add(activeSelection);
    for (const link of ucLinks) {
      if (link.actorId === activeSelection || link.caseId === activeSelection) {
        linkSet.add(link.id);
        nodeSet.add(link.actorId);
        nodeSet.add(link.caseId);
      }
    }
    return { relatedIds: nodeSet, relatedLinkIds: linkSet };
  }, [activeSelection, ucLinks]);

  const toggleSelect = (id: string): void => {
    if (!printMode) setSelectedId(selectedId === id ? null : id);
  };

  const selectedActor = activeSelection ? actorMap.get(activeSelection) ?? null : null;
  const selectedCase = activeSelection ? caseMap.get(activeSelection) ?? null : null;

  const relatedItems = useMemo(() => {
    if (!activeSelection) return [];
    return ucLinks
      .filter((l) => l.actorId === activeSelection || l.caseId === activeSelection)
      .map((l) => {
        if (l.actorId === activeSelection) {
          const target = caseMap.get(l.caseId);
          return { id: l.caseId, label: target ? `${target.code} ${target.title}` : l.caseId, note: l.note, accessType: l.accessType };
        }
        const target = actorMap.get(l.actorId);
        return { id: l.actorId, label: target ? `${target.name} (${target.pill})` : l.actorId, note: l.note, accessType: l.accessType };
      })
      .sort((a, b) => ACCESS_ORDER.indexOf(a.accessType) - ACCESS_ORDER.indexOf(b.accessType));
  }, [activeSelection, actorMap, caseMap, ucLinks]);

  const bindInteractive = (id: string, label: string) =>
    printMode
      ? {}
      : {
          role: 'button' as const,
          tabIndex: 0,
          'aria-pressed': activeSelection === id,
          'aria-label': label,
          className: 'cursor-pointer',
          onClick: () => toggleSelect(id),
          onKeyDown: (e: React.KeyboardEvent<SVGGElement>) => {
            if (e.key === 'Enter') { e.preventDefault(); toggleSelect(id); }
            else if (e.key === ' ') e.preventDefault();
          },
          onKeyUp: (e: React.KeyboardEvent<SVGGElement>) => {
            if (e.key === ' ') { e.preventDefault(); toggleSelect(id); }
          },
        };

  const svgElement = (
    <svg
      viewBox="0 0 1120 716"
      role={printMode ? 'img' : 'group'}
      aria-label="Peta Peran & Tugas SIM Alora Garment: 6 Peran Login, 10 Tugas Inti & 4 Mitra Fisik Tanpa Akun Login"
      className="block h-auto w-full select-none"
      style={!printMode && zoomDetail ? { minWidth: '1000px' } : undefined}
    >
      <rect x="0" y="0" width="1120" height="716" rx="16" fill="#FFFFFF" stroke="#C8C1B2" strokeWidth="1" />
      <text x="137" y="42" textAnchor="middle" fill="#0B1D3A" fontSize="11" fontWeight="700" letterSpacing="0.06em" fontFamily="Plus Jakarta Sans, Inter, sans-serif">
        6 AKTOR LOGIN (SIM)
      </text>
      <text x="983" y="42" textAnchor="middle" fill="#526071" fontSize="11" fontWeight="700" letterSpacing="0.06em" fontFamily="Plus Jakarta Sans, Inter, sans-serif">
        4 MITRA FISIK (TANPA AKUN)
      </text>

      <rect x="324" y="16" width="472" height="684" rx="14" fill="#FAF8F4" stroke="#C8C1B2" strokeWidth="1.2" />
      <path d="M 324 30 Q 324 16 338 16 L 782 16 Q 796 16 796 30 L 796 54 L 324 54 Z" fill="#0B1D3A" />
      <text x="560" y="39" textAnchor="middle" fill="#D4AF7A" fontSize="11.2" fontWeight="700" letterSpacing="0.07em" fontFamily="Plus Jakarta Sans, Inter, sans-serif">
        SISTEM INFORMASI MANAJEMEN ALORA GARMENT
      </text>

      {GROUP_BANDS.map((band) => (
        <rect key={band.group} x="336" y={band.y} width="448" height={band.h} rx="10" fill={band.fill} stroke={band.stroke} strokeWidth="1" />
      ))}

      {ucLinks.map((link) => {
        const actor = actorMap.get(link.actorId);
        const uc = caseMap.get(link.caseId);
        if (!actor || !uc) return null;
        const isUser = link.kind === 'user';
        const x1 = isUser ? 256 : 772;
        const y1 = isUser ? actor.y + 44 : uc.y + 24;
        const x2 = isUser ? 348 : 864;
        const y2 = isUser ? uc.y + 24 : actor.y + 56;
        const cx = (x1 + x2) / 2;
        const meta = UC_ACCESS_META[link.accessType];
        const highlighted = activeSelection !== null && relatedLinkIds.has(link.id);
        const opacity = activeSelection ? (highlighted ? 1 : 0.16) : link.accessType === 'monitor' ? 0.58 : 0.72;
        const strokeWidth = highlighted ? 2.1 : 1.4;
        return (
          <path
            key={link.id}
            data-access-type={link.accessType}
            d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
            fill="none"
            stroke={meta.stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={meta.dash}
            strokeLinecap="round"
            opacity={opacity}
          />
        );
      })}

      {ucUserActors.map((actor) => {
        const isSelected = activeSelection === actor.id;
        const isRelated = !activeSelection || relatedIds.has(actor.id);
        const subLines = wrapTwoLines(actor.subtitle, 28);
        const pillW = actor.canSeeRp ? 64 : 74;
        const accent = actor.canSeeRp ? '#B5895A' : '#0B1D3A';
        return (
          <g key={actor.id} opacity={isRelated ? 1 : 0.24} {...bindInteractive(actor.id, `Aktor Login ${actor.name}, akses ${actor.pill}`)}>
            {isSelected && <rect x="15" y={actor.y - 3} width="244" height="94" rx="13" fill="none" stroke="#B5895A" strokeWidth="2.5" />}
            <rect x="18" y={actor.y} width="238" height="88" rx="10" fill="#FFFFFF" stroke={isSelected ? '#0B1D3A' : '#C8C1B2'} strokeWidth={isSelected ? 1.8 : 1.15} />
            <rect x="19.5" y={actor.y + 10} width="3" height="68" rx="1.5" fill={accent} />
            {renderStickIcon(39, actor.y + 44, actor.canSeeRp ? '#7A5326' : '#0B1D3A')}
            <text x="59" y={actor.y + 25} fill="#14171A" fontSize="11.5" fontWeight="700" fontFamily="Plus Jakarta Sans, Inter, sans-serif">{actor.name}</text>
            <rect x="59" y={actor.y + 32} width={pillW} height="16" rx="8" fill="#F5F3EC" stroke={actor.canSeeRp ? '#B5895A' : '#C8C1B2'} strokeWidth="0.9" />
            <text x={59 + pillW / 2} y={actor.y + 43} textAnchor="middle" fill={actor.canSeeRp ? '#7A5326' : '#334155'} fontSize="8.8" fontWeight="700" fontFamily="Inter, sans-serif">{actor.pill}</text>
            <text x="59" y={actor.y + 63} fill="#526071" fontSize="9.2" fontWeight="500" fontFamily="Inter, sans-serif">
              {subLines.map((line, idx) => <tspan key={idx} x="59" dy={idx === 0 ? 0 : 11.5}>{line}</tspan>)}
            </text>
            <circle cx="256" cy={actor.y + 44} r="2.8" fill={accent} />
          </g>
        );
      })}

      {ucCases.map((uc: UcCase) => {
        const isSelected = activeSelection === uc.id;
        const isRelated = !activeSelection || relatedIds.has(uc.id);
        const dotColor = GROUP_DOT[uc.group];
        return (
          <g key={uc.id} opacity={isRelated ? 1 : 0.24} {...bindInteractive(uc.id, `${uc.code} ${uc.title} (${uc.groupLabel})`)}>
            {isSelected && <rect x="345" y={uc.y - 3} width="430" height="54" rx="27" fill="none" stroke="#B5895A" strokeWidth="2.5" />}
            <rect x="348" y={uc.y} width="424" height="48" rx="24" fill="#FFFFFF" stroke={isSelected ? '#0B1D3A' : '#C8C1B2'} strokeWidth={isSelected ? 1.8 : 1.15} />
            <rect x="360" y={uc.y + 14} width="54" height="20" rx="10" fill="#F5F3EC" stroke="#D8D2C5" strokeWidth="0.8" />
            <circle cx="370" cy={uc.y + 24} r="3" fill={dotColor} />
            <text x="392" y={uc.y + 27.5} textAnchor="middle" fill="#0B1D3A" fontSize="8.6" fontWeight="700" fontFamily="JetBrains Mono, monospace">{uc.code}</text>
            <text x="422" y={uc.y + 27.5} fill="#14171A" fontSize="10.7" fontWeight="700" fontFamily="Plus Jakarta Sans, Inter, sans-serif">{uc.title}</text>
            <circle cx="348" cy={uc.y + 24} r="2.5" fill="#0B1D3A" />
            <circle cx="772" cy={uc.y + 24} r="2.5" fill="#8C6A43" />
          </g>
        );
      })}

      {ucNonUserActors.map((partner) => {
        const isSelected = activeSelection === partner.id;
        const isRelated = !activeSelection || relatedIds.has(partner.id);
        const nameLines = wrapTwoLines(partner.name, 22);
        const subLines = wrapTwoLines(partner.subtitle, 26);
        return (
          <g key={partner.id} opacity={isRelated ? 1 : 0.24} {...bindInteractive(partner.id, `Mitra Tanpa Akun Login ${partner.name}`)}>
            {isSelected && <rect x="861" y={partner.y - 3} width="244" height="118" rx="13" fill="none" stroke="#B5895A" strokeWidth="2.5" />}
            <rect x="864" y={partner.y} width="238" height="112" rx="10" fill="#FAF8F4" stroke={isSelected ? '#0B1D3A' : '#928A7A'} strokeWidth={isSelected ? 1.8 : 1.25} strokeDasharray="5 3.5" />
            <circle cx="864" cy={partner.y + 56} r="2.8" fill="#8C6A43" />
            {renderStickIcon(885, partner.y + 56, '#8C6A43', true)}
            <rect x="905" y={partner.y + 12} width="72" height="16" rx="8" fill="#FFFFFF" stroke="#C8C1B2" strokeWidth="0.9" />
            <text x="941" y={partner.y + 23} textAnchor="middle" fill="#526071" fontSize="8.8" fontWeight="700" fontFamily="Inter, sans-serif">{partner.pill}</text>
            <text x="905" y={partner.y + 44} fill="#14171A" fontSize="11.2" fontWeight="700" fontFamily="Plus Jakarta Sans, Inter, sans-serif">
              {nameLines.map((line, idx) => <tspan key={idx} x="905" dy={idx === 0 ? 0 : 13.5}>{line}</tspan>)}
            </text>
            <text x="905" y={nameLines.length > 1 ? partner.y + 76 : partner.y + 66} fill="#526071" fontSize="9.3" fontWeight="500" fontFamily="Inter, sans-serif">
              {subLines.map((line, idx) => <tspan key={idx} x="905" dy={idx === 0 ? 0 : 12}>{line}</tspan>)}
            </text>
          </g>
        );
      })}
    </svg>
  );

  if (printMode) {
    return (
      <div className="space-y-2">
        {svgElement}
        <AccessLegend printMode />
      </div>
    );
  }

  const detailSubject = selectedActor ?? selectedCase;
  const inputterNames = selectedCase
    ? relatedItems.filter((item) => item.accessType === 'input' || item.accessType === 'control').map((item) => item.label).join(', ')
    : '';

  return (
    <div className="space-y-3 rounded-2xl border border-alora-border bg-white p-3.5 shadow-2xs sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-[#14171A]">Peta Peran &amp; Tugas Interaktif: 6 Peran Login, 10 Tugas Inti &amp; 4 Mitra Fisik</h3>
          <p className="text-xs text-alora-muted">Klik peran atau kapsul tugas untuk melihat siapa yang input, mengontrol, atau hanya memantau.</p>
        </div>
        <div className="alora-odd-last-full grid w-full grid-cols-2 items-center gap-1.5 sm:flex sm:w-auto">
          {activeSelection && (
            <button type="button" onClick={() => setSelectedId(null)} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-alora-border bg-alora-linen px-2 py-1.5 text-[0.6875rem] font-semibold text-[#14171A] hover:border-alora-gold sm:min-h-10 sm:px-3 sm:text-xs">
              <RotateCcw className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" />
              <span>Reset Sorotan</span>
            </button>
          )}
          <button type="button" onClick={() => setZoomDetail((prev) => !prev)} aria-pressed={zoomDetail} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-alora-navy/25 bg-alora-linen px-2 py-1.5 text-[0.6875rem] font-semibold text-alora-navy hover:border-alora-gold hover:bg-alora-gold-muted sm:min-h-10 sm:px-3 sm:text-xs">
            {zoomDetail ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span>{zoomDetail ? 'Tampilan Penuh' : 'Perbesar Detail'}</span>
          </button>
        </div>
      </div>

      <div
        className="w-full rounded-xl border border-alora-divider bg-alora-linen/50 p-2"
        style={{ overflowX: zoomDetail ? 'auto' : 'hidden', WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y' }}
      >
        {svgElement}
      </div>

      <AccessLegend />

      {detailSubject ? (
        <div className="rounded-xl border border-alora-gold/60 bg-white p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-alora-navy px-2 py-0.5 text-xs font-bold text-alora-gold-light">{selectedActor ? selectedActor.pill : selectedCase?.code}</span>
              <h4 className="font-display text-sm font-bold text-[#14171A]">
                Detail Alur &amp; Wewenang: {selectedActor ? selectedActor.name : selectedCase?.title}
              </h4>
            </div>
            <button type="button" onClick={() => setSelectedId(null)} className="min-h-11 rounded-lg border border-alora-border bg-alora-linen px-2.5 py-1 text-xs font-semibold text-[#14171A] hover:border-alora-gold sm:min-h-10">
              Reset Sorotan
            </button>
          </div>
          <CauseEffectSlots
            slots={[
              {
                label: 'Siapa Input & Data Masuk',
                body: (
                  <>
                    {inputterNames && <><strong className="font-semibold">{inputterNames}.</strong>{' '}</>}
                    <GlossaryLinkedText text={detailSubject.input} onJump={onGlossaryJump} />
                  </>
                ),
              },
              { label: 'Proses & Hitungan Sistem', body: <GlossaryLinkedText text={detailSubject.scope} onJump={onGlossaryJump} /> },
              { label: 'Output / Hasil', body: <GlossaryLinkedText text={detailSubject.output} onJump={onGlossaryJump} /> },
              { label: 'Diterima Siapa & Lanjut / Cabang', emphasis: true, body: <GlossaryLinkedText text={detailSubject.evidence} onJump={onGlossaryJump} /> },
            ]}
          />
          {relatedItems.length > 0 && (
            <div className="mt-3 space-y-1.5">
              <div className="text-xs font-semibold text-alora-muted">Terhubung dengan (berdasarkan jenis akses):</div>
              <div className="flex flex-wrap items-center gap-1.5">
                {relatedItems.map((item) => {
                  const meta = UC_ACCESS_META[item.accessType];
                  return (
                    <button
                      key={`${item.id}-${item.accessType}`}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className="inline-flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border border-alora-border bg-alora-linen/70 px-2.5 py-1.5 text-left text-xs font-medium text-[#14171A] hover:border-alora-gold sm:min-h-10"
                    >
                      <span
                        data-access-type={item.accessType}
                        className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.6875rem] font-semibold leading-tight"
                        style={{ backgroundColor: meta.pillBg, color: meta.pillText, borderColor: meta.pillBorder }}
                      >
                        {meta.badge}
                      </span>
                      <span>{item.label}{item.note ? ` — ${item.note}` : ''}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-alora-divider bg-alora-linen px-3.5 py-2.5 text-xs text-alora-muted">
          Klik salah satu dari 6 Peran Login, 10 Tugas Inti di dalam batas SIM, atau 4 Mitra Tanpa Akun Login untuk melihat jenis akses (Input, Kontrol, Pantau Saja, atau Serah Terima Fisik).
        </div>
      )}
    </div>
  );
};
