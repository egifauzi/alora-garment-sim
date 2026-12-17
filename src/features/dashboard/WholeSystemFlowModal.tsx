import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, BookOpen, CheckCircle2, Download, GitBranch, Layers, Network, Printer, Shield, Users, X } from 'lucide-react';
import { PrintA4Modal } from '../../components/shared/PrintA4Modal';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import {
  FLOW_GUIDE_PDF_FILENAME,
  buildWholeSystemFlowGuidePdfBytes,
  downloadFlowGuidePdfDocument,
} from '../../utils/flowGuidePdfBuilder';
import {
  FIELD_CASES,
  FLOW_STAGES,
  NON_USER_PARTIES,
  PHASE_FILTERS,
  SYSTEM_ROLES,
  type GuideTabId,
  type PhaseFilter,
} from './wholeSystemFlowData';
import { CodeGlossarySection } from './CodeGlossarySection';
import { WholeSystemFlowSvgView } from './WholeSystemFlowSvgView';
import { WholeSystemUseCaseSvgView } from './WholeSystemUseCaseSvgView';

export interface WholeSystemFlowModalProps {
  open: boolean;
  onClose: () => void;
}

const TABS: ReadonlyArray<{ id: GuideTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'alur', label: 'Alur 12 Tahap (Hulu - Hilir)', icon: Layers },
  { id: 'usecase', label: 'Diagram Use Case', icon: Network },
  { id: 'peran', label: '6 Peran User & 4 Pihak Non-User', icon: Users },
  { id: 'kasus', label: '5 Skenario Kasus Lapangan', icon: GitBranch },
  { id: 'kamus', label: 'Kamus Kode', icon: BookOpen },
];

