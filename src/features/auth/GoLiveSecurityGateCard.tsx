import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Check, CheckCircle2, ChevronDown, ChevronUp, Copy, Database,
  KeyRound, Lock, LockOpen, ShieldAlert, ShieldCheck, XCircle,
} from 'lucide-react';
import { ConfirmDialog, StatusBadge } from '../../components/shared';
import { IS_DEV_PANEL_ENABLED, IS_SUPABASE_AUTH_ENABLED, auditGoLiveSecurityReadiness } from '../../config/runtimeMode';
import { useConfirmedMutation, type AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type { ActionResult, CompanySettings, UserProfile } from '../../types';
import { formatDateWib } from '../../utils/formatters';

export interface GoLiveSecurityGateCardProps {
  users: UserProfile[];
  companySettings: CompanySettings;
  isCloudLedgerActive: boolean;
  supabaseAuthEnabled?: boolean;
  isDevSession?: boolean;
  defaultSqlGuideOpen?: boolean;
  onUpdateCompanySettings: (patch: Partial<Omit<CompanySettings, 'id' | 'updatedAt'>>) => ActionResult;
  afterServerConfirm?: AfterServerConfirmFn;
  onJumpToUsers: () => void;
  onFeedback: (res: ActionResult<unknown>) => void;
}

const PHASE1_DEMO_LOCK_SQL = "SELECT alora_demo.set_go_live_security_mode(TRUE, FALSE, 'Owner Demo Lock');";
const PHASE2_AUTH_CUTOVER_SQL = "SELECT alora_demo.set_go_live_security_mode(TRUE, TRUE, 'Owner Cutover');";
const VERCEL_AUTH_ENV_LINE = 'VITE_ENABLE_SUPABASE_AUTH=true';

export const GoLiveSecurityGateCard: React.FC<GoLiveSecurityGateCardProps> = ({
  users, companySettings, isCloudLedgerActive, supabaseAuthEnabled, isDevSession, defaultSqlGuideOpen = true,
  onUpdateCompanySettings, afterServerConfirm, onJumpToUsers, onFeedback,
}) => {
  const store = useOptionalAloraStore();
  const isAuthCutoverActive = supabaseAuthEnabled ?? store?.isSupabaseAuthMode ?? IS_SUPABASE_AUTH_ENABLED;
  const canViewTechnicalGuide = isDevSession ?? (store ? Boolean(store.isDevToolsEnabled && store.isDevSession) : true);
  const lockdownMutation = useConfirmedMutation(afterServerConfirm);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [showSqlGuide, setShowSqlGuide] = useState(defaultSqlGuideOpen);
  const [copiedStage, setCopiedStage] = useState<'phase1' | 'phase2' | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (copyTimerRef.current !== null && typeof window !== 'undefined') window.clearTimeout(copyTimerRef.current);
  }, []);

  const report = useMemo(
    () => auditGoLiveSecurityReadiness({
      users, companySettings, buildDevFlag: IS_DEV_PANEL_ENABLED,
      isCloudLedgerActive, supabaseAuthEnabled: isAuthCutoverActive,
    }),
    [users, companySettings, isCloudLedgerActive, isAuthCutoverActive],
  );

  const isLocked = report.isProductionLocked;
  const passedCount = report.checklist.filter((item) => item.passed).length;

  const handleConfirmLockdown = () => {
    const nextLocked = !isLocked;
    lockdownMutation.runConfirmedMutation({
      mutate: () => onUpdateCompanySettings({
        goLiveLockdown: nextLocked,
        goLiveActivatedAt: nextLocked ? new Date().toISOString() : undefined,
      }),
      onConfirmed: () => {
        onFeedback({
          ok: true,
          message: nextLocked
            ? 'Mode Produksi Go-Live Lockdown aktif. Panel Uji Coba, akses cepat Uji Coba, dan reset data simulasi kini terkunci.'
            : 'Mode Produksi Go-Live Lockdown dinonaktifkan. Aktifkan kembali sebelum pemakaian operasional produksi.',
        });
        setConfirmOpen(false);
      },
      onRejected: (message) => onFeedback({ ok: false, message }),
    });
  };

  const handleCopySql = async (sqlText: string, stage: 'phase1' | 'phase2') => {
    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(sqlText);
        copied = true;
      } else if (typeof document !== 'undefined') {
        const ta = document.createElement('textarea');
        ta.value = sqlText;
        ta.setAttribute('readonly', 'true');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      }
    } catch { copied = false; }
    if (!copied) {
      onFeedback({ ok: false, message: 'Gagal menyalin otomatis. Salin perintah SQL secara manual dari kotak panduan.' });
      return;
    }
    setCopiedStage(stage);
    if (typeof window !== 'undefined') {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedStage(null), 2500);
    }
  };

  return (
    <section className="alora-tactile-surface overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-alora-border bg-alora-linen px-5 py-4">
        <div className="flex items-center gap-2.5">
          {report.readyForGoLive
            ? <ShieldCheck className="h-4 w-4 text-alora-success" />
            : <ShieldAlert className="h-4 w-4 text-alora-warning" />}
          <div>
            <h2 className="alora-type-subheading">Gerbang Keamanan Go-Live &amp; Proteksi Data</h2>
            <p className="alora-type-caption mt-0.5">
              Audit kesiapan keamanan operasional, PIN staf, dan penguncian proteksi data pabrik.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge label={`${passedCount}/${report.checklist.length} Terpenuhi`} tone="neutral" />
          <StatusBadge
            label={report.readyForGoLive ? 'Siap Go-Live' : 'Mode Uji Coba / Perlu Persiapan'}
            tone={report.readyForGoLive ? 'success' : 'warning'}
          />
        </div>
      </div>

      <div className="space-y-4 p-5">
        <div className="rounded-xl border border-alora-border bg-alora-linen p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#14171A]">Sakelar Kunci Mode Produksi (Go-Live Lockdown)</span>
                <StatusBadge label={isLocked ? 'Terkunci' : 'Belum Terkunci'} tone={isLocked ? 'success' : 'warning'} size="sm" />
              </div>
              <p className="text-xs leading-relaxed text-alora-muted">
                Mengaktifkan kunci produksi menyembunyikan Panel Uji Coba, memblokir akses cepat Uji Coba, dan memblokir seluruh reset atau hapus data simulasi.
              </p>
              {isLocked && companySettings.goLiveActivatedAt && (
                <p className="text-xs font-medium tabular-nums text-alora-success-ink">
                  Dikunci sejak: {formatDateWib(companySettings.goLiveActivatedAt, true)}
                </p>
              )}
            </div>
            <button
              type="button" role="switch" aria-checked={isLocked} aria-label="Sakelar Kunci Mode Produksi Go-Live"
              onClick={() => { lockdownMutation.clearSubmitError(); setConfirmOpen(true); }}
              className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-colors ${
                isLocked ? 'bg-alora-success hover:bg-alora-success-hover' : 'bg-alora-navy hover:bg-alora-navy-light'
              }`}
            >
              {isLocked ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5 text-alora-gold-light" />}
              <span>{isLocked ? 'Mode Produksi Aktif' : 'Aktifkan Kunci Go-Live'}</span>
            </button>
          </div>
        </div>

        {report.weakPinUsers.length > 0 && (
          <div role="status" className="flex flex-col gap-3 rounded-xl border border-alora-border border-l-[3px] border-l-alora-warning bg-alora-linen px-4 py-3 text-xs text-[#14171A] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-alora-warning" />
              <div>
                <p className="font-semibold text-alora-warning-ink">
                  {report.weakPinUsers.length} akun aktif masih memakai PIN lemah atau pola uji coba berulang (0000–9999, 1234, 4321):
                </p>
                <p className="mt-0.5 leading-relaxed">{report.weakPinUsers.map((u) => u.fullName).join(', ')}</p>
              </div>
            </div>
            <button
              type="button" onClick={onJumpToUsers}
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-alora-warning-border bg-white px-3.5 py-1.5 text-xs font-semibold text-alora-warning-ink hover:bg-alora-warning-badge"
            >
              <KeyRound className="h-3.5 w-3.5" /><span>Perbarui PIN Staf</span>
            </button>
          </div>
        )}

        <ul className="divide-y divide-alora-border overflow-hidden rounded-xl border border-alora-border bg-white">
          {report.checklist.map((item) => (
            <li key={item.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
              <div className="flex min-w-0 items-start gap-2.5">
                {item.passed
                  ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-alora-success" />
                  : item.severity === 'blocker'
                    ? <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-alora-danger" />
                    : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-alora-warning" />}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#14171A]">{item.label}</div>
                  <p className="mt-0.5 text-xs text-alora-muted">{item.detail}</p>
                </div>
              </div>
              <StatusBadge
                size="sm"
                label={item.passed ? 'Terpenuhi' : item.severity === 'blocker' ? 'Wajib' : 'Disarankan'}
                tone={item.passed ? 'success' : item.severity === 'blocker' ? 'danger' : 'warning'}
              />
            </li>
          ))}
        </ul>

        {canViewTechnicalGuide ? (
        <div className="overflow-hidden rounded-xl border border-alora-border bg-alora-linen">
          <button
            type="button" aria-expanded={showSqlGuide} onClick={() => setShowSqlGuide((p) => !p)}
            className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-semibold text-alora-navy hover:bg-alora-stone"
          >
            <span className="inline-flex items-center gap-2">
              <Database className="h-4 w-4 text-alora-navy" />
              <span>Langkah Penguncian Database &amp; Pengaturan Server</span>
            </span>
            {showSqlGuide ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
          </button>
          {showSqlGuide && (
            <div className="space-y-3 border-t border-alora-border bg-white p-4 text-xs">
              <div className="space-y-1.5">
                <p className="font-semibold text-[#14171A]">
                  Tahap 1 — Kunci Reset Demo Aman (Tanpa Memblokir Login Saat Ini):
                </p>
                <p className="text-alora-muted">
                  Membekukan reset dataset demo dan inisialisasi ulang di server tanpa memutus login PIN aktif.
                </p>
                <div className="flex flex-col gap-2 rounded-xl border border-alora-border bg-alora-linen p-3 sm:flex-row sm:items-center sm:justify-between">
                  <code className="alora-code-mono break-all text-xs font-medium tracking-wider text-alora-navy">{PHASE1_DEMO_LOCK_SQL}</code>
                  <button
                    type="button" onClick={() => { void handleCopySql(PHASE1_DEMO_LOCK_SQL, 'phase1'); }}
                    className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-stone"
                  >
                    {copiedStage === 'phase1' ? <Check className="h-3.5 w-3.5 text-alora-success" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedStage === 'phase1' ? 'Tersalin' : 'Salin Perintah SQL Tahap 1'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 rounded-xl border border-alora-border border-l-[3px] border-l-alora-warning bg-alora-linen p-3 text-[#14171A]">
                <p className="font-semibold text-[#14171A]">
                  Tahap 2 — Cutover Autentikasi Server (Wajib Akun Supabase Auth Terdaftar)
                </p>
                <p className="leading-relaxed">
                  Prasyarat Wajib: Jangan mengaktifkan <code className="alora-code-mono font-semibold">require_authenticated_rpc = TRUE</code> sebelum minimal 1 akun Owner terdaftar aktif di Supabase Auth &amp; <code className="alora-code-mono font-semibold">public.profiles</code> serta <code className="alora-code-mono font-semibold">{VERCEL_AUTH_ENV_LINE}</code> aktif pada pengaturan server produksi. Mengunci akses RPC anonim lebih awal akan memblokir login PIN.
                </p>
                {isAuthCutoverActive ? (
                  <div className="flex flex-col gap-2 rounded-xl border border-alora-border bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
                    <code className="alora-code-mono break-all text-xs font-medium tracking-wider text-alora-navy">{PHASE2_AUTH_CUTOVER_SQL}</code>
                    <button
                      type="button" onClick={() => { void handleCopySql(PHASE2_AUTH_CUTOVER_SQL, 'phase2'); }}
                      className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-stone"
                    >
                      {copiedStage === 'phase2' ? <Check className="h-3.5 w-3.5 text-alora-success" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedStage === 'phase2' ? 'Tersalin' : 'Salin Perintah SQL Tahap 2'}</span>
                    </button>
                  </div>
                ) : (
                  <p className="font-medium text-alora-navy">
                    Saat ini autentikasi server belum aktif. Perintah cutover penuh baru dibuka setelah autentikasi akun server diaktifkan.
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <p className="font-semibold text-[#14171A]">3. Pengaturan autentikasi server produksi (khusus Tahap 2):</p>
                <div className="alora-code-mono rounded-xl border border-alora-border bg-alora-linen px-3 py-2 text-xs font-semibold tracking-wider text-alora-navy">
                  {VERCEL_AUTH_ENV_LINE}
                </div>
              </div>
            </div>
          )}
        </div>
        ) : (
          <div className="rounded-xl border border-alora-border bg-alora-linen px-4 py-3 text-xs text-alora-muted">
            Pengaturan penguncian server dan aktivasi login akun lanjutan dikelola oleh tim teknis saat mulai dipakai penuh.
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={isLocked ? 'Buka Kunci Mode Produksi Go-Live?' : 'Aktifkan Kunci Mode Produksi Go-Live?'}
        description={
          isLocked
            ? 'Menonaktifkan kunci produksi akan membuka kembali Panel Uji Coba dan tombol reset simulasi apabila mode uji coba aktif.'
            : 'Panel Uji Coba akan disembunyikan, akses cepat Uji Coba diblokir, dan seluruh aksi reset atau hapus data simulasi dikunci.'
        }
        variant={isLocked ? 'danger' : 'navy'}
        confirmLabel={isLocked ? 'Nonaktifkan Kunci' : 'Kunci Mode Produksi'}
        warnings={!isLocked && report.weakPinUsers.length > 0
          ? [`Masih ada ${report.weakPinUsers.length} akun aktif yang memakai PIN bawaan uji coba.`]
          : undefined}
        details={[
          { label: 'Status Saat Ini', value: isLocked ? 'Terkunci (Produksi)' : 'Mode Uji Coba' },
          { label: 'Status Tujuan', value: isLocked ? 'Mode Uji Coba' : 'Terkunci (Produksi)' },
        ]}
        isSubmitting={lockdownMutation.isSubmitting}
        errorMessage={lockdownMutation.submitError}
        onConfirm={handleConfirmLockdown}
        onCancel={() => { if (lockdownMutation.isSubmitting) return; lockdownMutation.clearSubmitError(); setConfirmOpen(false); }}
      />
    </section>
  );
};
