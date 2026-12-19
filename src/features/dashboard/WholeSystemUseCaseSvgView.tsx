import React, { useMemo, useState } from 'react';
import { Maximize2, Minimize2, RotateCcw } from 'lucide-react';
import type { UcActor, UcCase, UcGroup } from './wholeSystemFlowData';
import { resolveFlowGuideDataset, type FlowGuideFeatureFlags } from './wholeSystemFlowFilter';

export interface WholeSystemUseCaseSvgViewProps {
  printMode?: boolean;
  guideFlags?: FlowGuideFeatureFlags;
}

const GROUP_BANDS: ReadonlyArray<{ group: UcGroup; y: number; h: number; fill: string; stroke: string }> = [
  { group: 'hulu', y: 66, h: 186, fill: '#F5F3EC', stroke: '#DFDAD0' },
  { group: 'produksi', y: 255, h: 184, fill: '#FFFFFF', stroke: '#DFDAD0' },
  { group: 'hilir', y: 442, h: 120, fill: '#EFF4EE', stroke: '#C6D7C4' },
  { group: 'keuangan', y: 565, h: 124, fill: '#F5EFE6', stroke: '#DFCFAF' },
];

const GROUP_BADGE: Record<UcGroup, { bg: string; text: string }> = {
  hulu: { bg: '#0B1D3A', text: '#D4AF7A' },
  produksi: { bg: '#23436E', text: '#FFFFFF' },
  hilir: { bg: '#3D6647', text: '#FFFFFF' },
  keuangan: { bg: '#7A5326', text: '#FFFFFF' },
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
    <g stroke={stroke} strokeWidth="1.65" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <circle cx={cx} cy={cy - 14} r="5.5" fill={dashed ? '#F5F3EC' : '#FFFFFF'} strokeDasharray={dashed ? '2.5 2' : undefined} />
      <path d={`M ${cx} ${cy - 8.5} L ${cx} ${cy + 5} M ${cx - 8} ${cy - 2.5} L ${cx + 8} ${cy - 2.5} M ${cx} ${cy + 5} L ${cx - 6.5} ${cy + 15.5} M ${cx} ${cy + 5} L ${cx + 6.5} ${cy + 15.5}`} />
    </g>
  );
}

