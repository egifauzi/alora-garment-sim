import React, { useId, useMemo, useState } from 'react';
import { Maximize2, Minimize2, RotateCcw } from 'lucide-react';
import type {
  FlowNodeTone,
  FlowSvgEdge,
  FlowSvgNode,
  PhaseFilter,
} from './wholeSystemFlowData';
import { GlossaryLinkedText } from './GlossaryLinkedText';
import { CauseEffectSlots } from './WholeSystemFlowCasesPanel';
import { resolveFlowGuideDataset, type FlowGuideFeatureFlags } from './wholeSystemFlowFilter';

export interface WholeSystemFlowSvgViewProps {
  phaseFilter?: PhaseFilter;
  selectedStageNum?: string | null;
  onSelectStageNum?: (stageNum: string | null) => void;
  printMode?: boolean;
  guideFlags?: FlowGuideFeatureFlags;
  onGlossaryJump?: (code: string) => void;
}

interface NodeStyleTokens {
  fill: string;
  stroke: string;
  /** 3px left accent bar: the only splash of status colour on an otherwise calm white card. */
  accent?: string;
  badgeBg: string;
  badgeText: string;
  titleColor: string;
  subColor: string;
  dashed?: boolean;
}

const NODE_TONES: Record<FlowNodeTone, NodeStyleTokens> = {
  stage: { fill: '#FFFFFF', stroke: '#C8C1B2', badgeBg: '#F5F3EC', badgeText: '#0B1D3A', titleColor: '#14171A', subColor: '#526071' },
  external: { fill: '#FAF8F4', stroke: '#928A7A', badgeBg: '#F5F3EC', badgeText: '#526071', titleColor: '#14171A', subColor: '#526071', dashed: true },
  branch: { fill: '#FFFFFF', stroke: '#C8C1B2', accent: '#B5895A', badgeBg: '#F5F3EC', badgeText: '#7A5326', titleColor: '#14171A', subColor: '#526071' },
  success: { fill: '#FFFFFF', stroke: '#C8C1B2', accent: '#3D6647', badgeBg: '#F5F3EC', badgeText: '#24422C', titleColor: '#14171A', subColor: '#526071' },
  warning: { fill: '#FFFFFF', stroke: '#C8C1B2', accent: '#946623', badgeBg: '#F5F3EC', badgeText: '#5E3F12', titleColor: '#14171A', subColor: '#526071' },
  danger: { fill: '#FFFFFF', stroke: '#C8C1B2', accent: '#9E3B2E', badgeBg: '#F5F3EC', badgeText: '#6E2319', titleColor: '#14171A', subColor: '#526071' },
  support: { fill: '#FFFFFF', stroke: '#C8C1B2', accent: '#526071', badgeBg: '#F5F3EC', badgeText: '#334155', titleColor: '#14171A', subColor: '#526071' },
  finance: { fill: '#0B1D3A', stroke: '#0B1D3A', accent: '#B5895A', badgeBg: '#D4AF7A', badgeText: '#0B1D3A', titleColor: '#FFFFFF', subColor: '#E6DEC8' },
};

const EDGE_COLORS: Record<FlowSvgEdge['tone'], string> = {
  main: '#0B1D3A',
  success: '#526071',
  warning: '#946623',
  danger: '#9E3B2E',
  gold: '#B5895A',
  dashed: '#928A7A',
};

const QUICK_PICKS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'fn-01', label: '01 GRN / Nota' },
  { id: 'fn-cacat', label: 'Roll Cacat' },
  { id: 'fn-08', label: '08 Final QC' },
  { id: 'fn-rework', label: 'Loop Rework' },
  { id: 'fn-reject', label: 'Area Reject' },
  { id: 'fn-fin-val', label: 'Valuasi Rp 0' },
];

