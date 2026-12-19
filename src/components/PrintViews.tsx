import { Briefcase, ClipboardPenLine } from 'lucide-react';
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

function resolveCalendarYearLabel(academicYear: string, termLock?: TermLock | null): string {
  const matches = academicYear.match(/\d{4}/g);
  if (matches && matches.length > 0) {
    return `${matches[matches.length - 1]}م`;
  }
  if (termLock?.locked && termLock.updatedAt) {
    const raw = termLock.updatedAt as { toDate?: () => Date; seconds?: number };
    const d =
      typeof raw.toDate === 'function'
        ? raw.toDate()
        : typeof raw.seconds === 'number'
          ? new Date(raw.seconds * 1000)
          : raw instanceof Date
            ? raw
            : null;
    if (d && !Number.isNaN(d.getTime())) {
      return `${d.getFullYear()}م`;
    }
  }
  return `${new Date().getFullYear()}م`;
}

function StudentCertificatePage({
  item,
  schoolClass,
  termLabel,
  settings,
  guideName,
  approvalDateText,
  yearLabel,
}: {
  item: ComputedStudentResult;
  schoolClass: SchoolClass;
  termLabel: string;
  settings: SchoolSettings;
  guideName?: string;
  approvalDateText: string;
  yearLabel: string;
}) {
  const header = resolveHeaderForClass(settings, schoolClass);
  const totalPass = item.rows.reduce((acc, r) => acc + r.passMark, 0);
  const subjectCount = item.rows.length;

  // Adaptive row height so Page 1 fits comfortably for anywhere from 4 to 14 subjects
  const cellPadY =
    subjectCount >= 13 ? '5px' : subjectCount >= 10 ? '7.5px' : subjectCount >= 7 ? '10px' : '13px';
  const rowFontSize = subjectCount >= 13 ? '11.5px' : '13px';
  const emptyNoteLines = Array.from({ length: 10 }, (_, idx) => idx);

  return (
    <>
      {/* Page 1: Official Student Result Certificate */}
      <div
        className="print-page cert-page mx-auto text-[#111111] bg-white box-border"
        style={{
          width: '196mm',
          height: '281mm',
          border: '3px solid #111111',
          padding: '3.5px',
          direction: 'rtl',
        }}
      >
        <div
          className="w-full h-full flex flex-col justify-between box-border"
          style={{
            border: '2px solid #9ca3af',
            padding: '12px 16px 10px 16px',
            background: '#ffffff',
          }}
        >
          <div>
            {/* Top Header: Dual Circular Emblems + Centered Official Stack */}
            <div
              className="grid items-start gap-2"
              style={{
                direction: 'rtl',
                gridTemplateColumns: '104px 1fr 104px',
              }}
            >
              <div className="flex justify-center pt-0.5">
                <img
                  src="/school-logo-circle.png"
                  alt="شعار المدرسة"
                  className="w-[98px] h-[98px] object-contain"
                />
              </div>

              <div className="text-center leading-[1.48] text-[#111111] pt-0.5">
                <div className="text-[14px] font-bold">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>
                <div className="text-[12.5px] font-semibold mt-0.5">﴿ وقل ربي زدني علماً ﴾</div>
                <div className="text-[12px] font-medium mt-0.5">{header.ministryLine}</div>
                <div className="text-[12px] font-medium">{header.localityLine}</div>
                <div className="text-[12px] font-medium">{header.officeLine}</div>
                <div className="mt-1">
                  <span className="inline-block text-[17.5px] font-extrabold text-[#000000] border-b-[2px] border-[#000000] pb-0.5 px-1">
                    {header.schoolName}
                  </span>
                </div>
                <div className="text-[13.5px] font-bold mt-1.5 text-[#111111]">
                  نتيجة {termLabel}{' '}
                  <span className="font-mono-num">{settings.academicYear}</span>
                </div>
              </div>

              <div className="flex justify-center pt-0.5">
                <img
                  src="/school-logo-circle.png"
                  alt="شعار المدرسة"
                  className="w-[98px] h-[98px] object-contain"
                />
              </div>
            </div>

            {/* Student Name & Class Row */}
            <div
              className="flex items-baseline justify-between gap-6 mt-2 mb-2.5 pr-[4px] pl-[18px] text-[13.5px] font-bold text-[#000000]"
              style={{ direction: 'rtl' }}
            >
              <div className="flex items-baseline gap-1.5 flex-1 min-w-0">
                <span className="shrink-0">الإسم :</span>
                <span className="flex-1 border-b border-dotted border-[#4b5563] pb-0.5 px-1.5 text-[14px] text-[#0f2b48] truncate">
                  {item.student.name}
                </span>
              </div>
              <div className="shrink-0 flex items-baseline gap-1.5">
                <span>الصف:</span>
                <span className="text-[#0f2b48]">{schoolClass.name}</span>
              </div>
            </div>

            {/* Main 2-Column Body: Grades Table (Right ~73%) + Summary & Notes Panel (Left ~27%) */}
            <div
              className="grid gap-3 items-stretch"
              style={{
                direction: 'rtl',
                gridTemplateColumns: '1fr 196px',
              }}
            >
              {/* Right Primary Column: Table with Faint Watermark + Detached Total Box */}
              <div className="flex flex-col">
                <div className="relative">
                  {/* Centered Faint School Watermark behind Table Rows */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute inset-x-0 bottom-0 flex items-center justify-center"
                    style={{ top: '34px', zIndex: 0 }}
                  >
                    <img
                      src="/school-logo-circle.png"
                      alt=""
                      style={{
                        width: '285px',
                        height: '285px',
                        objectFit: 'contain',
                        opacity: 0.14,
                      }}
                    />
                  </div>

                  <div
                    className="relative overflow-hidden"
                    style={{
                      zIndex: 1,
                      border: '2px solid #000000',
                      borderTopLeftRadius: '10px',
                      borderTopRightRadius: '10px',
                    }}
                  >
                    <table
                      className="w-full border-collapse text-center"
                      style={{ tableLayout: 'fixed', fontSize: rowFontSize }}
                    >
                      <colgroup>
                        <col style={{ width: '38%' }} />
                        <col style={{ width: '21%' }} />
                        <col style={{ width: '20%' }} />
                        <col style={{ width: '21%' }} />
                      </colgroup>
                      <thead>
                        <tr
                          style={{
                            backgroundColor: '#bfc3c9',
                            color: '#000000',
                          }}
                        >
                          <th
                            className="font-bold"
                            style={{
                              padding: '8px 6px',
                              borderLeft: '1.5px solid #000000',
                              borderBottom: '2px solid #000000',
                            }}
                          >
                            المادة
                          </th>
                          <th
                            className="font-bold"
                            style={{
                              padding: '8px 4px',
                              borderLeft: '1.5px solid #000000',
                              borderBottom: '2px solid #000000',
                            }}
                          >
                            الدرجة القصوى
                          </th>
                          <th
                            className="font-bold"
                            style={{
                              padding: '8px 4px',
                              borderLeft: '1.5px solid #000000',
                              borderBottom: '2px solid #000000',
                            }}
                          >
                            درجة النجاح
                          </th>
                          <th
                            className="font-bold"
                            style={{
                              padding: '8px 4px',
                              borderBottom: '2px solid #000000',
                            }}
                          >
                            درجة الطالب
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {item.rows.map((r, idx) => {
                          const isEven = idx % 2 === 1;
                          const isLast = idx === item.rows.length - 1;
                          const borderBottom = isLast ? 'none' : '1.5px solid #000000';
                          const rowBg = isEven
                            ? 'rgba(211, 220, 232, 0.56)'
                            : 'rgba(255, 255, 255, 0.72)';
                          return (
                            <tr key={r.subjectId} style={{ backgroundColor: rowBg }}>
                              <td
                                className="font-bold text-[#000000]"
                                style={{
                                  padding: `${cellPadY} 8px`,
                                  borderLeft: '1.5px solid #000000',
                                  borderBottom,
                                }}
                              >
                                {r.subjectName}
                              </td>
                              <td
                                className="font-mono-num font-semibold text-[#000000]"
                                style={{
                                  padding: `${cellPadY} 6px`,
                                  borderLeft: '1.5px solid #000000',
                                  borderBottom,
                                }}
                              >
                                {r.max}
                              </td>
                              <td
                                className="font-mono-num font-semibold text-[#000000]"
                                style={{
                                  padding: `${cellPadY} 6px`,
                                  borderLeft: '1.5px solid #000000',
                                  borderBottom,
                                }}
                              >
                                {r.passMark}
                              </td>
                              <td
                                className="font-mono-num font-bold"
                                style={{
                                  padding: `${cellPadY} 6px`,
                                  borderBottom,
                                  color:
                                    r.score !== null && !r.passedSubject ? '#b91c1c' : '#000000',
                                }}
                              >
                                {r.score !== null ? r.score : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Detached Total Bar matching exact 4-column widths */}
                <table
                  className="w-full border-collapse text-center mt-5"
                  style={{
                    tableLayout: 'fixed',
                    border: '2px solid #000000',
                    fontSize: '13.5px',
                  }}
                >
                  <colgroup>
                    <col style={{ width: '38%' }} />
                    <col style={{ width: '21%' }} />
                    <col style={{ width: '20%' }} />
                    <col style={{ width: '21%' }} />
                  </colgroup>
                  <tbody>
                    <tr className="font-bold text-[#000000]">
                      <th
                        style={{
                          padding: '9px 6px',
                          backgroundColor: '#c0c4ca',
                          borderLeft: '1.5px solid #000000',
                        }}
                      >
                        المجموع
                      </th>
                      <td
                        className="font-mono-num bg-white"
                        style={{
                          padding: '9px 6px',
                          borderLeft: '1.5px solid #000000',
                        }}
                      >
                        {item.max}
                      </td>
                      <td
                        className="font-mono-num bg-white"
                        style={{
                          padding: '9px 6px',
                          borderLeft: '1.5px solid #000000',
                        }}
                      >
                        {totalPass}
                      </td>
                      <td
                        className="font-mono-num bg-white"
                        style={{
                          padding: '9px 6px',
                        }}
                      >
                        {item.sum}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Left Side Column: Rounded Grey Summary Strip Box + Rounded Notes Box */}
              <div className="flex flex-col gap-3.5 pt-2">
                <div
                  className="flex flex-col gap-2.5"
                  style={{
                    backgroundColor: '#f1f2f4',
                    borderRadius: '20px',
                    padding: '20px 11px',
                  }}
                >
                  {[
                    {
                      label: 'الترتيب :',
                      value: item.rank !== null ? String(item.rank) : '—',
                      mono: true,
                    },
                    {
                      label: 'النسبة :',
                      value: item.complete ? `${item.ratio.toFixed(1)}%` : '—',
                      mono: true,
                    },
                    {
                      label: 'التقدير :',
                      value: item.gradeLabel,
                      mono: false,
                    },
                    {
                      label: 'النتيجة :',
                      value: item.statusLabel,
                      mono: false,
                      tone:
                        item.statusKind === 'pass'
                          ? '#065f46'
                          : item.statusKind === 'fail'
                            ? '#991b1b'
                            : '#111111',
                    },
                  ].map((metric) => (
                    <div
                      key={metric.label}
                      className="flex items-center justify-between gap-1.5 font-bold text-[#000000]"
                      style={{
                        backgroundColor: '#b9bdc3',
                        borderRadius: '5px',
                        padding: '7px 9px',
                        fontSize: '11.5px',
                      }}
                    >
                      <span className="shrink-0">{metric.label}</span>
                      <span
                        className={`flex-1 text-center border-b border-dotted border-[#374151] pb-0.5 leading-tight ${
                          metric.mono ? 'font-mono-num' : ''
                        }`}
                        style={{ color: metric.tone ?? '#0f172a' }}
                      >
                        {metric.value}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Notes Panel */}
                <div
                  className="flex-1 flex flex-col"
                  style={{
                    backgroundColor: '#f1f2f4',
                    borderRadius: '20px',
                    padding: '16px 14px 18px 14px',
                    minHeight: '190px',
                  }}
                >
                  <div className="text-center text-[12.5px] font-bold text-[#000000] mb-3">
                    الملاحظات
                  </div>
                  {item.notes ? (
                    <div className="text-[11.5px] leading-[1.9] text-[#111827] whitespace-pre-wrap break-words flex-1">
                      {item.notes}
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col justify-between py-1">
                      {emptyNoteLines.map((line) => (
                        <div
                          key={line}
                          className="border-b border-dotted border-[#4b5563] h-3.5"
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Footer: Navy Circular Badge Icons + Signature Dotted Lines + Approval Date */}
          <div className="pt-4 pb-1" style={{ direction: 'rtl' }}>
            <div className="flex items-center justify-between gap-6 px-3 text-[13.5px] font-bold text-[#000000]">
              <div className="flex items-center gap-2.5 flex-1">
                <span
                  className="inline-flex items-center justify-center w-[34px] h-[34px] rounded-full shrink-0"
                  style={{ backgroundColor: '#12293e', color: '#ffffff' }}
                  aria-hidden="true"
                >
                  <ClipboardPenLine className="w-[18px] h-[18px]" strokeWidth={1.8} />
                </span>
                <span className="shrink-0">مرشد الصف :</span>
                <span className="flex-1 border-b border-dotted border-[#1f2937] pb-0.5 text-center text-[12.5px] text-[#0f2b48]">
                  {guideName ? guideName : '\u00A0'}
                </span>
              </div>

              <div className="flex items-center gap-2.5 flex-1">
                <span
                  className="inline-flex items-center justify-center w-[34px] h-[34px] rounded-full shrink-0"
                  style={{ backgroundColor: '#12293e', color: '#ffffff' }}
                  aria-hidden="true"
                >
                  <Briefcase className="w-[18px] h-[18px]" strokeWidth={1.8} />
                </span>
                <span className="shrink-0">المدير :</span>
                <span className="flex-1 border-b border-dotted border-[#1f2937] pb-0.5 text-center">
                  {'\u00A0'}
                </span>
              </div>
            </div>

            <div className="text-center text-[10.5px] font-semibold text-[#475569] mt-2.5">
              تاريخ اعتماد النتيجة : <span className="font-mono-num">{approvalDateText}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Page 2: General Guidelines (Parent & Student Messages + School Emblem + Year + Approval Date) */}
      <div
        className="print-page cert-page mx-auto text-[#111111] bg-white flex flex-col justify-between relative box-border"
        style={{
          width: '196mm',
          height: '281mm',
          border: '3px solid #111111',
          padding: '28px 34px 24px 34px',
          direction: 'rtl',
        }}
      >
        {/* Large Centered Faint School Emblem Watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 flex items-center justify-center"
          style={{ zIndex: 0 }}
        >
          <img
            src="/school-logo-circle.png"
            alt=""
            style={{
              width: '440px',
              height: '440px',
              objectFit: 'contain',
              opacity: 0.11,
            }}
          />
        </div>

        {/* Top Official Header Stack */}
        <div className="relative text-center leading-[1.6] text-[#111111] pt-3" style={{ zIndex: 1 }}>
          <div className="text-[15px] font-bold">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>
          <div className="text-[13px] font-semibold mt-0.5">{header.ministryLine}</div>
          <div className="text-[13px] font-semibold">{header.localityLine}</div>
          <div className="text-[13px] font-semibold">{header.officeLine}</div>
          <div className="mt-1.5">
            <span className="inline-block text-[18px] font-extrabold text-[#000000] border-b-[2px] border-[#000000] pb-0.5 px-2">
              {header.schoolName}
            </span>
          </div>
        </div>

        {/* Guidance Content */}
        <div className="relative my-auto py-8 text-right" style={{ zIndex: 1 }}>
          <div className="mb-7">
            <span className="inline-block text-[21px] font-extrabold text-[#000000] border-b-[2px] border-[#000000] pb-0.5">
              إرشادات عامة:-
            </span>
          </div>

          <div className="mb-8 text-[15px] leading-[2.2] text-[#111111]">
            <div className="font-extrabold text-[16px] text-[#000000] mb-2">
              السيد ولي الأمر :
            </div>
            <ul className="space-y-2 pr-4 list-none font-medium">
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-[17px] leading-[1.9] shrink-0">*</span>
                <span>حضوركم للمدرسة يشرفنا وتعاونكم معنا زادنا لتحقيق خططنا وبرامجنا.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-[17px] leading-[1.9] shrink-0">*</span>
                <span>تربية وتعليم الأبناء مشروع استثماري مستقبلي.</span>
              </li>
            </ul>
          </div>

          <div className="text-[15px] leading-[2.25] text-[#111111]">
            <div className="font-extrabold text-[16px] text-[#000000] mb-2">أيها التلميذ :</div>
            <ul className="space-y-2.5 pr-6 list-disc font-medium">
              <li>حافظ على أداء الصلوات في مواعيدها.</li>
              <li>احترم معلميك وتعاون معهم لمصلحتك ومصلحة أسرتك والمجتمع والوطن.</li>
              <li>اظهر بالمظهر المشرف وتحلى بالسلوك القويم داخل وخارج المدرسة.</li>
              <li>ساعد أسرتك في ما تطلبه من أعمال.</li>
              <li>اجتهد في استذكار دروسك اليومية لتحقيق النجاح والتفوق.</li>
            </ul>
          </div>
        </div>

        {/* Bottom Centered Emblem, Year & Result Approval Date */}
        <div
          className="relative flex flex-col items-center justify-center text-center pb-2"
          style={{ zIndex: 1 }}
        >
          <img
            src="/school-logo-circle.png"
            alt="شعار المدرسة"
            className="w-[116px] h-[116px] object-contain mb-1.5"
          />
          <div className="text-[16px] font-extrabold text-[#000000] font-mono-num">
            {yearLabel}
          </div>
          <div className="text-[11.5px] font-semibold text-[#475569] mt-1">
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
  const yearLabel = resolveCalendarYearLabel(settings.academicYear, termLock);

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
          yearLabel={yearLabel}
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
            yearLabel={yearLabel}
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
