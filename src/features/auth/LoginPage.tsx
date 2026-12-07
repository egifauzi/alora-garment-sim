import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Phone,
  QrCode,
  ShieldCheck,
  User,
} from 'lucide-react';
import { AloraLogo } from '../../components/brand/AloraLogo';
import { BRAND_WORDMARK_FONT_FAMILY } from '../../components/brand/AloraPrintBrandLockup';
import { useAloraStore } from '../../store/useAloraStore';

export const LoginPage: React.FC = () => {
  const { companySettings, loginWithCredentials } = useAloraStore();
  const [identifier, setIdentifier] = useState('');
  const [pinOrPassword, setPinOrPassword] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!identifier.trim() || !pinOrPassword.trim()) {
      setErrorMsg('Username / email kerja dan PIN / kata sandi wajib diisi.');
      return;
    }

    const res = loginWithCredentials(identifier, pinOrPassword);
    if (!res.ok) {
      setErrorMsg(res.message);
    }
  };

  return (
    <div className="alora-canvas-atelier flex min-h-screen flex-col justify-center bg-alora-stone px-4 py-4 sm:px-6 sm:py-8 lg:px-8">
      <div className="alora-surface-enter mx-auto grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-2xl border border-alora-border bg-white shadow-sm lg:grid-cols-12">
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
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.11]"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <defs>
              <pattern
                id="aloraWeavePattern"
                width="36"
                height="36"
                patternUnits="userSpaceOnUse"
              >
                <path d="M0 18H36M18 0V36" stroke="#D4AF7A" strokeWidth="0.6" />
                <path
                  d="M18 4L32 18L18 32L4 18Z"
                  fill="none"
                  stroke="#D4AF7A"
                  strokeWidth="0.7"
                />
                <circle cx="18" cy="18" r="1.4" fill="#B5895A" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#aloraWeavePattern)" />
          </svg>

          <div className="relative z-10 space-y-4 lg:space-y-6">
            {/* Frosted Atelier Glass Identity Plaque */}
            <div className="alora-glass-dark rounded-2xl p-3.5 lg:p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-alora-gold/40 bg-alora-navy-dark/80 lg:h-12 lg:w-12">
                  <AloraLogo variant="navy" size="md" showWordmark={false} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-[0.02em] text-alora-gold-light">
                    Inventory &amp; Production System
                  </p>
                  <div className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-medium text-alora-linen lg:mt-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-alora-gold-light" />
                    <span>Manajemen Produksi Garmen</span>
                  </div>
                </div>
              </div>

              <h1
                className="font-editorial alora-brand-wordmark mt-3 text-[1.75rem] font-semibold uppercase leading-[1.12] tracking-[0.12em] text-white sm:text-[2rem] lg:mt-5"
                style={{ fontFamily: BRAND_WORDMARK_FONT_FAMILY, letterSpacing: '0.12em' }}
              >
                {companySettings.companyName}
              </h1>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-2.5 text-xs text-alora-linen lg:mt-4 lg:pt-3.5">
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

          <div className="relative z-10 mt-8 hidden border-t border-white/12 pt-3.5 text-xs text-slate-300 lg:block">
            Zona Waktu Pencatatan Buku Besar: <span className="font-semibold text-alora-gold-light">Asia/Jakarta (WIB)</span>
          </div>
        </div>

        {/* Right Live Production Login Panel */}
        <div className="flex flex-col justify-center bg-white p-5 sm:p-10 lg:col-span-7">
          <div className="mx-auto w-full max-w-md">
            <div className="border-b border-alora-border pb-4">
              <div className="alora-type-overline">
                Otorisasi akun kerja
              </div>
              <h2 className="font-display mt-1 text-xl font-bold text-[#14171A] sm:text-2xl">
                Masuk ke Sistem Kerja
              </h2>
              <p className="mt-1 text-xs text-alora-muted">
                Gunakan username atau email kerja dan PIN / kata sandi resmi divisi Anda.
              </p>
            </div>

            {errorMsg && (
              <div role="alert" className="alora-toast-enter mt-5 flex items-start gap-2.5 rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-3 text-xs font-medium text-alora-danger-ink">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-alora-danger" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="alora-login-email"
                  className="mb-1.5 block text-xs font-semibold text-[#14171A]"
                >
                  Username atau Email Kerja
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526071]" />
                  <input
                    id="alora-login-email"
                    name="username"
                    type="text"
                    inputMode="email"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="cth: gudang atau nama@aloragarment.id"
                    autoComplete="username"
                    className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-alora-linen pl-10 pr-3.5 py-2.5 text-sm text-[#14171A] transition-colors focus:border-alora-navy focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="alora-login-pin"
                  className="mb-1.5 block text-xs font-semibold text-[#14171A]"
                >
                  PIN / Kata Sandi
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526071]" />
                  <input
                    id="alora-login-pin"
                    name="pinCode"
                    type={showPin ? 'text' : 'password'}
                    required
                    value={pinOrPassword}
                    onChange={(e) => setPinOrPassword(e.target.value)}
                    placeholder="Masukkan PIN atau kata sandi"
                    autoComplete="current-password"
                    className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-alora-linen pl-10 pr-12 py-2.5 text-sm text-[#14171A] transition-colors focus:border-alora-navy focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((prev) => !prev)}
                    className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[#526071] hover:bg-alora-stone hover:text-[#14171A]"
                    aria-label={showPin ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-alora-navy px-4 py-2.5 text-sm font-semibold text-alora-linen transition-colors hover:bg-alora-navy-light"
              >
                <span>Masuk ke Sistem</span>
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
