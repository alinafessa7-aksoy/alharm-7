import { useEffect, useState, type ChangeEvent } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Laptop,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { validateBackupPayload } from '../lib/exporters';
import { getReadableFirestoreMessage } from '../lib/firebase';
import { normalizeArabicText } from '../lib/grading';
import {
  buildStarterOfflinePayload,
  downloadOfflineDesktopHtml,
  fetchLogoDataUrl,
  type OfflineDownloadHandle,
} from '../lib/offlineDesktopGenerator';
import {
  buildOfflineDesktopSnapshot,
  syncOfflinePackageToFirestore,
  type OfflineSyncResult,
} from '../services/firestoreService';
import type {
  SchoolBackupPayload,
  SchoolClass,
  SchoolSettings,
  StaffMember,
} from '../types/school';

export function OfflineSyncDialog({
  open,
  onClose,
  settings,
  classes,
  staff,
  assignedClassIds,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  settings: SchoolSettings;
  classes: SchoolClass[];
  staff: StaffMember;
  assignedClassIds: string[];
  onToast: (kind: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [downloadingPc, setDownloadingPc] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [readyDownload, setReadyDownload] = useState<OfflineDownloadHandle | null>(null);
  const [parsedPayload, setParsedPayload] = useState<SchoolBackupPayload | null>(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [fileError, setFileError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<OfflineSyncResult | null>(null);

  useEffect(() => {
    return () => {
      readyDownload?.revoke();
    };
  }, [readyDownload]);

  if (!open) return null;

  async function handleDownloadOfflinePc() {
    setDownloadingPc(true);
    setDownloadError('');
    try {
      const [logoDataUrl, snapshot] = await Promise.all([
        fetchLogoDataUrl(),
        classes.length > 0
          ? buildOfflineDesktopSnapshot(settings, classes)
          : Promise.resolve(buildStarterOfflinePayload(settings)),
      ]);
      const roleLabel =
        staff.role === 'admin'
          ? 'المدير والمشرف'
          : staff.role === 'deputy'
            ? 'وكيل المدرسة'
            : 'مرشد صف معتمد';
      const handle = downloadOfflineDesktopHtml(snapshot, logoDataUrl, undefined, {
        displayName: staff.displayName,
        username: staff.email || staff.username,
        roleLabel,
      });
      setReadyDownload(handle);
      onToast(
        'success',
        'تم تجهيز نسخة الكمبيوتر بنجاح. افتح الملف بمتصفح Chrome أو Edge على الكمبيوتر.',
      );
    } catch (err) {
      const msg = getReadableFirestoreMessage(err, 'تعذر تجهيز نسخة الكمبيوتر.');
      setDownloadError(msg);
      onToast('error', msg);
    } finally {
      setDownloadingPc(false);
    }
  }

  function handleSelectSyncFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setSyncResult(null);
    setFileError('');
    setParsedPayload(null);
    if (!file) {
      setSelectedFileName('');
      return;
    }
    setSelectedFileName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = JSON.parse(String(reader.result || ''));
        const validated = validateBackupPayload(raw);
        if (validated.valid === false) {
          setFileError(validated.error);
          return;
        }
        setParsedPayload(validated.data);
      } catch {
        setFileError('تعذر قراءة الملف. تأكد من اختيار ملف المزامنة (.json) المصدر من نسخة الكمبيوتر.');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  async function handleRunSync() {
    if (!parsedPayload) return;
    setSyncing(true);
    setFileError('');
    try {
      const result = await syncOfflinePackageToFirestore(
        parsedPayload,
        staff,
        assignedClassIds,
        classes,
      );
      setSyncResult(result);
      onToast(
        'success',
        `تمت المزامنة بنجاح: ${result.addedStudents} طالب جديد، ${result.savedScores} سجل درجات محدث.`,
      );
    } catch (err) {
      const msg = getReadableFirestoreMessage(err, 'تعذر إتمام المزامنة إلى قاعدة البيانات.');
      setFileError(msg);
      onToast('error', msg);
    } finally {
      setSyncing(false);
    }
  }

  const totalStudentsInFile = parsedPayload
    ? parsedPayload.classes.reduce((n, c) => n + c.students.length, 0)
    : 0;
  const totalScoresInFile = parsedPayload
    ? parsedPayload.classes.reduce((n, c) => n + c.scores.length, 0)
    : 0;

  const guideSkippedEstimate =
    parsedPayload && staff.role === 'guide'
      ? parsedPayload.classes.filter((incCls) => {
          const matched = classes.find(
            (c) =>
              c.id === incCls.id ||
              normalizeArabicText(c.name) === normalizeArabicText(incCls.name),
          );
          return !matched || !assignedClassIds.includes(matched.id);
        }).length
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-5 sm:p-6 shadow-xl space-y-5 my-6">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-[#173f7b]/10 text-[#173f7b] flex items-center justify-center shrink-0">
              <Laptop className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                نسخة الكمبيوتر (بدون إنترنت) والمزامنة للهاتف
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                التطبيق نفسه يعمل الآن بدون إنترنت وتُزامَن تعديلاته تلقائياً عند عودة الشبكة، ويمكنك أيضاً تصدير نسخة HTML مستقلة كخيار إضافي.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {/* Card 1: Download Offline PC Version */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#173f7b]">
                <Download className="w-3.5 h-3.5" />
                <span>الخطوة 1: تنزيل نسخة الكمبيوتر</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                ملف HTML واحد يعمل مباشرة على أي متصفح بالكمبيوتر بدون إنترنت، ومحمّل تلقائياً ببيانات{' '}
                <strong className="font-mono-num">{classes.length}</strong> صفوف الحالية وشعار المدرسة.
              </p>
              <ul className="text-[11px] text-slate-500 space-y-1 list-disc pr-4">
                <li>إضافة الطلاب وتعديل الأسماء وإدخال الدرجات والملاحظات.</li>
                <li>طباعة الشهادات وكشف الفصل من الكمبيوتر مباشرة.</li>
                <li>حفظ تلقائي مستمر داخل الكمبيوتر حتى عند إغلاق المتصفح.</li>
              </ul>
              {downloadError && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs text-red-700 leading-relaxed">
                  {downloadError}
                </div>
              )}

              {readyDownload && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-900 space-y-1.5">
                  <div>إذا لم يبدأ التنزيل تلقائياً، اضغط الرابط التالي لحفظ الملف:</div>
                  <a
                    href={readyDownload.url}
                    download={readyDownload.filename}
                    rel="noopener"
                    className="inline-flex items-center gap-1.5 font-bold text-[#173f7b] underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="font-mono-num" dir="ltr">
                      {readyDownload.filename}
                    </span>
                  </a>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={downloadingPc}
              onClick={() => void handleDownloadOfflinePc()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#173f7b] text-white text-xs font-semibold hover:bg-[#133364] transition-colors cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>
                {downloadingPc ? 'جاري تجهيز الملف...' : 'تنزيل نسخة الكمبيوتر (.html)'}
              </span>
            </button>
          </div>

          {/* Card 2: Sync JSON from PC to Phone / Cloud */}
          <div className="border border-slate-200 rounded-xl p-4 bg-white flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8a6816]">
                <Upload className="w-3.5 h-3.5" />
                <span>الخطوة 2: مزامنة ملف الكمبيوتر للهاتف</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                بعد إدخال البيانات على الكمبيوتر، صدّر ملف{' '}
                <span className="font-mono-num font-semibold">.json</span> وانقله للهاتف ثم اختره هنا لدمجه بأمان.
              </p>

              <label className="block">
                <span className="sr-only">اختيار ملف المزامنة</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleSelectSyncFile}
                  className="block w-full text-xs text-slate-600 file:ml-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-slate-200 file:text-xs file:font-semibold file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100 cursor-pointer"
                />
              </label>

              {selectedFileName && parsedPayload && (
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-xs text-slate-700 space-y-1">
                  <div className="font-semibold text-slate-900 truncate">{selectedFileName}</div>
                  <div className="font-mono-num">
                    الصفوف: {parsedPayload.classes.length} · الطلاب: {totalStudentsInFile} · سجلات الدرجات:{' '}
                    {totalScoresInFile}
                  </div>
                  {guideSkippedEstimate > 0 && (
                    <div className="text-amber-700">
                      ملاحظة: سيتم تجاهل {guideSkippedEstimate} صف غير مسند إلى حسابك كمرشد.
                    </div>
                  )}
                </div>
              )}

              {fileError && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs text-red-700 leading-relaxed">
                  {fileError}
                </div>
              )}

              {syncResult && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-900 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>اكتملت المزامنة بنجاح</span>
                  </div>
                  <div className="font-mono-num">
                    صفوف متزامنة: {syncResult.syncedClasses} · طلاب جدد: {syncResult.addedStudents} · تعديل أسماء:{' '}
                    {syncResult.renamedStudents} · درجات محدثة: {syncResult.savedScores}
                  </div>
                  {(syncResult.skippedClasses > 0 || syncResult.skippedLockedTerms > 0) && (
                    <div className="text-amber-800">
                      تم تخطي {syncResult.skippedClasses} صف غير مصرح و{syncResult.skippedLockedTerms} سجل في فترة مقفولة.
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!parsedPayload || syncing}
              onClick={() => void handleRunSync()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#b38b24] text-white text-xs font-semibold hover:brightness-95 transition-all cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'جاري الدمج والمزامنة...' : 'بدء المزامنة إلى السحابة الآن'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