const BANDS = [
  { id: 'hulu', label: 'FASE HULU KAIN (TAHAP 01 - 05)', x: 16, y: 14, w: 1128, h: 146, fill: '#FAF8F4', border: '#D8D2C5', ink: '#526071' },
  { id: 'produksi', label: 'FASE PRODUKSI, CABANG GELAR & FINAL QC (TAHAP 06 - 10)', x: 16, y: 192, w: 1128, h: 266, fill: '#FFFFFF', border: '#D8D2C5', ink: '#526071' },
  { id: 'hilir', label: 'FASE HILIR, UAP FLEKSIBEL & DISTRIBUSI (TAHAP 09 - 12)', x: 16, y: 498, w: 1128, h: 134, fill: '#FAF8F4', border: '#D8D2C5', ink: '#526071' },
  { id: 'finance', label: 'JALUR PARALEL KEUANGAN, HPP & HITUNG COCOK SELISIH RP 0 (OWNER & ADMIN FINANCE)', x: 16, y: 662, w: 1128, h: 118, fill: '#F5F3EC', border: '#C8C1B2', ink: '#0B1D3A' },
] as const;

const LEGEND_ITEMS: ReadonlyArray<readonly [string, string]> = [
  ['border border-alora-border-strong bg-white', 'Tahap SIM'],
  ['border border-dashed border-alora-border-strong bg-alora-linen', 'Mitra Tanpa Akun Login'],
  ['bg-alora-success', 'Grade A'],
  ['bg-alora-warning', 'Roll Utuh / Rework'],
  ['bg-alora-danger', 'Cacat / Reject'],
  ['bg-alora-navy', 'Finance & Rp 0'],
];

function wrapSvgLines(text: string, maxChars: number, maxLines = 2): string[] {
  if (text.length <= maxChars || maxLines <= 1) return [text];
  const lines: string[] = [];
  let current = '';
  for (const word of text.split(' ')) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) current = candidate;
    else if (lines.length < maxLines - 1) {
      if (current) lines.push(current);
      current = word;
    } else current = candidate;
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

