import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle, ArrowRight, Eye, EyeOff, Layers, Lock, Phone, QrCode, ShieldCheck, User,
} from 'lucide-react';
import { AloraLogo } from '../../components/brand/AloraLogo';
import { BRAND_WORDMARK_FONT_FAMILY } from '../../components/brand/AloraPrintBrandLockup';
import { useAloraStore } from '../../store/useAloraStore';
import { useBrowserChromeSync } from './browserChromeSync';
import { blurActiveFormControl } from './quietBootLock';

export interface LoginPageProps {
  quietBoot?: boolean;
  splashActive?: boolean;
}

export const LoginPage: React.FC<LoginPageProps> = ({ quietBoot = false, splashActive = false }) => {
  const {
    companySettings, isSupabaseAuthMode, loginWithCredentials,
    loginWithSupabaseCredentials, authNotice, dismissAuthNotice,
  } = useAloraStore();
  const [identifier, setIdentifier] = useState('');
  const [pinOrPassword, setPinOrPassword] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [credentialsArmed, setCredentialsArmed] = useState(!quietBoot);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const pinInputRef = useRef<HTMLInputElement | null>(null);
  const tabArmedRef = useRef(false);
  const submittingRef = useRef(false);

  useBrowserChromeSync();
  useEffect(() => { window.scrollTo(0, 0); }, []);

  const armCredentials = useCallback(() => {
    if (!quietBoot || splashActive) return;
    if (emailInputRef.current) {
      emailInputRef.current.readOnly = false;
      emailInputRef.current.setAttribute('autocomplete', 'username');
    }
    if (pinInputRef.current) {
      pinInputRef.current.readOnly = false;
      pinInputRef.current.type = showPin ? 'text' : 'password';
      pinInputRef.current.setAttribute('autocomplete', 'current-password');
    }
    setCredentialsArmed(true);
  }, [quietBoot, splashActive, showPin]);

  useEffect(() => {
    if (!quietBoot) { setCredentialsArmed(true); return; }
    if (splashActive) {
      blurActiveFormControl();
      if (identifier === '' && pinOrPassword === '') { tabArmedRef.current = false; setCredentialsArmed(false); }
    }
  }, [quietBoot, splashActive, identifier, pinOrPassword]);

  useEffect(() => {
    if (!quietBoot || splashActive || credentialsArmed || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab') { tabArmedRef.current = true; armCredentials(); }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [quietBoot, splashActive, credentialsArmed, armCredentials]);

  const isDisarmed = quietBoot && (splashActive || !credentialsArmed);

  const handleQuietFocus = useCallback((e: React.FocusEvent<HTMLInputElement>) => {
    if (splashActive) { e.currentTarget.blur(); return; }
    if (tabArmedRef.current || e.relatedTarget !== null) { armCredentials(); return; }
    try { if (e.currentTarget.matches?.(':focus-visible')) armCredentials(); } catch { /* ignore unsupported selector */ }
  }, [splashActive, armCredentials]);

  const handleQuietKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (isDisarmed && e.key !== 'Escape') armCredentials();
  }, [isDisarmed, armCredentials]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || isSubmitting) return;
    setErrorMsg(null);
    if (authNotice) dismissAuthNotice();
    if (!identifier.trim() || !pinOrPassword.trim()) {
      setErrorMsg(isSupabaseAuthMode
        ? 'Username / email kerja dan kata sandi wajib diisi.'
        : 'Username / email kerja dan PIN / kata sandi wajib diisi.');
      return;
    }
    if (isSupabaseAuthMode) {
      submittingRef.current = true;
      setIsSubmitting(true);
      try {
        const res = await loginWithSupabaseCredentials(identifier, pinOrPassword);
        if (!res.ok) setErrorMsg(res.message);
      } catch {
        setErrorMsg('Gagal menghubungi layanan autentikasi. Coba lagi sesaat lagi.');
      } finally {
        submittingRef.current = false;
        setIsSubmitting(false);
      }
      return;
    }
    submittingRef.current = true;
    try {
      const res = loginWithCredentials(identifier, pinOrPassword);
      if (!res.ok) setErrorMsg(res.message);
    } finally {
      submittingRef.current = false;
    }
  };

  const brandWords = companySettings.companyName.trim().split(/\s+/).filter(Boolean);
  const primaryBrandLine = brandWords[0] ?? 'Alora';
  const secondaryBrandLine = brandWords.slice(1).join(' ');

  return (
    <div
      inert={splashActive ? true : undefined}
      data-splash-inert={splashActive ? 'true' : undefined}
      className="alora-canvas-atelier alora-login-shell flex min-h-screen flex-col justify-center bg-alora-stone px-4 py-4 sm:px-6 sm:py-8 lg:px-8"
    >
      <div
        data-testid="login-surface-card"
        className="alora-surface-enter alora-login-card mx-auto grid w-full grid-cols-1 overflow-hidden rounded-2xl border border-alora-border bg-white shadow-sm lg:grid-cols-12"
      >
        {/* Left Brand Panel */}
        <div className="relative flex flex-col justify-between overflow-hidden bg-alora-navy p-4 text-white lg:col-span-5 lg:p-7 xl:p-10">
          {/* Soft Warm-Gold Radial Light */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 20% 18%, rgba(212, 175, 122, 0.24) 0%, transparent 56%), radial-gradient(circle at 86% 84%, rgba(181, 137, 90, 0.18) 0%, transparent 52%)',
            }}
          />

          {/* Subtle Geometric Fabric-Weave SVG Pattern */}
          <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.11]" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <defs>
              <pattern id="aloraWeavePattern" width="36" height="36" patternUnits="userSpaceOnUse">
                <path d="M0 18H36M18 0V36" stroke="#D4AF7A" strokeWidth="0.6" />
                <path d="M18 4L32 18L18 32L4 18Z" fill="none" stroke="#D4AF7A" strokeWidth="0.7" />
                <circle cx="18" cy="18" r="1.4" fill="#B5895A" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#aloraWeavePattern)" />
          </svg>

          <div className="relative z-10 space-y-4 lg:space-y-6">
            {/* Frosted Atelier Glass Identity Plaque */}
            <div className="alora-glass-dark rounded-2xl p-3.5 sm:p-4 lg:p-5">
              <div data-testid="login-brand-lockup" className="flex items-center gap-2.5 sm:gap-3.5">
                <span data-testid="login-brand-emblem" className="inline-flex h-14 w-14 shrink-0 items-center justify-center sm:h-16 sm:w-16 lg:h-[4.25rem] lg:w-[4.25rem]">
                  <AloraLogo variant="navy" size="lg" showWordmark={false} className="h-full w-full [&>svg]:h-full [&>svg]:w-full" />
                </span>

                <svg viewBox="0 0 16 112" fill="none" aria-hidden="true" data-testid="login-brand-wavy-divider" className="h-[3.25rem] w-3 shrink-0 sm:h-[3.875rem] sm:w-3.5 lg:h-16 lg:w-3.5">
                  <defs>
                    <linearGradient id="aloraLoginDividerGold" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#8A6136" stopOpacity="0.15" />
                      <stop offset="28%" stopColor="#D4AF7A" />
                      <stop offset="52%" stopColor="#FFF2D1" />
                      <stop offset="78%" stopColor="#B5895A" />
                      <stop offset="100%" stopColor="#8A6136" stopOpacity="0.15" />
                    </linearGradient>
                  </defs>
                  <path d="M8 4 C 13 24, 3 44, 8 60 C 13 76, 3 94, 8 108" stroke="url(#aloraLoginDividerGold)" strokeWidth="1.75" strokeLinecap="round" />
                  <path d="M8 10 C 5 28, 11 46, 8 62 C 5 78, 11 94, 8 104" stroke="#FFF2D1" strokeOpacity="0.34" strokeWidth="0.7" strokeLinecap="round" />
                </svg>

                <div data-testid="login-brand-text-stack" className="flex min-w-0 flex-col items-start text-left">
                  <h1 className="font-editorial alora-brand-wordmark flex flex-col items-start uppercase text-[#F5EFE6]" style={{ fontFamily: BRAND_WORDMARK_FONT_FAMILY }}>
                    <span data-testid="login-brand-wordmark-primary" className="alora-brand-wordmark block whitespace-nowrap text-[1.5rem] font-semibold leading-[0.9] tracking-[0.18em] sm:text-[1.75rem] lg:text-[1.875rem]" style={{ fontFamily: BRAND_WORDMARK_FONT_FAMILY }}>
                      {primaryBrandLine}
                    </span>
                    {secondaryBrandLine && (
                      <span data-testid="login-brand-wordmark-secondary" className="alora-brand-wordmark mt-1 block whitespace-nowrap text-[0.875rem] font-medium leading-[1.05] tracking-[0.33em] sm:text-[1.05rem] sm:tracking-[0.35em] lg:text-[1.125rem]" style={{ fontFamily: BRAND_WORDMARK_FONT_FAMILY }}>
                        {secondaryBrandLine}
                      </span>
                    )}
                  </h1>
                  <p data-testid="login-brand-subtitle" className="mt-1.5 block whitespace-nowrap font-sans text-[0.6875rem] font-medium leading-[1.2] tracking-[0.04em] text-[#E6DEC8] sm:mt-2 sm:text-xs sm:tracking-[0.06em]">
                    Inventory &amp; Production System
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-alora-gold/20 pt-2.5 text-xs text-alora-linen lg:mt-4 lg:pt-3.5">
                <span>{companySettings.address}</span>
                <span className="inline-flex items-center gap-1.5 tabular-nums text-alora-gold-light">
                  <Phone className="h-3.5 w-3.5" />
                  {companySettings.phone}
                </span>
              </div>
            </div>

            <div className="hidden items-center gap-2.5 lg:flex">
              <div className="h-px flex-1 bg-alora-gold/45" />
              <span className="h-1.5 w-1.5 rotate-45 bg-alora-gold-light" />
              <div className="h-px w-10 bg-alora-gold/25" />
            </div>

            <ul className="hidden space-y-3.5 text-sm text-[#E6E2D8] lg:block">
              <li className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-alora-gold/30 bg-alora-navy-light text-alora-gold-light">
                  <QrCode className="h-4 w-4" />
                </span>
                <span className="leading-snug">
                  Label QR roll kain mentah &amp; stok barang jadi
                </span>
              </li>
              <li className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-alora-gold/30 bg-alora-navy-light text-alora-gold-light">
                  <Layers className="h-4 w-4" />
                </span>
                <span className="leading-snug">
                  Kendali alur meja gelar, jahit, kancing, QC hingga uap
                </span>
              </li>
              <li className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-alora-gold/30 bg-alora-navy-light text-alora-gold-light">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <span className="leading-snug">
                  Laporan persediaan, HPP seri &amp; upah sesuai wewenang divisi
                </span>
              </li>
            </ul>
          </div>

          <div className="relative z-10 mt-8 hidden border-t border-white/12 pt-3.5 text-xs text-[#E6DEC8] lg:block">
            Zona Waktu Pencatatan Buku Besar: <span className="font-semibold text-alora-gold-light">Asia/Jakarta (WIB)</span>
          </div>
        </div>

        {/* Right Live Production Login Panel */}
        <div className="flex flex-col justify-center bg-white p-4 sm:p-10 lg:col-span-7">
          <div className="mx-auto w-full max-w-md">
            <div className="border-b border-alora-border pb-4">
              <div className="alora-type-overline">Otorisasi akun kerja</div>
              <h2 className="font-display mt-1 text-xl font-bold text-[#14171A] sm:text-2xl">Masuk ke Sistem Kerja</h2>
              <p className="mt-1 text-xs text-alora-muted">
                {isSupabaseAuthMode
                  ? 'Masuk menggunakan username atau email kerja dan kata sandi akun terdaftar.'
                  : 'Gunakan username atau email kerja dan PIN / kata sandi resmi divisi Anda.'}
              </p>
            </div>

            {(errorMsg ?? authNotice) && (
              <div role="alert" className="alora-toast-enter mt-5 flex items-start gap-2.5 rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-3 text-xs font-medium text-alora-danger-ink">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-alora-danger" />
                <span>{errorMsg ?? authNotice}</span>
              </div>
            )}

            <form
              onSubmit={(e) => { void handleSubmit(e); }}
              data-auth-mode={isSupabaseAuthMode ? 'supabase' : 'demo'}
              className="mt-6 space-y-4"
            >
              <div>
                <label htmlFor="alora-login-email" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                  Username atau Email Kerja
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526071] sm:left-3.5" />
                  <input
                    ref={emailInputRef} id="alora-login-email" name="username" type="text" inputMode="email"
                    required readOnly={isDisarmed || undefined} disabled={isSubmitting} tabIndex={splashActive ? -1 : undefined}
                    value={identifier} onChange={(e) => { if (authNotice) dismissAuthNotice(); setIdentifier(e.target.value); }}
                    onPointerDown={quietBoot ? armCredentials : undefined}
                    onTouchStart={quietBoot ? armCredentials : undefined}
                    onMouseDown={quietBoot ? armCredentials : undefined}
                    onClick={quietBoot ? armCredentials : undefined}
                    onKeyDown={quietBoot ? handleQuietKeyDown : undefined}
                    onFocus={quietBoot ? handleQuietFocus : undefined}
                    placeholder="cth: gudang atau nama@aloragarment.id"
                    autoComplete={isDisarmed ? 'off' : 'username'} autoCorrect="off" autoCapitalize="none" spellCheck={false}
                    className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-alora-linen pl-9 pr-3 py-2.5 text-sm text-[#14171A] placeholder:text-xs transition-colors focus:border-alora-navy focus:bg-white focus:outline-none sm:pl-10 sm:pr-3.5 sm:placeholder:text-sm disabled:cursor-not-allowed disabled:opacity-65"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="alora-login-pin" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                  {isSupabaseAuthMode ? 'Kata Sandi' : 'PIN / Kata Sandi'}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526071] sm:left-3.5" />
                  <input
                    ref={pinInputRef} id="alora-login-pin" name="pinCode"
                    type={showPin || (!isSupabaseAuthMode && isDisarmed && pinOrPassword.length === 0) ? 'text' : 'password'}
                    required readOnly={isDisarmed || undefined} disabled={isSubmitting} tabIndex={splashActive ? -1 : undefined}
                    value={pinOrPassword} onChange={(e) => { if (authNotice) dismissAuthNotice(); setPinOrPassword(e.target.value); }}
                    onPointerDown={quietBoot ? armCredentials : undefined}
                    onTouchStart={quietBoot ? armCredentials : undefined}
                    onMouseDown={quietBoot ? armCredentials : undefined}
                    onClick={quietBoot ? armCredentials : undefined}
                    onKeyDown={quietBoot ? handleQuietKeyDown : undefined}
                    onFocus={quietBoot ? handleQuietFocus : undefined}
                    placeholder={isSupabaseAuthMode ? 'Masukkan kata sandi akun kerja' : 'Masukkan PIN atau kata sandi'}
                    autoComplete={isDisarmed ? 'off' : 'current-password'}
                    className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-alora-linen pl-9 pr-12 py-2.5 text-sm text-[#14171A] placeholder:text-xs transition-colors focus:border-alora-navy focus:bg-white focus:outline-none sm:pl-10 sm:placeholder:text-sm disabled:cursor-not-allowed disabled:opacity-65"
                  />
                  <button
                    type="button" tabIndex={splashActive ? -1 : undefined} disabled={isSubmitting}
                    onClick={() => setShowPin((prev) => !prev)}
                    className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[#526071] hover:bg-alora-stone hover:text-[#14171A]"
                    aria-label={showPin ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit" disabled={isSubmitting} tabIndex={splashActive ? -1 : undefined}
                className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-alora-navy px-4 py-2.5 text-sm font-semibold text-alora-linen transition-colors hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-65"
              >
                <span>{isSubmitting ? 'Memverifikasi Akun...' : 'Masuk ke Sistem'}</span>
                <ArrowRight className="h-4 w-4 text-alora-gold-light" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