export const WholeSystemUseCaseSvgView: React.FC<WholeSystemUseCaseSvgViewProps> = ({ printMode = false, guideFlags }) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoomDetail, setZoomDetail] = useState(false);
  const { ucUserActors, ucNonUserActors, ucCases, ucLinks } = useMemo(() => resolveFlowGuideDataset(guideFlags), [guideFlags?.enablePayrollModule, guideFlags?.enableMultiWarehouse]);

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
    if (!printMode) setSelectedId((prev) => (prev === id ? null : id));
  };

  const selectedActor = activeSelection ? actorMap.get(activeSelection) ?? null : null;
  const selectedCase = activeSelection ? caseMap.get(activeSelection) ?? null : null;

  const relatedItems = useMemo(() => {
    if (!activeSelection) return [];
    return ucLinks.filter((l) => l.actorId === activeSelection || l.caseId === activeSelection).map((l) => {
      if (l.actorId === activeSelection) {
        const target = caseMap.get(l.caseId);
        return { id: l.caseId, label: target ? `${target.code} ${target.title}` : l.caseId, note: l.note };
      }
      const target = actorMap.get(l.actorId);
      return { id: l.actorId, label: target ? `${target.name} (${target.pill})` : l.actorId, note: l.note };
    });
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
      <text x="983" y="42" textAnchor="middle" fill="#7A5326" fontSize="11" fontWeight="700" letterSpacing="0.06em" fontFamily="Plus Jakarta Sans, Inter, sans-serif">
        4 MITRA FISIK (TANPA AKUN)
      </text>

      <rect x="324" y="16" width="472" height="684" rx="14" fill="#FAF9F5" stroke="#0B1D3A" strokeWidth="1.8" />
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
        const highlighted = activeSelection !== null && relatedLinkIds.has(link.id);
        const opacity = activeSelection ? (highlighted ? 1 : 0.24) : isUser ? 0.55 : 0.78;
        const stroke = highlighted ? (isUser ? '#0B1D3A' : '#B5895A') : isUser ? '#526071' : '#7A5326';
        return (
          <path key={link.id} d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`} fill="none" stroke={stroke} strokeWidth={highlighted ? 2.4 : 1.35} strokeDasharray={isUser ? undefined : '5 3.5'} strokeLinecap="round" opacity={opacity} />
        );
      })}

      {ucUserActors.map((actor) => {
        const isSelected = activeSelection === actor.id;
        const isRelated = !activeSelection || relatedIds.has(actor.id);
        const subLines = wrapTwoLines(actor.subtitle, 28);
        const pillW = actor.canSeeRp ? 64 : 74;
        return (
          <g key={actor.id} opacity={isRelated ? 1 : 0.24} {...bindInteractive(actor.id, `Aktor Login ${actor.name}, akses ${actor.pill}`)}>
            {isSelected && <rect x="15" y={actor.y - 3} width="244" height="94" rx="13" fill="none" stroke="#B5895A" strokeWidth="2.8" />}
            <rect x="18" y={actor.y} width="238" height="88" rx="10" fill="#FFFFFF" stroke={isSelected ? '#0B1D3A' : actor.canSeeRp ? '#B5895A' : '#0B1D3A'} strokeWidth={isSelected ? 2 : 1.3} />
            {renderStickIcon(38, actor.y + 44, actor.canSeeRp ? '#7A5326' : '#0B1D3A')}
            <text x="58" y={actor.y + 25} fill="#14171A" fontSize="11.5" fontWeight="700" fontFamily="Plus Jakarta Sans, Inter, sans-serif">{actor.name}</text>
            <rect x="58" y={actor.y + 32} width={pillW} height="16" rx="8" fill={actor.canSeeRp ? '#F5EFE6' : '#EEF2F7'} stroke={actor.canSeeRp ? '#B5895A' : '#9BAEC5'} strokeWidth="0.9" />
            <text x={58 + pillW / 2} y={actor.y + 43} textAnchor="middle" fill={actor.canSeeRp ? '#7A5326' : '#122642'} fontSize="8.8" fontWeight="700" fontFamily="Inter, sans-serif">{actor.pill}</text>
            <text x="58" y={actor.y + 63} fill="#334155" fontSize="9.2" fontWeight="500" fontFamily="Inter, sans-serif">
              {subLines.map((line, idx) => <tspan key={idx} x="58" dy={idx === 0 ? 0 : 11.5}>{line}</tspan>)}
            </text>
            <circle cx="256" cy={actor.y + 44} r="3" fill={actor.canSeeRp ? '#B5895A' : '#0B1D3A'} />
          </g>
        );
      })}

      {ucCases.map((uc: UcCase) => {
        const isSelected = activeSelection === uc.id;
        const isRelated = !activeSelection || relatedIds.has(uc.id);
        const badge = GROUP_BADGE[uc.group];
        return (
          <g key={uc.id} opacity={isRelated ? 1 : 0.24} {...bindInteractive(uc.id, `${uc.code} ${uc.title} (${uc.groupLabel})`)}>
            {isSelected && <rect x="345" y={uc.y - 3} width="430" height="54" rx="27" fill="none" stroke="#B5895A" strokeWidth="2.8" />}
            <rect x="348" y={uc.y} width="424" height="48" rx="24" fill="#FFFFFF" stroke={isSelected ? '#0B1D3A' : '#928A7A'} strokeWidth={isSelected ? 2 : 1.25} />
            <rect x="360" y={uc.y + 14} width="48" height="20" rx="10" fill={badge.bg} />
            <text x="384" y={uc.y + 27.5} textAnchor="middle" fill={badge.text} fontSize="8.8" fontWeight="700" fontFamily="JetBrains Mono, monospace">{uc.code}</text>
            <text x="418" y={uc.y + 27.5} fill="#14171A" fontSize="10.8" fontWeight="700" fontFamily="Plus Jakarta Sans, Inter, sans-serif">{uc.title}</text>
            <circle cx="348" cy={uc.y + 24} r="2.6" fill="#0B1D3A" />
            <circle cx="772" cy={uc.y + 24} r="2.6" fill="#7A5326" />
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
            {isSelected && <rect x="861" y={partner.y - 3} width="244" height="118" rx="13" fill="none" stroke="#B5895A" strokeWidth="2.8" />}
            <rect x="864" y={partner.y} width="238" height="112" rx="10" fill="#F5F3EC" stroke={isSelected ? '#0B1D3A' : '#7A5326'} strokeWidth={isSelected ? 2 : 1.4} strokeDasharray="5 3.5" />
            <circle cx="864" cy={partner.y + 56} r="3" fill="#7A5326" />
            {renderStickIcon(885, partner.y + 56, '#7A5326', true)}
            <rect x="905" y={partner.y + 12} width="72" height="16" rx="8" fill="#F5EFE6" stroke="#B5895A" strokeWidth="0.9" />
            <text x="941" y={partner.y + 23} textAnchor="middle" fill="#7A5326" fontSize="8.8" fontWeight="700" fontFamily="Inter, sans-serif">{partner.pill}</text>
            <text x="905" y={partner.y + 44} fill="#14171A" fontSize="11.2" fontWeight="700" fontFamily="Plus Jakarta Sans, Inter, sans-serif">
              {nameLines.map((line, idx) => <tspan key={idx} x="905" dy={idx === 0 ? 0 : 13.5}>{line}</tspan>)}
            </text>
            <text x="905" y={nameLines.length > 1 ? partner.y + 76 : partner.y + 66} fill="#334155" fontSize="9.3" fontWeight="500" fontFamily="Inter, sans-serif">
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
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#334155]">
          <span>Garis solid kiri: interaksi akun login di dalam SIM Alora Garment</span>
          <span>Garis putus-putus kanan: serah terima fisik &amp; bukti dokumen mitra tanpa akun login</span>
          <span>Catatan: Admin Gudang dapat diberi akses Inventory via akses tambahan</span>
        </div>
      </div>
    );
  }

  const detailSubject = selectedActor ?? selectedCase;
  const detailCards = detailSubject
    ? ([
        ['Wewenang / Cakupan', detailSubject.scope, false],
        ['Input Utama', detailSubject.input, false],
        ['Output Utama', detailSubject.output, false],
        ['Bukti Fisik & Dokumen', detailSubject.evidence, true],
      ] as const)
    : [];

  return (
    <div className="space-y-3 rounded-2xl border border-alora-border bg-white p-3.5 shadow-2xs sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-[#14171A]">Peta Peran &amp; Tugas Interaktif: 6 Peran Login, 10 Tugas Inti &amp; 4 Mitra Fisik</h3>
          <p className="text-xs text-alora-muted">Klik peran atau kapsul tugas untuk menyorot relasi terhubung dan meredupkan jalur lain.</p>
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

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-alora-muted">
        <span>Garis solid: akses pengguna login SIM</span>
        <span>Garis putus-putus: serah terima fisik mitra tanpa akun login</span>
        <span>Pill Emas: 100% Rp Terbuka</span>
        <span>Pill Navy: Fisik 0% Rp</span>
      </div>

      {detailSubject ? (
        <div className="rounded-xl border border-alora-gold/60 bg-alora-linen p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-alora-navy px-2 py-0.5 text-xs font-bold text-alora-gold-light">{selectedActor ? selectedActor.pill : selectedCase?.code}</span>
              <h4 className="font-display text-sm font-bold text-[#14171A]">
                Kartu Wewenang, Input, Output &amp; Bukti Fisik: {selectedActor ? selectedActor.name : selectedCase?.title}
              </h4>
            </div>
            <button type="button" onClick={() => setSelectedId(null)} className="min-h-11 rounded-lg border border-alora-border bg-white px-2.5 py-1 text-xs font-semibold text-[#14171A] hover:border-alora-gold">
              Reset Sorotan
            </button>
          </div>
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {detailCards.map(([label, text, gold]) => (
              <div key={label} className={`rounded-lg border p-2.5 ${gold ? 'border-alora-gold/45 bg-alora-gold-muted' : 'border-alora-border bg-white'}`}>
                <div className={`text-xs font-semibold ${gold ? 'text-alora-gold-ink' : 'text-alora-muted'}`}>{label}</div>
                <p className="mt-0.5 text-xs leading-relaxed text-[#14171A]">{text}</p>
              </div>
            ))}
          </div>
          {relatedItems.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-alora-muted">Terhubung dengan:</span>
              {relatedItems.map((item) => (
                <button key={item.id} type="button" onClick={() => setSelectedId(item.id)} className="min-h-11 rounded-full border border-alora-border bg-white px-2.5 py-0.5 text-xs font-medium text-[#14171A] hover:border-alora-gold">
                  {item.label}{item.note ? ` (${item.note})` : ''}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-alora-divider bg-alora-linen px-3.5 py-2.5 text-xs text-alora-muted">
          Klik salah satu dari 6 Peran Login, 10 Tugas Inti di dalam batas SIM, atau 4 Mitra Tanpa Akun Login untuk membuka Kartu Wewenang, Input, Output &amp; Bukti Fisik.
        </div>
      )}
    </div>
  );
};