export const WholeSystemFlowSvgView: React.FC<WholeSystemFlowSvgViewProps> = ({
  phaseFilter = 'semua',
  selectedStageNum = null,
  onSelectStageNum,
  printMode = false,
  guideFlags,
  onGlossaryJump,
}) => {
  const uid = useId().replace(/:/g, '');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [zoomDetail, setZoomDetail] = useState(false);
  const { stages, flowNodes, flowEdges } = useMemo(() => resolveFlowGuideDataset(guideFlags), [guideFlags?.enablePayrollModule, guideFlags?.enableMultiWarehouse]);

  const effectiveNodeId = useMemo(() => {
    if (printMode) return null;
    if (selectedNodeId) {
      const picked = flowNodes.find((n) => n.id === selectedNodeId);
      if (picked && (!selectedStageNum || picked.stageNum === selectedStageNum)) return picked.id;
    }
    if (selectedStageNum) return flowNodes.find((n) => n.stageNum === selectedStageNum)?.id ?? null;
    return null;
  }, [printMode, selectedNodeId, selectedStageNum, flowNodes]);

  const selectedNode = useMemo(() => flowNodes.find((n) => n.id === effectiveNodeId) ?? null, [effectiveNodeId, flowNodes]);

  const connectedNodeIds = useMemo(() => {
    const set = new Set<string>();
    if (!effectiveNodeId) return set;
    set.add(effectiveNodeId);
    for (const edge of flowEdges) {
      if (edge.from === effectiveNodeId) set.add(edge.to);
      if (edge.to === effectiveNodeId) set.add(edge.from);
    }
    return set;
  }, [effectiveNodeId, flowEdges]);

  const handleSelectNode = (node: FlowSvgNode): void => {
    if (printMode) return;
    if (effectiveNodeId === node.id) {
      setSelectedNodeId(null);
      onSelectStageNum?.(null);
    } else {
      setSelectedNodeId(node.id);
      onSelectStageNum?.(node.stageNum);
    }
  };

  const selectedStage = selectedNode ? stages.find((s) => s[0] === selectedNode.stageNum) ?? null : null;
  const isPhaseMatch = (phase: FlowSvgNode['phase']): boolean => printMode || phaseFilter === 'semua' || phase === phaseFilter;

  const svgContent = (
    <svg
      viewBox="0 0 1160 796"
      role={printMode ? 'img' : 'group'}
      aria-label="Diagram Alur Sistem Lengkap Alora Garment dari Supplier hingga Marketplace"
      className="block h-auto w-full select-none"
      style={!printMode && zoomDetail ? { minWidth: '1040px' } : undefined}
    >
      <defs>
        {(Object.entries(EDGE_COLORS) as Array<[FlowSvgEdge['tone'], string]>).map(([tone, color]) => (
          <marker key={tone} id={`${uid}-arr-${tone}`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
            <path d="M 1 1.5 L 8.8 5 L 1 8.5 z" fill={color} />
          </marker>
        ))}
        <marker id={`${uid}-arr-active`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 1 1.5 L 8.8 5 L 1 8.5 z" fill="#B5895A" />
        </marker>
      </defs>

      <rect x="0" y="0" width="1160" height="796" rx="16" fill="#FFFFFF" stroke="#C8C1B2" strokeWidth="1" />

      {BANDS.map((band) => {
        const bandPhase: PhaseFilter = band.id === 'finance' ? 'hilir' : band.id;
        const dimmed = !printMode && phaseFilter !== 'semua' && phaseFilter !== bandPhase;
        return (
          <g key={band.id} opacity={dimmed ? 0.42 : 1}>
            <rect x={band.x} y={band.y} width={band.w} height={band.h} rx="12" fill={band.fill} stroke={band.border} strokeWidth="1" />
            <text x={band.x + 16} y={band.y + 20} fill={band.ink} fontSize="10.5" fontWeight="700" letterSpacing="0.06em" fontFamily="Plus Jakarta Sans, Inter, sans-serif">
              {band.label}
            </text>
          </g>
        );
      })}

      {flowEdges.map((edge) => {
        const fromNode = flowNodes.find((n) => n.id === edge.from);
        const toNode = flowNodes.find((n) => n.id === edge.to);
        const edgeMatches = (fromNode ? isPhaseMatch(fromNode.phase) : true) || (toNode ? isPhaseMatch(toNode.phase) : true);
        const isConnected = effectiveNodeId ? edge.from === effectiveNodeId || edge.to === effectiveNodeId : false;
        const opacity = !edgeMatches ? 0.18 : effectiveNodeId ? (isConnected ? 1 : 0.22) : 0.92;
        const strokeColor = isConnected ? '#B5895A' : EDGE_COLORS[edge.tone];
        const markerId = isConnected ? `${uid}-arr-active` : `${uid}-arr-${edge.tone}`;
        return (
          <g key={edge.id} opacity={opacity}>
            <path d={edge.path} fill="none" stroke={strokeColor} strokeWidth={isConnected ? 2.6 : 1.75} strokeDasharray={edge.dashed ? '5 3.5' : undefined} strokeLinecap="round" strokeLinejoin="round" markerEnd={`url(#${markerId})`} />
            {edge.label && edge.labelX !== undefined && edge.labelY !== undefined && (
              <text x={edge.labelX} y={edge.labelY} textAnchor="middle" fill={isConnected ? '#7A5326' : '#526071'} fontSize="9.5" fontWeight="600" fontFamily="Inter, sans-serif">
                {edge.label}
              </text>
            )}
          </g>
        );
      })}

      {flowNodes.map((node) => {
        const tokens = NODE_TONES[node.tone];
        const isSelected = effectiveNodeId === node.id;
        const isRelated = effectiveNodeId ? connectedNodeIds.has(node.id) : true;
        const opacity = !isPhaseMatch(node.phase) ? 0.28 : effectiveNodeId && !isRelated ? 0.3 : 1;
        const compact = node.h <= 70;
        const titleLines = wrapSvgLines(node.title, Math.max(14, Math.floor((node.w - 20) / 6.3)), compact ? 1 : 2);
        const subLines = wrapSvgLines(node.subtitle, Math.max(18, Math.floor((node.w - 20) / 5.1)), titleLines.length > 1 || compact ? 1 : 2);
        const badgeW = Math.min(node.w - 20, Math.max(32, node.badge.length * 6.2 + 14));
        const titleY = compact ? node.y + 40 : titleLines.length > 1 ? node.y + 40 : node.y + 45;
        const subY = compact ? node.y + 55 : titleLines.length > 1 ? node.y + 68 : node.y + 62;
        const interactive = printMode
          ? {}
          : {
              role: 'button' as const,
              tabIndex: 0,
              'aria-pressed': isSelected,
              'aria-label': `${node.badge} ${node.title}: ${node.subtitle}`,
              className: 'cursor-pointer',
              onClick: () => handleSelectNode(node),
              onKeyDown: (e: React.KeyboardEvent<SVGGElement>) => {
                if (e.key === 'Enter') { e.preventDefault(); handleSelectNode(node); }
                else if (e.key === ' ') e.preventDefault();
              },
              onKeyUp: (e: React.KeyboardEvent<SVGGElement>) => {
                if (e.key === ' ') { e.preventDefault(); handleSelectNode(node); }
              },
            };

        return (
          <g key={node.id} opacity={opacity} {...interactive}>
            {isSelected && <rect x={node.x - 3} y={node.y - 3} width={node.w + 6} height={node.h + 6} rx="12" fill="none" stroke="#B5895A" strokeWidth="2.8" />}
            <rect x={node.x} y={node.y} width={node.w} height={node.h} rx="10" fill={tokens.fill} stroke={isSelected ? '#0B1D3A' : tokens.stroke} strokeWidth={isSelected ? 2 : 1.2} strokeDasharray={tokens.dashed ? '4 3' : undefined} />
            {tokens.accent && <rect x={node.x + 1.5} y={node.y + 9} width="3" height={node.h - 18} rx="1.5" fill={tokens.accent} />}
            <rect x={node.x + 10} y={node.y + (compact ? 7 : 9)} width={badgeW} height="16" rx="8" fill={tokens.badgeBg} />
            <text x={node.x + 10 + badgeW / 2} y={node.y + (compact ? 18 : 20)} textAnchor="middle" fill={tokens.badgeText} fontSize="8.8" fontWeight="700" fontFamily="JetBrains Mono, Inter, monospace">
              {node.badge}
            </text>
            <text x={node.x + 10} y={titleY} fill={tokens.titleColor} fontSize="11.2" fontWeight="700" fontFamily="Plus Jakarta Sans, Inter, sans-serif">
              {titleLines.map((line, i) => <tspan key={i} x={node.x + 10} dy={i === 0 ? 0 : 13.5}>{line}</tspan>)}
            </text>
            <text x={node.x + 10} y={subY} fill={tokens.subColor} fontSize="9.3" fontWeight="500" fontFamily="Inter, sans-serif">
              {subLines.map((line, i) => <tspan key={i} x={node.x + 10} dy={i === 0 ? 0 : 12}>{line}</tspan>)}
            </text>
          </g>
        );
      })}
    </svg>
  );

  if (printMode) {
    return (
      <div className="space-y-2">
        {svgContent}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#334155]">
          <span>Garis solid: alur utama SIM</span>
          <span>Garis putus-putus: serah terima mitra tanpa akun login / sinkronisasi paralel</span>
          <span>Penanda merah: Rak Retur &amp; Reject</span>
          <span>Penanda amber: Roll Utuh &amp; Loop Rework (0 upah ganda)</span>
          <span>Navy-Emas: Jalur Keuangan &amp; Valuasi Selisih Rp 0</span>
        </div>
      </div>
    );
  }

  const nodeActor = selectedNode ? (selectedNode.actorOverride ?? selectedStage?.[4] ?? '-') : '-';
  const nodeInput = selectedNode ? (selectedNode.inputOverride ?? selectedStage?.[5] ?? '-') : '-';
  const nodeProcess = selectedStage?.[8] ?? 'Sistem memproses transaksi tahap ini secara real-time.';
  const nodeOutput = selectedNode ? (selectedNode.outputOverride ?? selectedStage?.[6] ?? '-') : '-';
  const nodeNext = selectedNode
    ? `${selectedStage?.[9] ? `${selectedStage[9]} ` : ''}${selectedNode.ruleOverride ?? selectedStage?.[7] ?? '-'}`
    : '-';

  return (
    <div className="space-y-3 rounded-2xl border border-alora-border bg-white p-3.5 shadow-2xs sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-[#14171A]">Diagram Alur Vektor Sistem (Supplier hingga Marketplace)</h3>
          <p className="text-xs text-alora-muted">Klik node untuk menyorot jalur terhubung dan menyinkronkan daftar 12 tahap di bawah.</p>
        </div>
        <div className="alora-odd-last-full grid w-full grid-cols-2 items-center gap-1.5 sm:flex sm:w-auto">
          {effectiveNodeId && (
            <button type="button" onClick={() => { setSelectedNodeId(null); onSelectStageNum?.(null); }} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-alora-border bg-alora-linen px-2 py-1.5 text-[0.6875rem] font-semibold text-[#14171A] hover:border-alora-gold sm:min-h-10 sm:px-3 sm:text-xs">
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
        {svgContent}
      </div>
      {zoomDetail && <p className="text-center text-xs text-alora-muted">Geser diagram ke kanan atau kiri untuk menelusuri detail setiap cabang produksi.</p>}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-alora-muted">
        {LEGEND_ITEMS.map(([cls, label]) => (
          <span key={label} className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-xs ${cls}`} />{label}</span>
        ))}
      </div>

      {selectedNode ? (
        <div className="rounded-xl border border-alora-gold/60 bg-white p-3.5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-2">
              <span className="font-display rounded-md bg-alora-navy px-2 py-0.5 text-xs font-bold tabular-nums text-alora-gold-light">Tahap {selectedNode.stageNum}</span>
              <h4 className="font-display text-sm font-bold text-[#14171A]">Detail Node Terpilih: {selectedNode.title}</h4>
            </div>
            <span className="rounded-full border border-alora-gold/40 bg-alora-linen px-2.5 py-0.5 text-xs font-semibold text-alora-gold-ink">{selectedStage ? selectedStage[2] : selectedNode.badge}</span>
          </div>
          <CauseEffectSlots
            slots={[
              { label: 'Siapa Input & Data Masuk', body: <><strong className="font-semibold">{nodeActor}.</strong>{' '}<GlossaryLinkedText text={nodeInput} onJump={onGlossaryJump} /></> },
              { label: 'Proses & Hitungan Sistem', body: <GlossaryLinkedText text={nodeProcess} onJump={onGlossaryJump} /> },
              { label: 'Output / Hasil', body: <GlossaryLinkedText text={nodeOutput} onJump={onGlossaryJump} /> },
              { label: 'Diterima Siapa & Lanjut / Cabang', emphasis: true, body: <GlossaryLinkedText text={nodeNext} onJump={onGlossaryJump} /> },
            ]}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-2 rounded-xl border border-alora-divider bg-alora-linen px-3.5 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <span className="text-xs text-alora-muted">Pilih titik pada diagram atau sorot cepat cabang penting:</span>
          <div className="alora-odd-last-full grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap">
            {QUICK_PICKS.map((pick) => (
              <button key={pick.id} type="button" onClick={() => { const found = flowNodes.find((n) => n.id === pick.id); if (found) handleSelectNode(found); }} className="inline-flex min-h-11 min-w-0 items-center justify-center rounded-lg border border-alora-border bg-white px-2 py-1 text-[0.6875rem] font-semibold text-[#14171A] hover:border-alora-gold sm:min-h-10 sm:px-2.5 sm:text-xs">
                {pick.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
