import { useEffect, useState } from 'react';
import {
  ExternalLink,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Laptop,
  LogIn,
  LogOut,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import {
  buildStarterOfflinePayload,
  downloadOfflineDesktopHtml,
  fetchLogoDataUrl,
  type OfflineDownloadHandle,
} from '../lib/offlineDesktopGenerator';
import { DEFAULT_SCHOOL_SETTINGS, MAX_LENGTHS, type SessionState } from '../types/school';
import { GoogleSignInButton } from './GoogleSignInButton';
import { OfflineIndicator } from './OfflineIndicator';
import { PWAInstallButton } from './PWAInstallButton';

export function SchoolCrest({ className = 'w-16 h-16' }: { className?: string }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <div
        className={`${className} rounded-full bg-[#173f7b]/10 border border-[#b38b24]/40 flex items-center justify-center text-[#173f7b]`}
      >
        <GraduationCap className="w-8 h-8" />
      </div>
    );
  }

  return (
    <img
      src="/school-logo.png"
      alt="شعار مدرسة الحرم المكي الابتدائية الخاصة"
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${className} object-contain`}
    />
  );
}

type LoginTab = 'staff' | 'admin';

export function AuthGate({
  session,
  authBusy,
  authError,
  offlineWarning = false,
  onRetryConnection,
  onGoogleSignIn,
  onStaffSignIn,
  onSignOut,
}: {
  session: SessionState;
  authBusy: boolean;
  authError: string | null;
  offlineWarning?: boolean;
  onRetryConnection?: () => void;
  onGoogleSignIn: () => void;
  onStaffSignIn: (username: string, passcode: string) => Promise<void> | void;
  onSignOut: () => void;
}) {
  const [loginTab, setLoginTab] = useState<LoginTab>('admin');
  const [username, setUsername] = useState('');
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [downloadingStarter, setDownloadingStarter] = useState(false);
  const [starterDownload, setStarterDownload] = useState<OfflineDownloadHandle | null>(null);
  const [starterError, setStarterError] = useState('');

  useEffect(() => {
    return () => {
      starterDownload?.revoke();
    };
  }, [starterDownload]);

  async function handleDownloadStarterOffline() {
    setDownloadingStarter(true);
    setStarterError('');
    try {
      const logo = await fetchLogoDataUrl();
      const handle = downloadOfflineDesktopHtml(buildStarterOfflinePayload(), logo);
      setStarterDownload(handle);
    } catch {
      setStarterError('تعذر تجهيز ملف نسخة الكمبيوتر. تأكد من استخدام متصفح حديث.');
    } finally {
      setDownloadingStarter(false);
    }
  }

  if (session.status === 'loading') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-md w-full text-center">
          <SchoolCrest className="w-16 h-16 mx-auto mb-4" />
          <div className="h-5 w-48 bg-slate-100 rounded mx-auto mb-3 animate-pulse" />
          <div className="h-4 w-64 bg-slate-100 rounded mx-auto animate-pulse" />
        </div>
      </div>
    );
  }

  if (session.status === 'unauthorized') {
    const title =
      session.reason === 'inactive'
        ? 'تم إيقاف صلاحية هذا الحساب مؤقتاً'
        : session.reason === 'session_expired'
          ? 'انتهت صلاحية الجلسة أو تم تغيير كلمة السر'
          : session.reason === 'unverified'
            ? 'البريد الإلكتروني غير موثق'
            : 'هذا البريد غير مخول كحساب مدير';

    const message =
      session.reason === 'inactive'
        ? 'تم تعطيل وصول حسابك من قبل المشرف. يرجى التواصل مع مدير المدرسة لإعادة التفعيل.'
        : session.reason === 'session_expired'
          ? 'قام المشرف بتحديث بيانات الدخول أو كلمة السر الخاصة بك. يرجى تسجيل الدخول مجدداً بالاسم وكلمة السر الجديدة.'
          : session.reason === 'unverified'
            ? 'يرجى استخدام حساب Google موثق البريد الإلكتروني للمتابعة.'
            : 'الدخول عبر Google مخصص لحساب المدير والمشرف فقط. إذا كنت وكيلاً أو مرشد صف أو معلم مادة، اضغط «تبديل الحساب» ثم اختر تبويب الدخول بالاسم وكلمة السر.';

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-lg w-full">
          <div className="flex items-center gap-4 pb-5 border-b border-slate-100">
            <SchoolCrest className="w-14 h-14 shrink-0" />
            <div>
              <h1 className="text-lg font-bold text-slate-900">{DEFAULT_SCHOOL_SETTINGS.schoolName}</h1>
              <p className="text-xs text-slate-500 mt-0.5">نظام إدخال الدرجات وإصدار النتائج</p>
            </div>
          </div>

          <div className="py-6">
            <div className="flex items-start gap-3 mb-4">
              <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-bold text-slate-900">{title}</h2>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{message}</p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 text-sm text-slate-700 flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-500">الحساب الحالي:</span>
              <span className="font-mono-num font-medium text-slate-900" dir="ltr">
                {session.email || session.displayName}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>تبديل الحساب</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  function handleStaffSubmit(e: React.FormEvent) {
    e.preventDefault();
    void onStaffSignIn(username, passcode);
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full grid md:grid-cols-5 overflow-hidden">
        <div className="md:col-span-2 bg-[#173f7b] text-white p-8 flex flex-col justify-between">
          <div>
            <div className="w-20 h-20 rounded-xl bg-white p-2 flex items-center justify-center mb-6">
              <SchoolCrest className="w-16 h-16" />
            </div>
            <h1 className="text-xl font-bold leading-snug text-balance">
              {DEFAULT_SCHOOL_SETTINGS.schoolName}
            </h1>
            <p className="text-sm text-slate-200 mt-3 leading-relaxed">
              منصة موحدة وآمنة لرصد درجات الفترتين الأولى والأخيرة، وإصدار الشهادات وكشوف النتائج المعتمدة.
            </p>
          </div>
          <div className="pt-8 mt-8 border-t border-white/15 text-xs text-slate-200 space-y-1">
            <div>{DEFAULT_SCHOOL_SETTINGS.ministryLine}</div>
            <div>{DEFAULT_SCHOOL_SETTINGS.localityLine} · {DEFAULT_SCHOOL_SETTINGS.officeLine}</div>
          </div>
        </div>

        <div className="md:col-span-3 p-8 flex flex-col justify-center">
          <h2 className="text-lg font-bold text-slate-900">تسجيل الدخول للنظام</h2>

          {/* Mode Switcher */}
          <div className="mt-4 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setLoginTab('admin')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                loginTab === 'admin'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>المدير (بالإيميل)</span>
            </button>
            <button
              type="button"
              onClick={() => setLoginTab('staff')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                loginTab === 'staff'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>الوكيل / المرشد / المعلم</span>
            </button>
          </div>

          {offlineWarning && (
            <div className="mt-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-3 leading-relaxed">
              <span>
                لا يوجد اتصال بالإنترنت حالياً. تسجيل الدخول لأول مرة على جهاز جديد يتطلب إنترنت مرة واحدة فقط، وبعدها يعمل التطبيق بدون إنترنت وتتم المزامنة تلقائياً عند عودة الشبكة.
              </span>
              {onRetryConnection && (
                <button
                  type="button"
                  onClick={onRetryConnection}
                  className="px-2.5 py-1 rounded border border-amber-300 bg-white font-semibold hover:bg-amber-100 cursor-pointer shrink-0"
                >
                  إعادة الفحص
                </button>
              )}
            </div>
          )}

          {authError && (
            <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 leading-relaxed">
              {authError}
            </div>
          )}

          {loginTab === 'admin' ? (
            <div className="mt-5">
              <p className="text-sm text-slate-600 leading-relaxed mb-5">
                سجّل الدخول بحساب Google المعتمد للمدير والمشرف لإدارة المدرسة والوكلاء والمرشدين.
              </p>

              <GoogleSignInButton
                onClick={onGoogleSignIn}
                disabled={authBusy}
                fullWidth
                label={authBusy ? 'جاري التحقق من الحساب...' : 'تسجيل الدخول بحساب Google'}
              />
            </div>
          ) : (
            <form onSubmit={handleStaffSubmit} className="mt-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                أدخل اسم الدخول وكلمة السر الخاصة بك كما حددتها الإدارة.
              </p>

              <div>
                <label htmlFor="staff_username" className="block text-xs font-semibold text-slate-700 mb-1">
                  اسم الدخول
                </label>
                <input
                  id="staff_username"
                  type="text"
                  autoComplete="off"
                  maxLength={MAX_LENGTHS.USERNAME}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="أدخل اسم الدخول"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25 focus:border-[#173f7b]"
                />
              </div>

              <div>
                <label htmlFor="staff_passcode" className="block text-xs font-semibold text-slate-700 mb-1">
                  كلمة السر
                </label>
                <div className="relative">
                  <input
                    id="staff_passcode"
                    type={showPasscode ? 'text' : 'password'}
                    autoComplete="current-password"
                    maxLength={64}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="أدخل كلمة السر"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25 focus:border-[#173f7b]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((v) => !v)}
                    aria-label={showPasscode ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#173f7b] text-white text-sm font-semibold hover:bg-[#133364] transition-colors cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                <span>{authBusy ? 'جاري تسجيل الدخول...' : 'تسجيل الدخول'}</span>
              </button>
            </form>
          )}

          <div className="mt-6 pt-4 border-t border-slate-100 space-y-3">
            <p className="text-xs text-slate-500 leading-relaxed">
              يدخل المدير بالإيميل لإدارة النظام، بينما يدخل الوكيل والمرشد ومعلم المادة بالاسم وكلمة السر المعتمدة مع إمكانية تعديل كلمة السر من داخل الحساب.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={downloadingStarter}
                onClick={() => void handleDownloadStarterOffline()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Laptop className="w-3.5 h-3.5 text-[#173f7b]" />
                <span>
                  {downloadingStarter
                    ? 'جاري تجهيز نسخة الكمبيوتر...'
                    : 'تنزيل نسخة الكمبيوتر (بدون إنترنت)'}
                </span>
              </button>
              <PWAInstallButton />
            </div>
            {starterError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {starterError}
              </p>
            )}
            {starterDownload && (
              <div className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 space-y-1">
                <div>تم تجهيز الملف. إذا لم يبدأ التنزيل تلقائياً اضغط هنا:</div>
                <a
                  href={starterDownload.url}
                  download={starterDownload.filename}
                  rel="noopener"
                  className="inline-flex items-center gap-1 font-bold text-[#173f7b] underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="font-mono-num" dir="ltr">
                    {starterDownload.filename}
                  </span>
                </a>
              </div>
            )}
            <p className="text-[11px] text-slate-400">
              لتنزيل نسخة الكمبيوتر محملة بجميع الصفوف والطلاب تلقائياً، سجّل الدخول أولاً ثم اختر «نسخة الكمبيوتر والمزامنة».
            </p>
          </div>
        </div>
      </div>
      <OfflineIndicator />
    </div>
  );
}
