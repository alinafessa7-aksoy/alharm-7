import { useMemo, useState } from 'react';
import { Award, BarChart3, PieChart, Printer } from 'lucide-react';
import { termDisplayName } from '../lib/grading';
import type {
  ClassTermSummary,
  ComputedStudentResult,
  SchoolClass,
  Subject,
  TermKey,
} from '../types/school';
import type { PrintTarget } from './PrintViews';

type ChartTab = 'grades' | 'subjects';
type TopLimit = 3 | 5 | 10;

interface DonutSegment {
  key: string;
  label: string;
  count: number;
  pct: number;
  color: string;
  textClass: string;
}

const GRADE_BUCKETS = [
  { key: 'ممتاز', label: 'ممتاز (90% فأعلى)', color: '#15803d' },
  { key: 'جيد جداً', label: 'جيد جداً (80% – 89%)', color: '#173f7b' },
  { key: 'جيد', label: 'جيد (70% – 79%)', color: '#0284c7' },
  { key: 'مقبول', label: 'مقبول (50% – 69%)', color: '#d97706' },
  { key: 'ضعيف', label: 'ضعيف (أقل من 50%)', color: '#dc2626' },
] as const;

export function ResultsAnalyticsSection({
  schoolClass,
  subjects,
  summary,
  term,
  canPrintAndExport,
  pdfBusy,
  onPrintStudent,
  onPdfStudent,
  onPrintTarget,
}: {
  schoolClass: SchoolClass;
  subjects: Subject[];
  summary: ClassTermSummary;
  term: TermKey;
  canPrintAndExport: boolean;
  pdfBusy: boolean;
  onPrintStudent: (studentId: string) => void;
  onPdfStudent: (studentId: string) => void;
  onPrintTarget?: (target: Exclude<PrintTarget, null>) => void;
}) {
  const [chartTab, setChartTab] = useState<ChartTab>('grades');
  const [topLimit, setTopLimit] = useState<TopLimit>(5);

  const analytics = useMemo(() => {
    const completeResults = summary.results.filter((r) => r.complete && r.max > 0);
    const total = summary.totalStudents;
    const complete = summary.completeCount;
    const passed = summary.passedCount;
    const failed = summary.failedCount;
    const incomplete = summary.incompleteCount;

    const passRateOfComplete = complete > 0 ? (passed / complete) * 100 : 0;
    const passRateOfTotal = total > 0 ? (passed / total) * 100 : 0;
    const failRateOfComplete = complete > 0 ? (failed / complete) * 100 : 0;

    let classAvgRatio: number | null = null;
    let highestRatio: number | null = null;
    let lowestRatio: number | null = null;

    if (completeResults.length > 0) {
      let sumRatios = 0;
      let maxR = -Infinity;
      let minR = Infinity;
      for (const r of completeResults) {
        sumRatios += r.ratio;
        if (r.ratio > maxR) maxR = r.ratio;
        if (r.ratio < minR) minR = r.ratio;
      }
      classAvgRatio = sumRatios / completeResults.length;
      highestRatio = maxR;
      lowestRatio = minR;
    }

    const segments: DonutSegment[] = [
      {
        key: 'pass',
        label: 'ناجح',
        count: passed,
        pct: total > 0 ? (passed / total) * 100 : 0,
        color: '#16a34a',
        textClass: 'text-emerald-700',
      },
      {
        key: 'fail',
        label: 'راسب في مادة فأكثر',
        count: failed,
        pct: total > 0 ? (failed / total) * 100 : 0,
        color: '#dc2626',
        textClass: 'text-red-700',
      },
      {
        key: 'incomplete',
        label: 'غير مكتمل الرصد',
        count: incomplete,
        pct: total > 0 ? (incomplete / total) * 100 : 0,
        color: '#d97706',
        textClass: 'text-amber-700',
      },
    ];

    const gradeCounts = new Map<string, number>();
    for (const bucket of GRADE_BUCKETS) {
      gradeCounts.set(bucket.key, 0);
    }
    for (const r of completeResults) {
      gradeCounts.set(r.gradeLabel, (gradeCounts.get(r.gradeLabel) ?? 0) + 1);
    }

    const gradeDistribution = GRADE_BUCKETS.map((b) => {
      const count = gradeCounts.get(b.key) ?? 0;
      return {
        ...b,
        count,
        pct: completeResults.length > 0 ? (count / completeResults.length) * 100 : 0,
      };
    });

    const subjectBars = summary.subjectAverages.map((avg) => {
      let passedSubjCount = 0;
      for (const res of summary.results) {
        const row = res.rows.find((rw) => rw.subjectId === avg.subjectId);
        if (row && row.score !== null && row.passedSubject) {
          passedSubjCount += 1;
        }
      }
      const passRate = avg.gradedCount > 0 ? (passedSubjCount / avg.gradedCount) * 100 : null;
      return {
        ...avg,
        passedSubjCount,
        passRate,
      };
    });

    const rankedComplete: ComputedStudentResult[] = [...completeResults].sort((a, b) => {
      if (a.rank !== null && b.rank !== null && a.rank !== b.rank) return a.rank - b.rank;
      if (b.ratio !== a.ratio) return b.ratio - a.ratio;
      return a.listIndex - b.listIndex;
    });

    const passedRanked = rankedComplete.filter((r) => r.passedAll);
    const topStudentsSource = passedRanked.length > 0 ? passedRanked : rankedComplete;

    return {
      total,
      complete,
      passed,
      failed,
      incomplete,
      passRateOfComplete,
      passRateOfTotal,
      failRateOfComplete,
      classAvgRatio,
      highestRatio,
      lowestRatio,
      segments,
      gradeDistribution,
      subjectBars,
      rankedCompleteCount: topStudentsSource.length,
      topStudents: topStudentsSource.slice(0, topLimit),
      showingOnlyPassed: passedRanked.length > 0,
    };
  }, [summary, topLimit]);

  const radius = 58;
  const circumference = 2 * Math.PI * radius;

  const donutArcs = useMemo(() => {
    if (analytics.total === 0) return [];
    let accumulatedLength = 0;
    return analytics.segments
      .filter((s) => s.count > 0)
      .map((seg) => {
        const length = (seg.count / analytics.total) * circumference;
        const offset = -accumulatedLength;
        accumulatedLength += length;
        return {
          ...seg,
          dashArray: `${length} ${circumference}`,
          dashOffset: offset,
        };
      });
  }, [analytics.segments, analytics.total, circumference]);

  if (summary.totalStudents === 0) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-500">
        أضف طلاباً ومواداً ورصد الدرجات لعرض الإحصائيات والرسوم البيانية وترتيب الأوائل.
      </section>
    );
  }

  return (
    <section aria-label="الإحصائيات والرسوم البيانية وترتيب الأوائل" className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">مؤشرات النجاح والرسوب</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {schoolClass.name} · {termDisplayName(term)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {canPrintAndExport && onPrintTarget && (
                  <button
                    type="button"
                    onClick={() => onPrintTarget({ type: 'stats' })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-[#173f7b] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>طباعة</span>
                  </button>
                )}
                <PieChart className="w-4 h-4 text-[#173f7b] shrink-0" />
              </div>
            </div>

            <div className="py-5 flex flex-col sm:flex-row items-center gap-6">
              <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
                <svg
                  viewBox="0 0 160 160"
                  className="w-40 h-40 -rotate-90"
                  role="img"
                  aria-label={`نسبة النجاح ${analytics.passRateOfComplete.toFixed(1)}%`}
                >
                  <circle
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth="18"
                  />
                  {donutArcs.map((arc) => (
                    <circle
                      key={arc.key}
                      cx="80"
                      cy="80"
                      r={radius}
                      fill="none"
                      stroke={arc.color}
                      strokeWidth="18"
                      strokeDasharray={arc.dashArray}
                      strokeDashoffset={arc.dashOffset}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-2xl font-bold text-slate-900 font-mono-num tabular-nums">
                    {analytics.complete > 0 ? `${analytics.passRateOfComplete.toFixed(1)}%` : '—'}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 mt-0.5">
                    نسبة النجاح
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full divide-y divide-slate-100 text-xs">
                {analytics.segments.map((seg) => (
                  <div key={seg.key} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: seg.color }}
                        aria-hidden="true"
                      />
                      <span className="font-semibold text-slate-800 truncate">{seg.label}</span>
                    </div>
                    <div className="flex items-center gap-2 font-mono-num tabular-nums shrink-0">
                      <span className={`font-bold ${seg.textClass}`}>{seg.count}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600 w-12 text-left">{seg.pct.toFixed(1)}%</span>
                    </div>
                  </div>
                ))}
                <div className="pt-2.5 flex items-center justify-between gap-3 text-slate-500">
                  <span>نسبة الرسوب (من المكتمل)</span>
                  <span className="font-mono-num tabular-nums font-semibold text-red-700">
                    {analytics.complete > 0 ? `${analytics.failRateOfComplete.toFixed(1)}%` : '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-center">
            <div>
              <div className="text-[11px] text-slate-500">المتوسط العام</div>
              <div className="text-sm font-bold text-[#173f7b] font-mono-num tabular-nums mt-0.5">
                {analytics.classAvgRatio !== null ? `${analytics.classAvgRatio.toFixed(1)}%` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">أعلى نسبة</div>
              <div className="text-sm font-bold text-emerald-700 font-mono-num tabular-nums mt-0.5">
                {analytics.highestRatio !== null ? `${analytics.highestRatio.toFixed(1)}%` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">أدنى نسبة</div>
              <div className="text-sm font-bold text-slate-700 font-mono-num tabular-nums mt-0.5">
                {analytics.lowestRatio !== null ? `${analytics.lowestRatio.toFixed(1)}%` : '—'}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#173f7b] shrink-0" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {chartTab === 'grades' ? 'توزيع التقديرات' : 'الرسوم البيانية لتحصيل المواد'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {chartTab === 'grades'
                      ? `توزيع الطلاب مكتملي الرصد (${analytics.complete} من ${analytics.total})`
                      : `مقارنة متوسط التحصيل ونسبة النجاح في ${subjects.length} مواد`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setChartTab('grades')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      chartTab === 'grades'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    توزيع التقديرات
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartTab('subjects')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      chartTab === 'subjects'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    تحصيل المواد
                  </button>
                </div>
                {canPrintAndExport && onPrintTarget && (
                  <button
                    type="button"
                    onClick={() =>
                      onPrintTarget(
                        chartTab === 'grades' ? { type: 'stats' } : { type: 'subject-averages' },
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-[#173f7b] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>طباعة</span>
                  </button>
                )}
              </div>
            </div>

            {chartTab === 'grades' ? (
              analytics.complete === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  لا توجد نتائج مكتملة لعرض توزيع التقديرات بعد.
                </div>
              ) : (
                <div className="pt-4 space-y-3.5">
                  {analytics.gradeDistribution.map((bucket) => (
                    <div key={bucket.key} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="font-semibold text-slate-800">{bucket.label}</span>
                        <span className="font-mono-num tabular-nums text-slate-700">
                          <strong className="text-slate-900">{bucket.count}</strong> طالب (
                          {bucket.pct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full bg-slate-100 rounded-sm overflow-hidden">
                        <div
                          className="h-full rounded-sm transition-all duration-200"
                          style={{
                            width: `${Math.max(bucket.count > 0 ? 3 : 0, Math.min(100, bucket.pct))}%`,
                            backgroundColor: bucket.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : subjects.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                لا توجد مواد مضافة لهذا الصف بعد.
              </div>
            ) : (
              <div className="pt-4 space-y-3.5 max-h-[300px] overflow-y-auto pl-1">
                {analytics.subjectBars.map((subj) => {
                  const pct = subj.averageRatio ?? 0;
                  const barColor =
                    subj.averageRatio === null
                      ? '#94a3b8'
                      : pct >= 70
                        ? '#173f7b'
                        : pct >= 50
                          ? '#0284c7'
                          : '#dc2626';
                  return (
                    <div key={subj.subjectId} className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800">{subj.subjectName}</span>
                        <div className="flex items-center gap-2 font-mono-num tabular-nums text-slate-600">
                          <span>
                            المتوسط:{' '}
                            <strong className="text-slate-900">
                              {subj.average !== null ? subj.average.toFixed(1) : '—'}
                            </strong>
                            /{subj.max}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-700 font-semibold">
                            {subj.averageRatio !== null ? `${subj.averageRatio.toFixed(1)}%` : '—'}
                          </span>
                          {subj.passRate !== null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-700">
                                نجاح {subj.passRate.toFixed(0)}%
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="h-2.5 w-full bg-slate-100 rounded-sm overflow-hidden">
                        <div
                          className="h-full rounded-sm transition-all duration-200"
                          style={{
                            width: `${subj.averageRatio !== null ? Math.max(subj.averageRatio > 0 ? 3 : 0, Math.min(100, pct)) : 0}%`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-3 mt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              إجمالي نسبة النجاح من كل الطلاب:{' '}
              <strong className="font-mono-num tabular-nums text-slate-800">
                {analytics.passRateOfTotal.toFixed(1)}%
              </strong>
            </span>
            <span>
              نسبة إكمال الرصد:{' '}
              <strong className="font-mono-num tabular-nums text-slate-800">
                {analytics.total > 0
                  ? `${((analytics.complete / analytics.total) * 100).toFixed(1)}%`
                  : '0.0%'}
              </strong>
            </span>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <Award className="w-5 h-5 text-[#b38b24] shrink-0" />
            <div>
              <h3 className="text-base font-bold text-slate-900">ترتيب الأوائل في الصف</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {analytics.showingOnlyPassed
                  ? `عرض المتفوقين من الطلاب الناجحين مكتملي الرصد (${analytics.rankedCompleteCount} طالب)`
                  : 'مرتبون حسب النسبة المئوية للطلاب مكتملي الرصد'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {([3, 5, 10] as const).map((limitVal) => (
                <button
                  key={limitVal}
                  type="button"
                  onClick={() => setTopLimit(limitVal)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    topLimit === limitVal
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  أول {limitVal}
                </button>
              ))}
            </div>
            {canPrintAndExport && onPrintTarget && analytics.topStudents.length > 0 && (
              <button
                type="button"
                onClick={() => onPrintTarget({ type: 'top-students', limit: topLimit })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#173f7b] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>طباعة الأوائل</span>
              </button>
            )}
          </div>
        </div>

        {analytics.topStudents.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            لا توجد نتائج مكتملة لعرض ترتيب الأوائل بعد؛ سيتحدث الترتيب تلقائياً فور اكتمال رصد درجات المواد.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full border-collapse text-center text-sm min-w-[620px]">
              <thead>
                <tr className="bg-slate-50 text-[#173f7b] border-b border-slate-200 text-xs">
                  <th className="py-2.5 px-3 font-semibold w-20">المركز</th>
                  <th className="py-2.5 px-3 text-right font-semibold">اسم الطالب</th>
                  <th className="py-2.5 px-3 font-semibold">المجموع</th>
                  <th className="py-2.5 px-3 font-semibold w-48">النسبة المئوية</th>
                  <th className="py-2.5 px-3 font-semibold">التقدير</th>
                  <th className="py-2.5 px-3 font-semibold">النتيجة</th>
                  {canPrintAndExport && <th className="py-2.5 px-3 font-semibold">الشهادة</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.topStudents.map((item) => {
                  const rankNum = item.rank ?? 0;
                  const rankAccent =
                    rankNum === 1
                      ? 'text-[#b38b24]'
                      : rankNum === 2
                        ? 'text-slate-700'
                        : rankNum === 3
                          ? 'text-amber-800'
                          : 'text-slate-600';

                  return (
                    <tr key={item.student.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className={`py-2.5 px-3 font-mono-num tabular-nums font-bold ${rankAccent}`}>
                        {rankNum === 1
                          ? 'الأول (1)'
                          : rankNum === 2
                            ? 'الثاني (2)'
                            : rankNum === 3
                              ? 'الثالث (3)'
                              : item.rank}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-slate-900">
                        {item.student.name}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num tabular-nums text-slate-800">
                        {item.sum} / {item.max}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex-1 h-2 bg-slate-100 rounded-sm overflow-hidden">
                            <div
                              className="h-full rounded-sm bg-[#173f7b]"
                              style={{ width: `${Math.min(100, Math.max(0, item.ratio))}%` }}
                            />
                          </div>
                          <span className="font-mono-num tabular-nums font-bold text-[#173f7b] w-14 text-left">
                            {item.ratio.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-800 font-medium">{item.gradeLabel}</td>
                      <td
                        className={`py-2.5 px-3 font-semibold ${
                          item.statusKind === 'pass' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {item.statusLabel}
                      </td>
                      {canPrintAndExport && (
                        <td className="py-2.5 px-3">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onPrintStudent(item.student.id)}
                              className="px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-[#173f7b] hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              طباعة
                            </button>
                            <button
                              type="button"
                              disabled={pdfBusy}
                              onClick={() => onPdfStudent(item.student.id)}
                              className="px-2.5 py-1 rounded-md border border-amber-200 bg-amber-50 text-xs font-medium text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                            >
                              PDF
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
