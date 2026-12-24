import { useMemo, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Printer,
  Search,
  Unlock,
} from 'lucide-react';
import { exportClassResultsToCsv, exportClassResultsToExcel } from '../lib/exporters';
import {
  normalizeArabicText,
  stageDisplayName,
  subjectMaxForTerm,
  subjectPassMark,
  termDisplayName,
} from '../lib/grading';
import {
  exportAllCertificatesPdf,
  exportClassSheetPdf,
  exportStudentCertificatePdf,
} from '../lib/pdfExporter';
import type {
  ClassTermSummary,
  SchoolClass,
  SchoolSettings,
  StaffMember,
  Subject,
  TermKey,
  TermLock,
} from '../types/school';
import type { PrintTarget } from './PrintViews';
import { ResultsAnalyticsSection } from './ResultsAnalyticsSection';

type StatusFilter = 'all' | 'pass' | 'fail' | 'incomplete';
type SortMode = 'rank' | 'order' | 'name';

export function ResultsView({
  schoolClass,
  subjects,
  summary,
  term,
  termLock,
  isTermLocked,
  settings,
  staff,
  guideName,
  onToggleLock,
  onPrintStudent,
  onPrintAll,
  onPrintClass,
  onPrintTarget,
  onToast,
}: {
  schoolClass: SchoolClass | null;
  subjects: Subject[];
  summary: ClassTermSummary;
  term: TermKey;
  termLock?: TermLock | null;
  isTermLocked: boolean;
  settings: SchoolSettings;
  staff: StaffMember;
  guideName?: string;
  onToggleLock: () => Promise<void>;
  onPrintStudent: (studentId: string) => void;
  onPrintAll: () => void;
  onPrintClass: () => void;
  onPrintTarget?: (target: Exclude<PrintTarget, null>) => void;
  onToast: (kind: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('rank');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [lockBusy, setLockBusy] = useState(false);

  const isAdmin = staff.role === 'admin' || staff.role === 'deputy';
  const canPrintAndExport = staff.role === 'admin' || staff.role === 'deputy';

  const visibleResults = useMemo(() => {
    const q = normalizeArabicText(query);
    const filtered = summary.results.filter((item) => {
      if (q && !normalizeArabicText(item.student.name).includes(q)) return false;
      if (statusFilter === 'pass') return item.statusKind === 'pass';
      if (statusFilter === 'fail') return item.statusKind === 'fail';
      if (statusFilter === 'incomplete') {
        return item.statusKind === 'incomplete' || item.statusKind === 'empty';
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortMode === 'rank') {
        if (a.rank !== null && b.rank !== null) return a.rank - b.rank;
        if (a.rank !== null) return -1;
        if (b.rank !== null) return 1;
        return a.listIndex - b.listIndex;
      }
      if (sortMode === 'name') {
        return a.student.name.localeCompare(b.student.name, 'ar');
      }
      return a.listIndex - b.listIndex;
    });
  }, [summary.results, query, statusFilter, sortMode]);

  const gradedResults = useMemo(() => {
    const sortedByRank = [...summary.results].sort((a, b) => {
      if (a.rank !== null && b.rank !== null) return a.rank - b.rank;
      if (a.rank !== null) return -1;
      if (b.rank !== null) return 1;
      return a.listIndex - b.listIndex;
    });
    return sortedByRank.filter((item) => item.rows.some((r) => r.score !== null));
  }, [summary.results]);

  if (!schoolClass) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
        لا توجد صفوف مختارة لعرض النتائج.
      </div>
    );
  }

  async function handleToggleLockClick() {
    setLockBusy(true);
    try {
      await onToggleLock();
    } finally {
      setLockBusy(false);
    }
  }

  function handlePrintAllClick() {
    if (gradedResults.length === 0) {
      onToast('info', 'لا توجد درجات مرصودة لطباعة الشهادات.');
      return;
    }
    onPrintAll();
  }

  async function handlePdfAllClick() {
    if (!schoolClass) return;
    if (gradedResults.length === 0) {
      onToast('info', 'لا توجد درجات مرصودة لتصدير الشهادات.');
      return;
    }
    setPdfBusy(true);
    onToast('info', 'جاري تجهيز ملف PDF لجميع الشهادات...');
    try {
      await exportAllCertificatesPdf(
        gradedResults,
        schoolClass,
        term,
        settings,
        guideName,
        termLock,
      );
      onToast('success', 'تم تنزيل ملف PDF لجميع الشهادات بنجاح.');
    } catch {
      onToast('error', 'تعذر إنشاء ملف PDF؛ يمكنك استخدام خيار الطباعة.');
    } finally {
      setPdfBusy(false);
    }
  }

  async function handlePdfClassClick() {
    if (!schoolClass) return;
    setPdfBusy(true);
    onToast('info', 'جاري تجهيز ملف PDF لكشف الصف...');
    try {
      await exportClassSheetPdf(schoolClass, subjects, summary, term, settings, guideName);
      onToast('success', 'تم تنزيل كشف الصف بصيغة PDF بنجاح.');
    } catch {
      onToast('error', 'تعذر إنشاء ملف PDF؛ يمكنك استخدام خيار الطباعة.');
    } finally {
      setPdfBusy(false);
    }
  }

  async function handlePdfStudentClick(studentId: string) {
    if (!schoolClass) return;
    const item = summary.results.find((r) => r.student.id === studentId);
    if (!item) return;
    setPdfBusy(true);
    try {
      await exportStudentCertificatePdf(item, schoolClass, term, settings, guideName, termLock);
      onToast('success', `تم تنزيل نتيجة "${item.student.name}" بصيغة PDF.`);
    } catch {
      onToast('error', 'تعذر إنشاء ملف PDF.');
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* 4-column single-container summary strip */}
      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">إجمالي طلاب الصف</div>
          <div className="text-2xl font-bold text-slate-900 font-mono-num mt-1">
            {summary.totalStudents}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">مكتمل رصد الدرجات</div>
          <div className="text-2xl font-bold text-slate-900 font-mono-num mt-1">
            {summary.completeCount}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">الطلاب الناجحون</div>
          <div className="text-2xl font-bold text-emerald-700 font-mono-num mt-1">
            {summary.passedCount}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">راسب في مادة فأكثر</div>
          <div className="text-2xl font-bold text-red-700 font-mono-num mt-1">
            {summary.failedCount}
          </div>
        </div>
      </div>

      {/* Statistics, Charts & Top Students Ranking */}
      <ResultsAnalyticsSection
        schoolClass={schoolClass}
        subjects={subjects}
        summary={summary}
        term={term}
        canPrintAndExport={canPrintAndExport}
        pdfBusy={pdfBusy}
        onPrintStudent={onPrintStudent}
        onPdfStudent={handlePdfStudentClick}
        onPrintTarget={onPrintTarget}
      />

      {/* Main Results Table Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 min-w-0 max-w-full">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                نتائج {schoolClass.name} — {termDisplayName(term)}
              </h2>
              {isTermLocked && (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                  <Lock className="w-3 h-3" />
                  <span>الفترة معتمدة</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {stageDisplayName(schoolClass.stage)} · العام الدراسي {settings.academicYear} ·{' '}
              {subjects.length} مواد دراسية
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                disabled={lockBusy}
                onClick={handleToggleLockClick}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                  isTermLocked
                    ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                    : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                {isTermLocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                <span>{isTermLocked ? 'فتح الفترة للتعديل' : 'اعتماد وقفل الفترة'}</span>
              </button>
            )}

            {canPrintAndExport ? (
              <>
                <button
                  type="button"
                  disabled={summary.totalStudents === 0}
                  onClick={onPrintClass}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#173f7b] text-white text-xs font-semibold hover:bg-[#133364] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة كشف الصف</span>
                </button>
                <button
                  type="button"
                  disabled={summary.totalStudents === 0}
                  onClick={handlePrintAllClick}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  <Printer className="w-4 h-4 text-[#173f7b]" />
                  <span>كل الشهادات</span>
                </button>
                {onPrintTarget && (
                  <button
                    type="button"
                    disabled={summary.totalStudents === 0}
                    onClick={() => onPrintTarget({ type: 'analytics-full' })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                  >
                    <Printer className="w-4 h-4 text-[#173f7b]" />
                    <span>طباعة الإحصائيات</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={summary.totalStudents === 0 || pdfBusy}
                  onClick={handlePdfAllClick}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-950 text-xs font-semibold hover:bg-amber-100 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  <FileText className="w-4 h-4 text-amber-700" />
                  <span>PDF كل الشهادات</span>
                </button>
                <button
                  type="button"
                  disabled={summary.totalStudents === 0 || pdfBusy}
                  onClick={handlePdfClassClick}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  <FileText className="w-4 h-4 text-slate-600" />
                  <span>PDF الكشف</span>
                </button>
                <button
                  type="button"
                  disabled={summary.totalStudents === 0}
                  onClick={() =>
                    exportClassResultsToExcel(schoolClass, subjects, summary, term, settings)
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  disabled={summary.totalStudents === 0}
                  onClick={() => exportClassResultsToCsv(schoolClass, subjects, summary, term)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  <Download className="w-4 h-4 text-slate-600" />
                  <span>CSV</span>
                </button>
              </>
            ) : (
              <div className="text-xs text-slate-500">الطباعة والتصدير متاحان للمدير والوكيل فقط</div>
            )}
          </div>
        </div>

        {/* Search, Filter & Sort Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="بحث في النتائج..."
              className="w-full pr-9 pl-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  ['all', 'الكل'],
                  ['pass', 'ناجح'],
                  ['fail', 'راسب'],
                  ['incomplete', 'غير مكتمل'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    statusFilter === key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label="ترتيب الجدول"
              className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25"
            >
              <option value="rank">فرز: الترتيب الأكاديمي</option>
              <option value="order">فرز: ترتيب القيد</option>
              <option value="name">فرز: الأبجدي</option>
            </select>
          </div>
        </div>

        {/* High-density Results Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full border-collapse text-center text-sm min-w-[680px]">
            <thead>
              <tr className="bg-slate-50 text-[#173f7b] border-b border-slate-200 text-xs">
                <th className="py-2.5 px-3 font-semibold">الترتيب</th>
                <th className="py-2.5 px-3 text-right font-semibold">اسم الطالب</th>
                {subjects.map((s) => (
                  <th key={s.id} className="py-2.5 px-3 font-semibold">
                    {s.name}
                  </th>
                ))}
                <th className="py-2.5 px-3 font-semibold">المجموع</th>
                <th className="py-2.5 px-3 font-semibold">النسبة</th>
                <th className="py-2.5 px-3 font-semibold">التقدير</th>
                <th className="py-2.5 px-3 font-semibold">النتيجة</th>
                {canPrintAndExport && <th className="py-2.5 px-3 font-semibold">الشهادة</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleResults.length === 0 ? (
                <tr>
                  <td
                    colSpan={subjects.length + (canPrintAndExport ? 7 : 6)}
                    className="py-10 text-sm text-slate-500"
                  >
                    لا توجد نتائج مطابقة للعرض.
                  </td>
                </tr>
              ) : (
                visibleResults.map((item) => {
                  const statusTone =
                    item.statusKind === 'pass'
                      ? 'text-emerald-700 font-semibold'
                      : item.statusKind === 'fail'
                        ? 'text-red-700 font-semibold'
                        : 'text-amber-700 font-medium';

                  return (
                    <tr key={item.student.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-3 font-mono-num font-bold text-slate-800">
                        {item.rank !== null ? item.rank : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium text-slate-900">
                        {item.student.name}
                      </td>
                      {item.rows.map((r) => (
                        <td
                          key={r.subjectId}
                          className={`py-2.5 px-3 font-mono-num ${
                            r.score !== null && !r.passedSubject
                              ? 'text-red-700 font-semibold'
                              : 'text-slate-700'
                          }`}
                        >
                          {r.score !== null ? r.score : '—'}
                        </td>
                      ))}
                      <td className="py-2.5 px-3 font-mono-num text-slate-800">
                        {item.hasSubjects ? `${item.sum} / ${item.max}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-slate-800">
                        {item.complete ? `${item.ratio.toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{item.gradeLabel}</td>
                      <td className={`py-2.5 px-3 ${statusTone}`}>{item.statusLabel}</td>
                      {canPrintAndExport && (
                        <td className="py-2.5 px-3">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={!item.hasSubjects}
                              onClick={() => onPrintStudent(item.student.id)}
                              className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-[#173f7b] hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                            >
                              طباعة
                            </button>
                            <button
                              type="button"
                              disabled={!item.hasSubjects || pdfBusy}
                              onClick={() => handlePdfStudentClick(item.student.id)}
                              className="px-2.5 py-1.5 rounded-md border border-amber-200 bg-amber-50 text-xs font-medium text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                            >
                              PDF
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Separate Subject Score Sheets (طباعة درجات كل مادة منفصلة) */}
      {canPrintAndExport && onPrintTarget && subjects.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                طباعة درجات كل مادة منفصلة
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                اختر أي مادة لطباعة كشف درجاتها مستقلّاً مع المتوسط ونسبة النجاح وخانة التوقيع، أو اطبع جميع المواد (كل مادة في صفحة مستقلة).
              </p>
            </div>
            <button
              type="button"
              disabled={summary.totalStudents === 0}
              onClick={() => onPrintTarget({ type: 'all-subjects' })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#173f7b] text-white text-xs font-semibold hover:bg-[#133364] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة كل المواد منفصلة</span>
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {subjects.map((subj) => {
              const avg = summary.subjectAverages.find((a) => a.subjectId === subj.id);
              const maxScore = subjectMaxForTerm(subj, term);
              const passMark = subjectPassMark(maxScore);
              return (
                <div
                  key={subj.id}
                  className="border border-slate-200 rounded-lg p-3.5 flex items-center justify-between gap-3 hover:border-slate-300 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">{subj.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
                      القصوى {maxScore} · النجاح {passMark} · المرصودون {avg?.gradedCount ?? 0}/
                      {summary.totalStudents}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={summary.totalStudents === 0}
                    onClick={() => onPrintTarget({ type: 'subject', subjectId: subj.id })}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#173f7b] hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-40 shrink-0 whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>طباعة</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Subject Achievement Return (عائد التحصيل لكل مادة) */}
      {subjects.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">عائد التحصيل لكل مادة</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                يُحسب المتوسط الفعلي بقسمة مجموع الدرجات على عدد الطلاب المرصودة درجاتهم فقط دون احتساب الدرجات الفارغة كأصفار.
              </p>
            </div>
            {canPrintAndExport && onPrintTarget && (
              <button
                type="button"
                onClick={() => onPrintTarget({ type: 'subject-averages' })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#173f7b] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>طباعة التقرير</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full border-collapse text-center text-sm">
              <thead>
                <tr className="bg-slate-50 text-[#173f7b] border-b border-slate-200 text-xs">
                  <th className="py-2.5 px-3 text-right font-semibold">المادة</th>
                  <th className="py-2.5 px-3 font-semibold">المتوسط الفعلي</th>
                  <th className="py-2.5 px-3 font-semibold">الدرجة الكاملة</th>
                  <th className="py-2.5 px-3 font-semibold">نسبة التحصيل</th>
                  <th className="py-2.5 px-3 font-semibold">الطلاب المرصودون</th>
                  {canPrintAndExport && onPrintTarget && (
                    <th className="py-2.5 px-3 font-semibold">كشف المادة</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.subjectAverages.map((avg) => (
                  <tr key={avg.subjectId}>
                    <td className="py-2.5 px-3 text-right font-medium text-slate-900">
                      {avg.subjectName}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num font-semibold text-slate-900">
                      {avg.average !== null ? avg.average.toFixed(2) : '—'}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-slate-600">{avg.max}</td>
                    <td className="py-2.5 px-3 font-mono-num text-slate-800">
                      {avg.averageRatio !== null ? `${avg.averageRatio.toFixed(1)}%` : '—'}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-slate-600">
                      {avg.gradedCount} من {avg.totalStudents}
                    </td>
                    {canPrintAndExport && onPrintTarget && (
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() =>
                            onPrintTarget({ type: 'subject', subjectId: avg.subjectId })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-[#173f7b] hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Printer className="w-3 h-3" />
                          <span>طباعة</span>
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
