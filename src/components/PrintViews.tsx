import { resolveHeaderForClass, termDisplayName } from '../lib/grading';
import type {
  ClassTermSummary,
  ComputedStudentResult,
  SchoolClass,
  SchoolSettings,
  Subject,
  TermKey,
  TermLock,
} from '../types/school';

export type PrintTarget =
  | { type: 'student'; studentId: string }
  | { type: 'all-students' }
  | { type: 'class' }
  | null;

function formatApprovalDate(termLock?: TermLock | null): string {
  let dateObj: Date | null = null;
  if (termLock?.locked && termLock.updatedAt) {
    const raw = termLock.updatedAt as { toDate?: () => Date; seconds?: number };
    if (typeof raw.toDate === 'function') {
      dateObj = raw.toDate();
    } else if (typeof raw.seconds === 'number') {
      dateObj = new Date(raw.seconds * 1000);
    } else if (raw instanceof Date) {
      dateObj = raw;
    }
  }
  const d = dateObj && !Number.isNaN(dateObj.getTime()) ? dateObj : new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day} / ${month} / ${year}م`;
}

function StudentCertificatePage({
  item,
  schoolClass,
  termLabel,
  settings,
  guideName,
  approvalDateText,
}: {
  item: ComputedStudentResult;
  schoolClass: SchoolClass;
  termLabel: string;
  settings: SchoolSettings;
  guideName?: string;
  approvalDateText: string;
}) {
  const header = resolveHeaderForClass(settings, schoolClass);
  const totalPass = item.rows.reduce((acc, r) => acc + r.passMark, 0);

  return (
    <>
      {/* Page 1: Official Student Result Certificate */}
      <div
        className="print-page max-w-[190mm] mx-auto text-[#111] flex flex-col justify-between"
        style={{
          border: '2.5px solid #1e293b',
          padding: '10px 14px',
          minHeight: '270mm',
          boxSizing: 'border-box',
          background: '#ffffff',
        }}
      >
        <div>
          {/* Top Header with Symmetrical Dual School Logos */}
          <div
            className="grid items-center gap-3 pb-2.5 mb-2"
            style={{
              direction: 'rtl',
              gridTemplateColumns: '94px 1fr 94px',
            }}
          >
            <div className="flex justify-center">
              <img src="/school-logo.png" alt="شعار المدرسة" className="w-[90px] h-[90px] object-contain" />
            </div>
            <div className="text-center font-bold leading-snug">
              <div className="text-[13px]">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>
              <div className="text-[12px] text-[#1e293b] mt-0.5">﴿ وقل رب زدني علماً ﴾</div>
              <div className="text-[11px] mt-0.5">{header.ministryLine}</div>
              <div className="text-[11px]">{header.localityLine}</div>
              <div className="text-[11px]">{header.officeLine}</div>
              <div className="text-[16px] text-[#0f172a] underline underline-offset-4 mt-1">
                {header.schoolName}
              </div>
              <div className="text-[13px] mt-1">
                نتيجة {termLabel} — العام الدراسي <span className="font-mono-num">{settings.academicYear}</span>
              </div>
            </div>
            <div className="flex justify-center">
              <img src="/school-logo.png" alt="شعار المدرسة" className="w-[90px] h-[90px] object-contain" />
            </div>
          </div>

          {/* Student Name & Class Row */}
          <div
            className="flex flex-wrap items-center justify-between gap-4 px-2 py-1.5 mb-3 text-[13px] font-bold border-y border-slate-300 bg-slate-50/70"
            style={{ direction: 'rtl' }}
          >
            <div>
              الاسم : <span className="text-[#173f7b] text-[14px] mr-1">{item.student.name}</span>
            </div>
            <div>
              الصف : <span className="text-[#173f7b] mr-1">{schoolClass.name}</span>
            </div>
          </div>

          {/* Main 2-Column Body: Grades Table (Right) + Summary & Notes Cards (Left) */}
          <div
            className="grid gap-3 items-stretch relative"
            style={{
              direction: 'rtl',
              gridTemplateColumns: '1fr 205px',
            }}
          >
            {/* Right Column: Grades Table + Detached Total Row */}
            <div className="relative flex flex-col justify-between">
              {/* Centered Faint School Watermark behind Table */}
              <div
                aria-hidden="true"
                className="pointer-events-none select-none absolute inset-0 flex items-center justify-center"
                style={{ zIndex: 0 }}
              >
                <img
                  src="/school-logo.png"
                  alt=""
                  className="w-[230px] h-[230px] object-contain opacity-[0.09]"
                />
              </div>

              <div className="relative" style={{ zIndex: 1 }}>
                <table
                  className="w-full border-collapse text-center text-[12px]"
                  style={{ border: '2px solid #0f172a' }}
                >
                  <thead>
                    <tr className="bg-slate-200/90 text-[#0f172a]">
                      <th className="border border-slate-800 py-1.5 px-2 font-bold">المادة</th>
                      <th className="border border-slate-800 py-1.5 px-2 font-bold">الدرجة القصوى</th>
                      <th className="border border-slate-800 py-1.5 px-2 font-bold">درجة النجاح</th>
                      <th className="border border-slate-800 py-1.5 px-2 font-bold">درجة الطالب</th>
                    </tr>
                  </thead>
                  <tbody>
                    {item.rows.map((r) => (
                      <tr key={r.subjectId}>
                        <td className="border border-slate-800 py-1.5 px-2 font-bold text-right">
                          {r.subjectName}
                        </td>
                        <td className="border border-slate-800 py-1.5 px-2 font-mono-num">
                          {r.max}
                        </td>
                        <td className="border border-slate-800 py-1.5 px-2 font-mono-num">
                          {r.passMark}
                        </td>
                        <td className="border border-slate-800 py-1.5 px-2 font-mono-num font-bold">
                          {r.score !== null ? r.score : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Detached Total Bar directly below Grades Table */}
                <table
                  className="w-full border-collapse text-center text-[12px] mt-2.5"
                  style={{ border: '2px solid #0f172a' }}
                >
                  <tbody>
                    <tr className="font-bold">
                      <th className="border border-slate-800 py-1.5 px-2 bg-slate-200/90 text-[#0f172a] w-[38%]">
                        المجموع
                      </th>
                      <td className="border border-slate-800 py-1.5 px-2 font-mono-num w-[20%]">
                        {item.max}
                      </td>
                      <td className="border border-slate-800 py-1.5 px-2 font-mono-num w-[20%]">
                        {totalPass}
                      </td>
                      <td className="border border-slate-800 py-1.5 px-2 font-mono-num w-[22%]">
                        {item.sum}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Left Column: Summary Metrics Box + Notes Box */}
            <div className="flex flex-col gap-3 relative" style={{ zIndex: 1 }}>
              {/* Summary Box */}
              <div className="bg-slate-100/90 border border-slate-300 rounded-xl p-2.5 space-y-2 text-[11px] font-bold">
                <div className="flex items-center justify-between gap-2 bg-slate-200/80 border border-slate-400 rounded-md px-2.5 py-1.5">
                  <span>الترتيب :</span>
                  <span className="font-mono-num text-[#173f7b]">
                    {item.rank !== null ? item.rank : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 bg-slate-200/80 border border-slate-400 rounded-md px-2.5 py-1.5">
                  <span>النسبة :</span>
                  <span className="font-mono-num text-[#173f7b]">
                    {item.complete ? `${item.ratio.toFixed(1)}%` : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 bg-slate-200/80 border border-slate-400 rounded-md px-2.5 py-1.5">
                  <span>التقدير :</span>
                  <span className="text-[#0f172a]">{item.gradeLabel}</span>
                </div>
                <div className="flex items-center justify-between gap-2 bg-slate-200/80 border border-slate-400 rounded-md px-2.5 py-1.5">
                  <span>النتيجة :</span>
                  <span className="text-[#0f172a]">{item.statusLabel}</span>
                </div>
              </div>

              {/* Notes Box */}
              <div className="flex-1 bg-slate-100/90 border border-slate-300 rounded-xl p-2.5 flex flex-col">
                <div className="text-center text-[12px] font-bold mb-2">الملاحظات</div>
                {item.notes ? (
                  <div className="text-[11px] leading-relaxed text-slate-900 whitespace-pre-wrap">
                    {item.notes}
                  </div>
                ) : (
                  <div className="space-y-4 mt-1 flex-1">
                    <div className="border-b border-dotted border-slate-500 h-3" />
                    <div className="border-b border-dotted border-slate-500 h-3" />
                    <div className="border-b border-dotted border-slate-500 h-3" />
                    <div className="border-b border-dotted border-slate-500 h-3" />
                    <div className="border-b border-dotted border-slate-500 h-3" />
                    <div className="border-b border-dotted border-slate-500 h-3" />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Signatures Row */}
        <div
          className="flex items-center justify-between gap-6 pt-4 mt-4 border-t border-slate-300 text-[12px] font-bold"
          style={{ direction: 'rtl' }}
        >
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#173f7b] text-white shrink-0"
              aria-hidden="true"
            >
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </span>
            <span>
              مرشد الصف : {guideName ? guideName : '........................'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#173f7b] text-white shrink-0"
              aria-hidden="true"
            >
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                <rect width="20" height="14" x="2" y="7" rx="2" />
                <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
              </svg>
            </span>
            <span>المدير : ........................</span>
          </div>
        </div>
      </div>

      {/* Page 2: General Guidelines (Messages to Parent & Student + School Logo + Approval Date) */}
      <div
        className="print-page max-w-[190mm] mx-auto text-[#111] flex flex-col justify-between relative"
        style={{
          border: '2.5px solid #1e293b',
          padding: '14px 18px',
          minHeight: '270mm',
          boxSizing: 'border-box',
          background: '#ffffff',
        }}
      >
        {/* Centered Faint School Watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 flex items-center justify-center"
          style={{ zIndex: 0 }}
        >
          <img
            src="/school-logo.png"
            alt=""
            className="w-[340px] h-[340px] object-contain opacity-[0.08]"
          />
        </div>

        {/* Top Official School Header */}
        <div className="relative text-center font-bold leading-relaxed" style={{ zIndex: 1, direction: 'rtl' }}>
          <div className="text-[13px]">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>
          <div className="text-[12px]">{header.ministryLine}</div>
          <div className="text-[12px]">{header.localityLine}</div>
          <div className="text-[12px]">{header.officeLine}</div>
          <div className="text-[17px] text-[#0f172a] underline underline-offset-4 mt-1">
            {header.schoolName}
          </div>
        </div>

        {/* Messages Body */}
        <div className="relative my-6 space-y-6 text-right" style={{ zIndex: 1, direction: 'rtl' }}>
          <h2 className="text-[18px] font-bold underline underline-offset-4 text-[#0f172a]">
            إرشادات عامة :-
          </h2>

          <div className="space-y-2.5 text-[14px] leading-loose">
            <div className="font-bold text-[15px] text-[#173f7b]">السيد ولي الأمر :</div>
            <ul className="space-y-1.5 pr-4 list-none">
              <li>* حضوركم للمدرسة يشرفنا وتعاونكم معنا زادنا لتحقيق خططنا وبرامجنا.</li>
              <li>* تربية وتعليم الأبناء مشروع استثماري مستقبلي.</li>
            </ul>
          </div>

          <div className="space-y-2.5 text-[14px] leading-loose pt-2">
            <div className="font-bold text-[15px] text-[#173f7b]">أيها التلميذ :</div>
            <ul className="space-y-2 pr-6 list-disc">
              <li>حافظ على أداء الصلوات في مواعيدها.</li>
              <li>احترم معلميك وتعاون معهم لمصلحتك ومصلحة أسرتك والمجتمع والوطن.</li>
              <li>اظهر بالمظهر المشرف وتحلى بالسلوك القويم داخل وخارج المدرسة.</li>
              <li>ساعد أسرتك في ما تطلبه من أعمال.</li>
              <li>اجتهد في استذكار دروسك اليومية لتحقيق النجاح والتفوق.</li>
            </ul>
          </div>
        </div>

        {/* Bottom Logo & Result Approval Date */}
        <div
          className="relative flex flex-col items-center justify-center text-center pt-4 pb-2"
          style={{ zIndex: 1, direction: 'rtl' }}
        >
          <img
            src="/school-logo.png"
            alt="شعار المدرسة"
            className="w-[100px] h-[100px] object-contain mb-2"
          />
          <div className="text-[13px] font-bold text-[#0f172a]">
            تاريخ اعتماد النتيجة : <span className="font-mono-num">{approvalDateText}</span>
          </div>
        </div>
      </div>
    </>
  );
}

export function PrintViews({
  target,
  schoolClass,
  subjects,
  summary,
  term,
  termLock,
  settings,
  guideName,
}: {
  target: PrintTarget;
  schoolClass: SchoolClass | null;
  subjects: Subject[];
  summary: ClassTermSummary;
  term: TermKey;
  termLock?: TermLock | null;
  settings: SchoolSettings;
  guideName?: string;
}) {
  if (!target || !schoolClass) return null;

  const termLabel = termDisplayName(term);
  const header = resolveHeaderForClass(settings, schoolClass);
  const approvalDateText = formatApprovalDate(termLock);

  if (target.type === 'student') {
    const item: ComputedStudentResult | undefined = summary.results.find(
      (r) => r.student.id === target.studentId,
    );
    if (!item) return null;

    return (
      <section className="hidden print-only">
        <StudentCertificatePage
          item={item}
          schoolClass={schoolClass}
          termLabel={termLabel}
          settings={settings}
          guideName={guideName}
          approvalDateText={approvalDateText}
        />
      </section>
    );
  }

  const rankedResults = [...summary.results].sort((a, b) => {
    if (a.rank !== null && b.rank !== null) return a.rank - b.rank;
    if (a.rank !== null) return -1;
    if (b.rank !== null) return 1;
    return a.listIndex - b.listIndex;
  });

  if (target.type === 'all-students') {
    const gradedItems = rankedResults.filter((item) => item.rows.some((r) => r.score !== null));
    if (gradedItems.length === 0) return null;

    return (
      <section className="hidden print-only">
        {gradedItems.map((item) => (
          <StudentCertificatePage
            key={item.student.id}
            item={item}
            schoolClass={schoolClass}
            termLabel={termLabel}
            settings={settings}
            guideName={guideName}
            approvalDateText={approvalDateText}
          />
        ))}
      </section>
    );
  }

  return (
    <section className="hidden print-only">
      <div className="print-page text-[#111]">
        <div className="text-center leading-relaxed border-b-2 border-slate-800 pb-3 mb-3">
          <div className="text-sm font-bold">بسم الله الرحمن الرحيم</div>
          <div className="text-xs">{header.ministryLine}</div>
          <div className="text-xs">
            {header.localityLine} — {header.officeLine}
          </div>
          <h2 className="text-lg font-bold mt-1">{header.schoolName}</h2>
          <div className="text-sm font-semibold">كشف نتائج {termLabel}</div>
        </div>

        <div className="flex justify-between text-xs font-semibold mb-3">
          <span>الصف: {schoolClass.name}</span>
          <span>العام الدراسي: {settings.academicYear}</span>
          <span>عدد الطلاب: {summary.totalStudents}</span>
        </div>

        <table className="w-full border-collapse text-center text-[11px] mb-5">
          <thead>
            <tr className="bg-slate-100 text-[#173f7b]">
              <th className="border border-slate-400 py-1.5 px-1.5">الترتيب</th>
              <th className="border border-slate-400 py-1.5 px-2 text-right">اسم الطالب</th>
              {subjects.map((s) => (
                <th key={s.id} className="border border-slate-400 py-1.5 px-1.5">
                  {s.name}
                </th>
              ))}
              <th className="border border-slate-400 py-1.5 px-1.5">المجموع</th>
              <th className="border border-slate-400 py-1.5 px-1.5">النسبة</th>
              <th className="border border-slate-400 py-1.5 px-1.5">التقدير</th>
              <th className="border border-slate-400 py-1.5 px-1.5">النتيجة</th>
            </tr>
          </thead>
          <tbody>
            {rankedResults.map((item) => (
              <tr key={item.student.id}>
                <td className="border border-slate-300 py-1.5 px-1.5 font-mono-num font-semibold">
                  {item.rank !== null ? item.rank : '—'}
                </td>
                <td className="border border-slate-300 py-1.5 px-2 text-right font-medium">
                  {item.student.name}
                </td>
                {item.rows.map((r) => (
                  <td key={r.subjectId} className="border border-slate-300 py-1.5 px-1.5 font-mono-num">
                    {r.score !== null ? r.score : '—'}
                  </td>
                ))}
                <td className="border border-slate-300 py-1.5 px-1.5 font-mono-num">
                  {item.sum}/{item.max}
                </td>
                <td className="border border-slate-300 py-1.5 px-1.5 font-mono-num">
                  {item.complete ? `${item.ratio.toFixed(1)}%` : 'غير مكتمل'}
                </td>
                <td className="border border-slate-300 py-1.5 px-1.5">{item.gradeLabel}</td>
                <td className="border border-slate-300 py-1.5 px-1.5">{item.statusLabel}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4">
          <div className="text-xs font-bold mb-2">
            عائد التحصيل لكل مادة (المتوسط الفعلي للطلاب المرصودة درجاتهم):
          </div>
          <table className="w-full border-collapse text-center text-[11px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 py-1.5 px-2">المادة</th>
                <th className="border border-slate-300 py-1.5 px-2">المتوسط</th>
                <th className="border border-slate-300 py-1.5 px-2">الدرجة الكاملة</th>
                <th className="border border-slate-300 py-1.5 px-2">نسبة التحصيل</th>
                <th className="border border-slate-300 py-1.5 px-2">المرصودون</th>
              </tr>
            </thead>
            <tbody>
              {summary.subjectAverages.map((avg) => (
                <tr key={avg.subjectId}>
                  <td className="border border-slate-300 py-1 px-2 text-right">{avg.subjectName}</td>
                  <td className="border border-slate-300 py-1 px-2 font-mono-num">
                    {avg.average !== null ? avg.average.toFixed(2) : '—'}
                  </td>
                  <td className="border border-slate-300 py-1 px-2 font-mono-num">{avg.max}</td>
                  <td className="border border-slate-300 py-1 px-2 font-mono-num">
                    {avg.averageRatio !== null ? `${avg.averageRatio.toFixed(1)}%` : '—'}
                  </td>
                  <td className="border border-slate-300 py-1 px-2 font-mono-num">
                    {avg.gradedCount} من {avg.totalStudents}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex justify-between text-xs mt-8 pt-2">
          <span>
            {guideName
              ? `مرشد الصف (${guideName}): ........................`
              : 'توقيع مرشد الصف: ........................'}
          </span>
          <span>اعتماد مدير المدرسة: ........................</span>
        </div>
      </div>
    </section>
  );
}