export const WholeSystemFlowModal: React.FC<WholeSystemFlowModalProps> = ({ open, onClose }) => {
  const optionalStore = useOptionalAloraStore();
  const [activeTab, setActiveTab] = useState<GuideTabId>('alur');
  const [phaseFilter, setPhaseFilter] = useState<PhaseFilter>('semua');
  const [selectedStageNum, setSelectedStageNum] = useState<string | null>(null);
  const [printA4Open, setPrintA4Open] = useState(false);
  const [pdfState, setPdfState] = useState<'idle' | 'busy' | 'done'>('idle');
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const pdfTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (pdfTimerRef.current !== null) clearTimeout(pdfTimerRef.current); }, []);
  useModalDialogA11y({ open, containerRef: dialogRef, onClose });
  if (!open) return null;

  const visibleStages = phaseFilter === 'semua' ? FLOW_STAGES : FLOW_STAGES.filter((s) => s[1] === phaseFilter);
  const canPrintA4 = optionalStore !== null;
  const pdfLabel = pdfState === 'busy' ? 'Mengunduh PDF...' : pdfState === 'done' ? 'PDF Diunduh' : 'Unduh Dokumen PDF';

  const buildFlowGuideFileSync = (): File | null => {
    if (typeof File === 'undefined') return null;
    const bytes = buildWholeSystemFlowGuidePdfBytes();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return new File([copy], FLOW_GUIDE_PDF_FILENAME, { type: 'application/pdf' });
  };

  const handleDownloadPdf = async (): Promise<void> => {
    if (pdfState === 'busy') return;
    setPdfState('busy');
    try {
      await downloadFlowGuidePdfDocument();
      setPdfState('done');
      if (pdfTimerRef.current !== null) clearTimeout(pdfTimerRef.current);
      pdfTimerRef.current = setTimeout(() => setPdfState('idle'), 2400);
    } catch {
      setPdfState('idle');
    }
  };

  const handleSelectStageNum = (stageNum: string | null): void => {
    setSelectedStageNum(stageNum);
    if (!stageNum || phaseFilter === 'semua') return;
    const match = FLOW_STAGES.find((row) => row[0] === stageNum);
    if (match && match[1] !== phaseFilter) setPhaseFilter('semua');
  };

  return (
    <>
      <div
        className="alora-scrim-frost no-print fixed inset-0 z-[85] flex items-end justify-center p-0 sm:items-center sm:p-4"
        onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Panduan Alur Sistem Lengkap Alora Garment"
          tabIndex={-1}
          className="alora-modal-enter flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl sm:rounded-2xl"
        >
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-alora-gold/25 bg-alora-navy px-4 py-3 text-white sm:flex-nowrap sm:gap-3 sm:px-6 sm:py-3.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-alora-gold-light">
                <BookOpen className="h-3.5 w-3.5 shrink-0" />
                <span>Panduan Operasional Alora Garment</span>
              </div>
              <h2 className="font-display mt-0.5 text-base font-bold text-white sm:text-lg">
                Alur Sistem Lengkap: Supplier hingga Marketplace
              </h2>
            </div>
            <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
              <button
                type="button"
                data-testid="flow-guide-download-pdf-btn"
                onClick={() => void handleDownloadPdf()}
                disabled={pdfState === 'busy'}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-alora-gold bg-alora-gold px-3 py-2 text-xs font-semibold text-alora-navy-dark hover:bg-alora-gold-light disabled:opacity-60"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">{pdfLabel}</span>
                <span className="sm:hidden">{pdfState === 'done' ? 'Diunduh' : 'PDF'}</span>
              </button>
              {canPrintA4 && (
                <button type="button" onClick={() => setPrintA4Open(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-alora-gold/55 bg-alora-gold/20 px-3 py-2 text-xs font-semibold text-alora-gold-light hover:bg-alora-gold/30">
                  <Printer className="h-4 w-4 shrink-0" />
                  <span className="hidden sm:inline">Cetak Diagram A4</span>
                  <span className="sm:hidden">Cetak A4</span>
                </button>
              )}
              <button type="button" onClick={onClose} aria-label="Tutup panduan alur sistem" className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:bg-white/20">
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div role="tablist" aria-label="Bagian panduan alur sistem" className="flex flex-wrap gap-2 border-b border-alora-border bg-alora-linen px-4 py-2.5 sm:px-6">
            {TABS.map(({ id, label, icon: Icon }) => {
              const selected = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                    selected ? 'border-alora-navy bg-alora-navy text-white shadow-2xs' : 'border-alora-border bg-white text-[#14171A] hover:border-alora-gold'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 shrink-0 ${selected ? 'text-alora-gold-light' : 'text-alora-gold-ink'}`} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto bg-alora-stone/55 p-4 sm:p-6">
            {activeTab === 'alur' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-alora-border bg-white p-3">
                  <span className="text-xs font-semibold text-alora-muted">Saring fase operasional:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {PHASE_FILTERS.map((f) => (
                      <button key={f.id} type="button" onClick={() => setPhaseFilter(f.id)} className={`min-h-10 rounded-lg border px-3 py-1.5 text-xs font-semibold ${phaseFilter === f.id ? 'border-alora-gold bg-alora-gold-muted text-alora-gold-ink' : 'border-alora-border bg-alora-linen text-[#14171A] hover:border-alora-gold'}`}>
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <WholeSystemFlowSvgView phaseFilter={phaseFilter} selectedStageNum={selectedStageNum} onSelectStageNum={handleSelectStageNum} />

                <div className="space-y-1.5">
                  {visibleStages.map(([num, , phaseLabel, title, actor, input, output, branch], idx) => {
                    const isFocused = selectedStageNum === num;
                    return (
                      <React.Fragment key={num}>
                        <article className={`rounded-xl border bg-white p-4 shadow-2xs transition-colors ${isFocused ? 'border-alora-gold ring-2 ring-alora-gold/30' : 'border-alora-border'}`}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button type="button" onClick={() => setSelectedStageNum(isFocused ? null : num)} className="flex items-center gap-2.5 text-left">
                              <span className="font-display inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-alora-navy text-xs font-bold tabular-nums text-alora-gold-light">{num}</span>
                              <h3 className="font-display text-sm font-bold text-[#14171A]">{title}</h3>
                            </button>
                            <div className="flex items-center gap-1.5">
                              {isFocused && <span className="rounded-full border border-alora-gold/60 bg-alora-gold-muted px-2 py-0.5 text-xs font-semibold text-alora-gold-ink">Terpilih di Diagram</span>}
                              <span className="rounded-full border border-alora-border bg-alora-linen px-2.5 py-0.5 text-xs font-semibold text-alora-gold-ink">{phaseLabel}</span>
                            </div>
                          </div>
                          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {([['Pelaku', actor, false], ['Input', input, false], ['Output', output, false], ['Cabang / Kemungkinan', branch, true]] as const).map(([label, text, warn]) => (
                              <div key={label} className={`rounded-lg border p-2.5 ${warn ? 'border-alora-warning-border/70 bg-alora-warning-soft/80' : 'border-alora-divider bg-alora-linen'}`}>
                                <div className={`text-xs font-semibold ${warn ? 'text-alora-warning-ink' : 'text-alora-muted'}`}>{label}</div>
                                <p className="mt-0.5 text-xs leading-relaxed text-[#14171A]">{text}</p>
                              </div>
                            ))}
                          </div>
                        </article>
                        {idx < visibleStages.length - 1 && (
                          <div aria-hidden="true" className="flex justify-center py-0.5">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full border border-alora-gold/45 bg-alora-linen text-alora-navy">
                              <ArrowDown className="h-3.5 w-3.5" />
                            </span>
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'usecase' && <WholeSystemUseCaseSvgView />}
            {activeTab === 'kamus' && <CodeGlossarySection />}

            {activeTab === 'peran' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-alora-gold/45 bg-alora-gold-muted/70 px-4 py-3">
                  <div>
                    <div className="font-display text-sm font-bold text-[#14171A]">Visualisasi Relasi Aktor &amp; Modul</div>
                    <p className="text-xs text-alora-muted">Lihat pemetaan interaktif 6 peran login, 10 Use Case inti &amp; 4 mitra fisik pada diagram vektor.</p>
                  </div>
                  <button type="button" onClick={() => setActiveTab('usecase')} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light">
                    <Network className="h-4 w-4 text-alora-gold-light" />
                    <span>Buka Diagram Use Case Interaktif</span>
                  </button>
                </div>

                <section>
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display flex items-center gap-1.5 text-sm font-bold text-[#14171A]">
                      <Shield className="h-4 w-4 text-alora-gold-ink" />
                      <span>6 Pengguna Sistem (Memiliki Akun Login)</span>
                    </h3>
                    <span className="text-xs text-alora-muted">Privasi nominal Rupiah dipisahkan ketat per peran</span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {SYSTEM_ROLES.map(([role, canSeeRp, rpLabel, modules, scope]) => (
                      <article key={role} className="rounded-xl border border-alora-border bg-white p-3.5 shadow-2xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="font-display text-sm font-bold text-[#14171A]">{role}</h4>
                          <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${canSeeRp ? 'border-alora-gold/50 bg-alora-gold-muted text-alora-gold-ink' : 'border-alora-info-border bg-alora-info-soft text-alora-info-ink'}`}>{rpLabel}</span>
                        </div>
                        <div className="mt-2 rounded-lg border border-alora-divider bg-alora-linen px-2.5 py-1.5 text-xs text-[#14171A]">
                          <span className="font-semibold text-alora-muted">Modul: </span>{modules}
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-alora-muted">{scope}</p>
                      </article>
                    ))}
                  </div>
                </section>

                <section>
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display flex items-center gap-1.5 text-sm font-bold text-[#14171A]">
                      <Users className="h-4 w-4 text-alora-navy" />
                      <span>4 Pihak Non-Pengguna (Mitra Fisik Tanpa Login)</span>
                    </h3>
                    <span className="text-xs text-alora-muted">Serah terima dicatat penuh oleh pengguna penghubung</span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {NON_USER_PARTIES.map(([party, bridge, interaction, evidence]) => (
                      <article key={party} className="rounded-xl border border-alora-border bg-white p-3.5 shadow-2xs">
                        <h4 className="font-display text-sm font-bold text-[#14171A]">{party}</h4>
                        <div className="mt-1.5 text-xs font-semibold text-alora-gold-ink">Penghubung: {bridge}</div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#14171A]">{interaction}</p>
                        <div className="mt-2 rounded-lg border border-alora-divider bg-alora-linen px-2.5 py-1.5 text-xs text-alora-muted">
                          <span className="font-semibold text-[#14171A]">Bukti Fisik: </span>{evidence}
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {activeTab === 'kasus' && (
              <div className="space-y-3">
                {FIELD_CASES.map(([num, tag, title, situation, steps, outcome]) => (
                  <article key={num} className="rounded-xl border border-alora-border bg-white p-4 shadow-2xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-display inline-flex rounded-lg bg-alora-navy px-2 py-1 text-xs font-bold tabular-nums text-alora-gold-light">Kasus {num}</span>
                        <h3 className="font-display text-sm font-bold text-[#14171A]">{title}</h3>
                      </div>
                      <span className="rounded-full border border-alora-gold/45 bg-alora-gold-muted px-2.5 py-0.5 text-xs font-semibold text-alora-gold-ink">{tag}</span>
                    </div>
                    <p className="mt-2.5 rounded-lg border border-alora-divider bg-alora-linen p-2.5 text-xs leading-relaxed text-[#14171A]">
                      <span className="font-semibold text-alora-muted">Situasi: </span>{situation}
                    </p>
                    <ol className="mt-2.5 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-[#14171A]">
                      {steps.map((step, i) => <li key={i}>{step}</li>)}
                    </ol>
                    <div className="mt-3 flex items-start gap-2 rounded-lg border border-alora-success-border bg-alora-success-soft p-2.5 text-xs leading-relaxed text-alora-success-ink">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-alora-success" />
                      <span><strong className="font-semibold">Hasil Stok &amp; Buku Besar: </strong>{outcome}</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-alora-border bg-alora-linen px-4 py-3 sm:px-6">
            <span className="text-xs text-alora-muted">Zona waktu WIB (Asia/Jakarta) • Konservasi buku besar Selisih Rp 0</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadPdf()}
                disabled={pdfState === 'busy'}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-alora-gold/60 bg-alora-gold-muted px-3.5 py-2 text-xs font-semibold text-alora-gold-ink hover:bg-alora-gold/30 disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>{pdfLabel}</span>
              </button>
              {canPrintA4 && (
                <button type="button" onClick={() => setPrintA4Open(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-alora-navy/25 bg-white px-3.5 py-2 text-xs font-semibold text-alora-navy hover:border-alora-gold">
                  <Printer className="h-3.5 w-3.5 text-alora-gold-ink" />
                  <span>Cetak Diagram A4</span>
                </button>
              )}
              <button type="button" onClick={onClose} className="min-h-10 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light">
                Tutup Panduan
              </button>
            </div>
          </div>
        </div>
      </div>

      {printA4Open && optionalStore !== null && (
        <PrintA4Modal
          open={printA4Open}
          documentTitle="Peta Alur Sistem & Use Case Alora Garment"
          documentCode="SOP-SIM-ALORA-01"
          subtitle="Alur 12 Tahap Hulu-Hilir, Cabang Produksi & Matriks 6 Peran / 4 Mitra"
          signatures={[{ roleTitle: 'Disusun Oleh' }, { roleTitle: 'Diperiksa Koordinator' }, { roleTitle: 'Disetujui Owner' }]}
          pdfOrientation="landscape"
          onBuildPdfFile={buildFlowGuideFileSync}
          onClose={() => setPrintA4Open(false)}
        >
          <div className="space-y-5 text-black">
            <section className="break-inside-avoid">
              <h4 className="mb-2 border-b border-alora-border pb-1 text-xs font-bold uppercase tracking-wide text-[#0B1D3A]">
                1. Diagram Alur Sistem Lengkap (Supplier hingga Marketplace)
              </h4>
              <WholeSystemFlowSvgView printMode />
            </section>
            <section className="break-inside-avoid pt-2">
              <h4 className="mb-2 border-b border-alora-border pb-1 text-xs font-bold uppercase tracking-wide text-[#0B1D3A]">
                2. Diagram Use Case (6 Aktor Login &amp; 4 Mitra Fisik Non-User)
              </h4>
              <WholeSystemUseCaseSvgView printMode />
            </section>
            <section className="break-inside-avoid pt-2">
              <h4 className="mb-2 border-b border-alora-border pb-1 text-xs font-bold uppercase tracking-wide text-[#0B1D3A]">
                3. Ringkasan Matriks 6 Peran Login &amp; 4 Pihak Non-User
              </h4>
              <table className="w-full border-collapse border border-alora-border text-left text-xs">
                <caption className="sr-only">Ringkasan 6 Peran Login SIM Alora Garment</caption>
                <thead>
                  <tr className="bg-alora-linen">
                    <th scope="col" className="border border-alora-border px-2 py-1.5 font-semibold">Peran Login</th>
                    <th scope="col" className="border border-alora-border px-2 py-1.5 font-semibold">Privasi Rp</th>
                    <th scope="col" className="border border-alora-border px-2 py-1.5 font-semibold">Cakupan Operasional</th>
                  </tr>
                </thead>
                <tbody>
                  {SYSTEM_ROLES.map(([role, , rpLabel, , scope]) => (
                    <tr key={role}>
                      <td className="border border-alora-border px-2 py-1 font-semibold">{role}</td>
                      <td className="border border-alora-border px-2 py-1">{rpLabel}</td>
                      <td className="border border-alora-border px-2 py-1">{scope}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <table className="mt-3 w-full border-collapse border border-alora-border text-left text-xs">
                <caption className="sr-only">Ringkasan 4 Pihak Non-User Fisik Alora Garment</caption>
                <thead>
                  <tr className="bg-alora-linen">
                    <th scope="col" className="border border-alora-border px-2 py-1.5 font-semibold">Mitra Non-User</th>
                    <th scope="col" className="border border-alora-border px-2 py-1.5 font-semibold">Penghubung</th>
                    <th scope="col" className="border border-alora-border px-2 py-1.5 font-semibold">Bukti Fisik</th>
                  </tr>
                </thead>
                <tbody>
                  {NON_USER_PARTIES.map(([party, bridge, , evidence]) => (
                    <tr key={party}>
                      <td className="border border-alora-border px-2 py-1 font-semibold">{party}</td>
                      <td className="border border-alora-border px-2 py-1">{bridge}</td>
                      <td className="border border-alora-border px-2 py-1">{evidence}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        </PrintA4Modal>
      )}
    </>
  );
};
