import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Download } from 'lucide-react';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { downloadFlowGuidePdfDocument } from '../../utils/flowGuidePdfBuilder';

export interface DevFlowGuideSectionProps {
  onOpenFlowGuide: () => void;
}

export const DevFlowGuideSection: React.FC<DevFlowGuideSectionProps> = ({ onOpenFlowGuide }) => {
  const store = useOptionalAloraStore();
  const [pdfState, setPdfState] = useState<'idle' | 'busy' | 'done' | 'shared'>('idle');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
  }, []);

  const handleDownloadPdf = async (): Promise<void> => {
    if (pdfState === 'busy') return;
    setPdfState('busy');
    try {
      const result = await downloadFlowGuidePdfDocument({
        enablePayrollModule: store?.companySettings.enablePayrollModule === true,
        enableMultiWarehouse: store?.companySettings.enableMultiWarehouse === true,
      });
      if (result.method === 'cancelled') {
        setPdfState('idle');
        return;
      }
      setPdfState(result.method === 'share' ? 'shared' : 'done');
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setPdfState('idle'), 2400);
    } catch {
      setPdfState('idle');
    }
  };

  return (
    <div className="border-t border-white/12 pt-3">
      <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold tracking-[0.01em] text-alora-gold-light">
        <BookOpen className="h-3.5 w-3.5" />
        <span>Panduan Alur &amp; Dokumen Sistem</span>
      </div>
      <p className="mb-2 text-xs leading-relaxed text-alora-linen/75">
        Sementara di Panel DEV agar mudah diperbarui dan dipindah ke aplikasi utama sesudah alur klien final.
      </p>
      <div className="space-y-1.5">
        <button
          type="button"
          data-testid="dev-open-flow-guide-btn"
          onClick={onOpenFlowGuide}
          className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-alora-gold/50 bg-alora-navy-light px-3 py-2 text-xs font-semibold text-alora-linen hover:border-alora-gold hover:text-white"
        >
          <BookOpen className="h-3.5 w-3.5 shrink-0 text-alora-gold-light" />
          <span>Buka Flowchart &amp; Use Case</span>
        </button>
        <button
          type="button"
          data-testid="dev-download-flow-pdf-btn"
          disabled={pdfState === 'busy'}
          onClick={() => void handleDownloadPdf()}
          className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-alora-gold bg-alora-gold px-3 py-2 text-xs font-semibold text-alora-navy-dark hover:bg-alora-gold-light disabled:opacity-60"
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span>
            {pdfState === 'busy'
              ? 'Mengunduh PDF...'
              : pdfState === 'done'
                ? 'PDF Diunduh'
                : pdfState === 'shared'
                  ? 'PDF Dibagikan'
                  : 'Unduh PDF Panduan Alur'}
          </span>
        </button>
      </div>
    </div>
  );
};
