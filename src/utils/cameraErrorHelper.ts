export type CameraErrorKind =
  | 'insecure_context' | 'unsupported' | 'permission_denied' | 'overconstrained'
  | 'not_found' | 'in_use' | 'timeout' | 'unknown';

export interface CameraErrorInfo {
  kind: CameraErrorKind;
  title: string;
  message: string;
  steps: readonly string[];
  canRetry: boolean;
}

export interface CameraErrorContext {
  isSecureContext?: boolean;
  hasMediaDevices?: boolean;
  userAgent?: string;
  isStandalone?: boolean;
  maxTouchPoints?: number;
}

interface ExtractedError { kind: string; name: string; message: string; }

function extractErrorDetails(err: unknown): ExtractedError {
  if (typeof err === 'string') return { kind: '', name: '', message: err };
  if (typeof err !== 'object' || err === null) return { kind: '', name: '', message: '' };
  const rec = err as Record<string, unknown>;
  const cause = rec.cause !== undefined ? extractErrorDetails(rec.cause) : null;
  return {
    kind: (typeof rec.kind === 'string' ? rec.kind.toLowerCase() : '') || cause?.kind || '',
    name: (typeof rec.name === 'string' ? rec.name : '') || cause?.name || '',
    message: (typeof rec.message === 'string' ? rec.message : '') || cause?.message || '',
  };
}

function buildPermissionSteps(ua: string, isStandalone: boolean, maxTouchPoints: number): readonly string[] {
  const isIos = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1);
  const isChromeIos = /CriOS/i.test(ua);
  const isMacSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg|CriOS|FxiOS|OPR/i.test(ua) && !isIos;
  if (isStandalone) {
    return [
      'Buka Pengaturan iPhone > Safari > Kamera > Izinkan, atau buka lewat Safari terlebih dahulu.',
      'Kembali ke aplikasi lalu tekan Coba Lagi Kamera.',
    ];
  }
  if (isChromeIos) {
    return ['Buka Pengaturan iPhone > Chrome > aktifkan akses Kamera, lalu muat ulang halaman.'];
  }
  if (isIos) {
    return ['Ketuk ikon aA / Pengaturan Situs di bilah alamat > Kamera > Izinkan, lalu muat ulang.'];
  }
  if (isMacSafari) {
    return ['Buka Safari > Pengaturan untuk situs ini > Kamera > Izinkan, lalu muat ulang.'];
  }
  return ['Klik ikon izin kamera di bilah alamat aplikasi perangkat lalu pilih Izinkan, kemudian coba lagi.'];
}

export function classifyCameraError(err: unknown, context?: CameraErrorContext): CameraErrorInfo {
  const ua = context?.userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const isStandalone = context?.isStandalone ?? false;
  const maxTouchPoints = context?.maxTouchPoints ?? (typeof navigator !== 'undefined' ? (navigator.maxTouchPoints ?? 0) : 0);
  const { kind, name, message } = extractErrorDetails(err);

  if (
    context?.isSecureContext === false || kind === 'insecure-context' ||
    kind === 'security' || name === 'SecurityError' || /secure context/i.test(message)
  ) {
    return {
      kind: 'insecure_context',
      title: 'Kamera butuh tautan HTTPS',
      message: 'iPhone dan Safari memblokir kamera pada tautan http://. Buka tautan https:// atau gunakan input manual di atas / daftar di bawah.',
      steps: ['Pastikan alamat pada aplikasi perangkat diawali https:// (bukan http://), atau pakai input manual di atas.'],
      canRetry: false,
    };
  }
  if (context?.hasMediaDevices === false || kind === 'unsupported' || /stream api|mediadevices|getusermedia/i.test(message)) {
    return {
      kind: 'unsupported',
      title: 'Aplikasi perangkat tidak mendukung kamera',
      message: 'Aplikasi perangkat ini tidak menyediakan fitur kamera perangkat. Gunakan Safari/Chrome terbaru atau input manual di atas.',
      steps: ['Buka di Safari atau Chrome versi terbaru, atau gunakan input manual di atas / daftar di bawah.'],
      canRetry: false,
    };
  }
  if (
    kind === 'permission-denied' || kind === 'permission' ||
    name === 'NotAllowedError' || name === 'PermissionDeniedError' || /permission|not allowed|denied/i.test(message)
  ) {
    return {
      kind: 'permission_denied',
      title: 'Izin kamera ditolak',
      message: 'Akses kamera diblokir aplikasi atau perangkat. Izinkan kamera untuk memindai QR, atau pakai input manual di atas.',
      steps: buildPermissionSteps(ua, isStandalone, maxTouchPoints),
      canRetry: true,
    };
  }
  if (kind === 'overconstrained' || name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError' || /overconstrained|constraint/i.test(message)) {
    return {
      kind: 'overconstrained',
      title: 'Resolusi kamera tidak cocok',
      message: 'Setelan lensa atau resolusi kamera tidak didukung perangkat ini. Tekan Coba Lagi Kamera untuk setelan standar.',
      steps: ['Tekan Coba Lagi Kamera, atau gunakan input manual di atas / daftar di bawah.'],
      canRetry: true,
    };
  }
  if (kind === 'no-camera' || kind === 'not_found' || name === 'NotFoundError' || name === 'DevicesNotFoundError' || /no camera|requested device not found|not found/i.test(message)) {
    return {
      kind: 'not_found',
      title: 'Kamera tidak ditemukan',
      message: 'Tidak ada kamera yang terdeteksi pada perangkat ini. Gunakan scanner USB, input manual di atas, atau daftar di bawah.',
      steps: ['Pastikan perangkat memiliki kamera aktif, atau pilih kode QR dari daftar di bawah.'],
      canRetry: true,
    };
  }
  if (kind === 'in-use' || kind === 'aborted' || name === 'NotReadableError' || name === 'AbortError' || name === 'TrackStartError' || /in use|could not start video source|not readable|aborted/i.test(message)) {
    return {
      kind: 'in_use',
      title: 'Kamera sedang dipakai aplikasi lain',
      message: 'Kamera sedang digunakan aplikasi atau tab lain. Tutup aplikasi lain lalu tekan Coba Lagi Kamera.',
      steps: ['Tutup aplikasi kamera, video call, atau tab lain, lalu tekan Coba Lagi Kamera.'],
      canRetry: true,
    };
  }
  if (kind === 'timeout' || /timed?\s*out|timeout/i.test(message)) {
    return {
      kind: 'timeout',
      title: 'Kamera terlalu lama merespons',
      message: 'Inisialisasi kamera melewati batas waktu. Tekan Coba Lagi Kamera atau gunakan input manual di atas.',
      steps: ['Tekan Coba Lagi Kamera untuk mencoba ulang, atau pilih kode QR dari daftar di bawah.'],
      canRetry: true,
    };
  }
  return {
    kind: 'unknown',
    title: 'Kamera tidak dapat dibuka',
    message: 'Terjadi kendala saat membuka kamera QR. Tekan Coba Lagi Kamera atau gunakan input manual di atas atau daftar di bawah.',
    steps: ['Tekan Coba Lagi Kamera, atau gunakan scanner USB / input manual di atas / daftar di bawah.'],
    canRetry: true,
  };
}
