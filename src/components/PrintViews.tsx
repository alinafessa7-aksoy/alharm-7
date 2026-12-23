import { Briefcase, ClipboardPenLine } from 'lucide-react';
import {
  resolveHeaderForClass,
  subjectMaxForTerm,
  subjectPassMark,
  termDisplayName,
} from '../lib/grading';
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
  | { type: 'subject'; subjectId: string }
  | { type: 'all-subjects' }
  | { type: 'stats' }
  | { type: 'top-students'; limit: 3 | 5 | 10 }
  | { type: 'subject-averages' }
  | { type: 'analytics-full' }
  | null;

const REPORT_GRADE_BUCKETS = [
  { key: 'ممتاز', label: 'ممتاز (90% فأعلى)', color: '#15803d' },
  { key: 'جيد جداً', label: 'جيد جداً (80% – 89%)', color: '#173f7b' },
  { key: 'جيد', label: 'جيد (70% – 79%)', color: '#0284c7' },
  { key: 'مقبول', label: 'مقبول (50% – 69%)', color: '#d97706' },
  { key: 'ضعيف', label: 'ضعيف (أقل من 50%)', color: '#dc2626' },
] as const;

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
          width: '100%',
          maxWidth: '196mm',
          height: '277mm',
          border: '3px solid #111111',
          padding: '3.5px',
          direction: 'rtl',
          boxSizing: 'border-box',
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
              style={{
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'stretch',
                gap: '12px',
                width: '100%',
                direction: 'rtl',
                boxSizing: 'border-box',
              }}
            >
              {/* Right Primary Column: Table with Faint Watermark + Detached Total Box */}
              <div
                style={{
                  flex: '1 1 0%',
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <div style={{ position: 'relative', width: '100%' }}>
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

                  <table
                    style={{
                      position: 'relative',
                      zIndex: 1,
                      width: '100%',
                      borderCollapse: 'separate',
                      borderSpacing: 0,
                      tableLayout: 'fixed',
                      fontSize: rowFontSize,
                      border: '2px solid #000000',
                      borderTopLeftRadius: '10px',
                      borderTopRightRadius: '10px',
                      boxSizing: 'border-box',
                    }}
                  >
                    <thead>
                      <tr
                        style={{
                          backgroundColor: '#bfc3c9',
                          color: '#000000',
                        }}
                      >
                        <th
                          style={{
                            width: '38%',
                            padding: '8px 6px',
                            fontWeight: 700,
                            textAlign: 'center',
                            verticalAlign: 'middle',
                            backgroundColor: '#bfc3c9',
                            borderTopRightRadius: '8px',
                            borderLeft: '1.5px solid #000000',
                            borderBottom: '2px solid #000000',
                            boxSizing: 'border-box',
                          }}
                        >
                          المادة
                        </th>
                        <th
                          style={{
                            width: '21%',
                            padding: '8px 4px',
                            fontWeight: 700,
                            textAlign: 'center',
                            verticalAlign: 'middle',
                            backgroundColor: '#bfc3c9',
                            borderLeft: '1.5px solid #000000',
                            borderBottom: '2px solid #000000',
                            boxSizing: 'border-box',
                          }}
                        >
                          الدرجة القصوى
                        </th>
                        <th
                          style={{
                            width: '20%',
                            padding: '8px 4px',
                            fontWeight: 700,
                            textAlign: 'center',
                            verticalAlign: 'middle',
                            backgroundColor: '#bfc3c9',
                            borderLeft: '1.5px solid #000000',
                            borderBottom: '2px solid #000000',
                            boxSizing: 'border-box',
                          }}
                        >
                          درجة النجاح
                        </th>
                        <th
                          style={{
                            width: '21%',
                            padding: '8px 4px',
                            fontWeight: 700,
                            textAlign: 'center',
                            verticalAlign: 'middle',
                            backgroundColor: '#bfc3c9',
                            borderTopLeftRadius: '8px',
                            borderBottom: '2px solid #000000',
                            boxSizing: 'border-box',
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
                              style={{
                                width: '38%',
                                padding: `${cellPadY} 8px`,
                                fontWeight: 700,
                                color: '#000000',
                                textAlign: 'center',
                                verticalAlign: 'middle',
                                borderLeft: '1.5px solid #000000',
                                borderBottom,
                                boxSizing: 'border-box',
                              }}
                            >
                              {r.subjectName}
                            </td>
                            <td
                              className="font-mono-num"
                              style={{
                                width: '21%',
                                padding: `${cellPadY} 6px`,
                                fontWeight: 600,
                                color: '#000000',
                                textAlign: 'center',
                                verticalAlign: 'middle',
                                borderLeft: '1.5px solid #000000',
                                borderBottom,
                                boxSizing: 'border-box',
                              }}
                            >
                              {r.max}
                            </td>
                            <td
                              className="font-mono-num"
                              style={{
                                width: '20%',
                                padding: `${cellPadY} 6px`,
                                fontWeight: 600,
                                color: '#000000',
                                textAlign: 'center',
                                verticalAlign: 'middle',
                                borderLeft: '1.5px solid #000000',
                                borderBottom,
                                boxSizing: 'border-box',
                              }}
                            >
                              {r.passMark}
                            </td>
                            <td
                              className="font-mono-num"
                              style={{
                                width: '21%',
                                padding: `${cellPadY} 6px`,
                                fontWeight: 700,
                                textAlign: 'center',
                                verticalAlign: 'middle',
                                borderBottom,
                                boxSizing: 'border-box',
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

                {/* Detached Total Bar matching exact 4-column widths */}
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'separate',
                    borderSpacing: 0,
                    tableLayout: 'fixed',
                    border: '2px solid #000000',
                    fontSize: '13.5px',
                    marginTop: '20px',
                    boxSizing: 'border-box',
                  }}
                >
                  <tbody>
                    <tr style={{ fontWeight: 700, color: '#000000' }}>
                      <th
                        style={{
                          width: '38%',
                          padding: '9px 6px',
                          textAlign: 'center',
                          verticalAlign: 'middle',
                          backgroundColor: '#c0c4ca',
                          borderLeft: '1.5px solid #000000',
                          boxSizing: 'border-box',
                        }}
                      >
                        المجموع
                      </th>
                      <td
                        className="font-mono-num"
                        style={{
                          width: '21%',
                          padding: '9px 6px',
                          textAlign: 'center',
                          verticalAlign: 'middle',
                          backgroundColor: '#ffffff',
                          borderLeft: '1.5px solid #000000',
                          boxSizing: 'border-box',
                        }}
                      >
                        {item.max}
                      </td>
                      <td
                        className="font-mono-num"
                        style={{
                          width: '20%',
                          padding: '9px 6px',
                          textAlign: 'center',
                          verticalAlign: 'middle',
                          backgroundColor: '#ffffff',
                          borderLeft: '1.5px solid #000000',
                          boxSizing: 'border-box',
                        }}
                      >
                        {totalPass}
                      </td>
                      <td
                        className="font-mono-num"
                        style={{
                          width: '21%',
                          padding: '9px 6px',
                          textAlign: 'center',
                          verticalAlign: 'middle',
                          backgroundColor: '#ffffff',
                          boxSizing: 'border-box',
                        }}
                      >
                        {item.sum}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Left Side Column: Rounded Grey Summary Strip Box + Rounded Notes Box */}
              <div
                style={{
                  flex: '0 0 185px',
                  width: '185px',
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                  paddingTop: '8px',
                }}
              >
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
          width: '100%',
          maxWidth: '196mm',
          height: '277mm',
          border: '3px solid #111111',
          padding: '28px 34px 24px 34px',
          direction: 'rtl',
          boxSizing: 'border-box',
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

function ReportOfficialHeader({
  header,
  title,
  schoolClass,
  academicYear,
  termLabel,
  extraMeta,
}: {
  header: ReturnType<typeof resolveHeaderForClass>;
  title: string;
  schoolClass: SchoolClass;
  academicYear: string;
  termLabel: string;
  extraMeta?: string;
}) {
  return (
    <div className="mb-4" style={{ direction: 'rtl' }}>
      <div
        className="grid items-center gap-3 pb-3 border-b-2 border-[#111111]"
        style={{ gridTemplateColumns: '76px 1fr 76px' }}
      >
        <div className="flex justify-center">
          <img
            src="/school-logo-circle.png"
            alt="شعار المدرسة"
            className="w-[70px] h-[70px] object-contain"
          />
        </div>
        <div className="text-center leading-snug text-[#111111]">
          <div className="text-[12.5px] font-bold">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>
          <div className="text-[11px] font-medium">
            {header.ministryLine} — {header.localityLine}
          </div>
          <div className="text-[11px] font-medium">{header.officeLine}</div>
          <div className="text-[15.5px] font-extrabold text-[#000000] mt-0.5">
            {header.schoolName}
          </div>
          <div className="text-[13px] font-bold text-[#173f7b] mt-0.5">{title}</div>
        </div>
        <div className="flex justify-center">
          <img
            src="/school-logo-circle.png"
            alt="شعار المدرسة"
            className="w-[70px] h-[70px] object-contain"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 py-2 px-1 border-b border-slate-300 text-[12px] font-bold text-[#111111]">
        <span>الصف: {schoolClass.name}</span>
        <span>الفترة: {termLabel}</span>
        <span>العام الدراسي: <span className="font-mono-num">{academicYear}</span></span>
        {extraMeta && <span>{extraMeta}</span>}
      </div>
    </div>
  );
}

function ReportOfficialFooter({
  guideName,
  approvalDateText,
  showTeacher = false,
}: {
  guideName?: string;
  approvalDateText: string;
  showTeacher?: boolean;
}) {
  return (
    <div className="mt-6 pt-3 border-t border-slate-300" style={{ direction: 'rtl' }}>
      <div className="flex items-center justify-between gap-6 text-[12px] font-bold text-[#111111]">
        {showTeacher && <span>معلم المادة : ........................</span>}
        <span>
          {guideName
            ? `مرشد الصف (${guideName}) : ..................`
            : 'مرشد الصف : ........................'}
        </span>
        <span>المدير : ........................</span>
      </div>
      <div className="text-center text-[10.5px] font-semibold text-[#475569] mt-2">
        تاريخ الطباعة / الاعتماد : <span className="font-mono-num">{approvalDateText}</span>
      </div>
    </div>
  );
}

function SubjectSheetPage({
  subject,
  schoolClass,
  summary,
  term,
  termLabel,
  settings,
  guideName,
  approvalDateText,
}: {
  subject: Subject;
  schoolClass: SchoolClass;
  summary: ClassTermSummary;
  term: TermKey;
  termLabel: string;
  settings: SchoolSettings;
  guideName?: string;
  approvalDateText: string;
}) {
  const header = resolveHeaderForClass(settings, schoolClass);
  const maxScore = subjectMaxForTerm(subject, term);
  const passMark = subjectPassMark(maxScore);

  const ordered = [...summary.results].sort((a, b) => a.listIndex - b.listIndex);
  const subjectEntries = ordered.map((item, idx) => {
    const row = item.rows.find((r) => r.subjectId === subject.id);
    return {
      index: idx + 1,
      studentName: item.student.name,
      score: row?.score ?? null,
      ratio: row?.ratio ?? null,
      passed: row?.passedSubject ?? false,
    };
  });

  const graded = subjectEntries.filter((e) => e.score !== null);
  const passedCount = graded.filter((e) => e.passed).length;
  const failedCount = graded.length - passedCount;
  const passRate = graded.length > 0 ? (passedCount / graded.length) * 100 : null;
  const avgScore =
    graded.length > 0
      ? graded.reduce((acc, e) => acc + (e.score ?? 0), 0) / graded.length
      : null;
  const avgRatio = avgScore !== null && maxScore > 0 ? (avgScore / maxScore) * 100 : null;
  const highest = graded.length > 0 ? Math.max(...graded.map((e) => e.score ?? 0)) : null;
  const lowest = graded.length > 0 ? Math.min(...graded.map((e) => e.score ?? 0)) : null;

  return (
    <div
      className="print-page mx-auto bg-white text-[#111111] box-border"
      style={{
        width: '100%',
        maxWidth: '196mm',
        padding: '10px 14px',
        border: '2px solid #1e293b',
        direction: 'rtl',
        boxSizing: 'border-box',
      }}
    >
      <ReportOfficialHeader
        header={header}
        title={`كشف درجات مادة: ${subject.name}`}
        schoolClass={schoolClass}
        academicYear={settings.academicYear}
        termLabel={termLabel}
        extraMeta={`الدرجة القصوى: ${maxScore} · النجاح: ${passMark}`}
      />

      <div className="grid grid-cols-5 gap-2 mb-4 text-center border border-slate-300 rounded-md p-2 bg-slate-50">
        <div>
          <div className="text-[10px] text-slate-600">المرصودون</div>
          <div className="text-[13px] font-bold font-mono-num text-[#111111]">
            {graded.length} / {subjectEntries.length}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-600">الناجحون</div>
          <div className="text-[13px] font-bold font-mono-num text-emerald-700">{passedCount}</div>
        </div>
        <div>
          <div className="text-[10px] text-slate-600">الراسبون</div>
          <div className="text-[13px] font-bold font-mono-num text-red-700">{failedCount}</div>
        </div>
        <div>
          <div className="text-[10px] text-slate-600">نسبة النجاح</div>
          <div className="text-[13px] font-bold font-mono-num text-[#173f7b]">
            {passRate !== null ? `${passRate.toFixed(1)}%` : '—'}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-600">المتوسط / الأعلى / الأدنى</div>
          <div className="text-[12px] font-bold font-mono-num text-[#111111]">
            {avgScore !== null ? avgScore.toFixed(1) : '—'} ·{' '}
            {highest !== null ? highest : '—'} · {lowest !== null ? lowest : '—'}
          </div>
        </div>
      </div>

      <table className="w-full border-collapse text-center text-[11.5px]">
        <thead>
          <tr className="bg-slate-200 text-[#0f172a]">
            <th className="border border-slate-700 py-1.5 px-2 w-10">م</th>
            <th className="border border-slate-700 py-1.5 px-3 text-right">اسم الطالب</th>
            <th className="border border-slate-700 py-1.5 px-2 w-20">الدرجة</th>
            <th className="border border-slate-700 py-1.5 px-2 w-20">من {maxScore}</th>
            <th className="border border-slate-700 py-1.5 px-2 w-20">النسبة</th>
            <th className="border border-slate-700 py-1.5 px-2 w-24">الحالة</th>
            <th className="border border-slate-700 py-1.5 px-2 w-28">ملاحظات</th>
          </tr>
        </thead>
        <tbody>
          {subjectEntries.length === 0 ? (
            <tr>
              <td colSpan={7} className="border border-slate-400 py-6 text-slate-500">
                لا يوجد طلاب مسجلون في هذا الصف.
              </td>
            </tr>
          ) : (
            subjectEntries.map((entry, idx) => (
              <tr key={`${subject.id}-${entry.index}`} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                <td className="border border-slate-500 py-1.5 px-2 font-mono-num">{entry.index}</td>
                <td className="border border-slate-500 py-1.5 px-3 text-right font-semibold">
                  {entry.studentName}
                </td>
                <td
                  className={`border border-slate-500 py-1.5 px-2 font-mono-num font-bold ${
                    entry.score !== null && !entry.passed ? 'text-red-700' : 'text-[#111111]'
                  }`}
                >
                  {entry.score !== null ? entry.score : '—'}
                </td>
                <td className="border border-slate-500 py-1.5 px-2 font-mono-num text-slate-600">
                  {maxScore}
                </td>
                <td className="border border-slate-500 py-1.5 px-2 font-mono-num">
                  {entry.ratio !== null ? `${entry.ratio.toFixed(1)}%` : '—'}
                </td>
                <td
                  className={`border border-slate-500 py-1.5 px-2 font-bold ${
                    entry.score === null
                      ? 'text-amber-700'
                      : entry.passed
                        ? 'text-emerald-700'
                        : 'text-red-700'
                  }`}
                >
                  {entry.score === null ? 'غير مرصود' : entry.passed ? 'ناجح' : 'راسب'}
                </td>
                <td className="border border-slate-500 py-1.5 px-2" />
              </tr>
            ))
          )}
        </tbody>
      </table>

      {avgRatio !== null && (
        <div className="mt-3 text-[11px] font-bold text-slate-700">
          نسبة التحصيل العامة لمادة {subject.name}:{' '}
          <span className="font-mono-num text-[#173f7b]">{avgRatio.toFixed(1)}%</span>
          {' · '}درجة النجاح المعتمدة: <span className="font-mono-num">{passMark}</span> من{' '}
          <span className="font-mono-num">{maxScore}</span>
        </div>
      )}

      <ReportOfficialFooter guideName={guideName} approvalDateText={approvalDateText} showTeacher />
    </div>
  );
}

function StatsReportPage({
  schoolClass,
  summary,
  termLabel,
  settings,
  guideName,
  approvalDateText,
}: {
  schoolClass: SchoolClass;
  summary: ClassTermSummary;
  termLabel: string;
  settings: SchoolSettings;
  guideName?: string;
  approvalDateText: string;
}) {
  const header = resolveHeaderForClass(settings, schoolClass);
  const completeResults = summary.results.filter((r) => r.complete && r.max > 0);
  const total = summary.totalStudents;
  const complete = summary.completeCount;
  const passed = summary.passedCount;
  const failed = summary.failedCount;
  const incomplete = summary.incompleteCount;

  const passRateOfComplete = complete > 0 ? (passed / complete) * 100 : 0;
  const failRateOfComplete = complete > 0 ? (failed / complete) * 100 : 0;
  const passRateOfTotal = total > 0 ? (passed / total) * 100 : 0;

  let classAvgRatio: number | null = null;
  let highestRatio: number | null = null;
  let lowestRatio: number | null = null;
  if (completeResults.length > 0) {
    classAvgRatio = completeResults.reduce((acc, r) => acc + r.ratio, 0) / completeResults.length;
    highestRatio = Math.max(...completeResults.map((r) => r.ratio));
    lowestRatio = Math.min(...completeResults.map((r) => r.ratio));
  }

  const segments = [
    { key: 'pass', label: 'ناجح', count: passed, pct: total > 0 ? (passed / total) * 100 : 0, color: '#16a34a' },
    { key: 'fail', label: 'راسب في مادة فأكثر', count: failed, pct: total > 0 ? (failed / total) * 100 : 0, color: '#dc2626' },
    { key: 'incomplete', label: 'غير مكتمل الرصد', count: incomplete, pct: total > 0 ? (incomplete / total) * 100 : 0, color: '#d97706' },
  ];

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let accumulated = 0;
  const arcs =
    total === 0
      ? []
      : segments
          .filter((s) => s.count > 0)
          .map((seg) => {
            const len = (seg.count / total) * circumference;
            const offset = -accumulated;
            accumulated += len;
            return { ...seg, dashArray: `${len} ${circumference}`, dashOffset: offset };
          });

  const gradeCounts = new Map<string, number>();
  for (const b of REPORT_GRADE_BUCKETS) gradeCounts.set(b.key, 0);
  for (const r of completeResults) gradeCounts.set(r.gradeLabel, (gradeCounts.get(r.gradeLabel) ?? 0) + 1);
  const gradeDist = REPORT_GRADE_BUCKETS.map((b) => {
    const count = gradeCounts.get(b.key) ?? 0;
    return {
      ...b,
      count,
      pct: completeResults.length > 0 ? (count / completeResults.length) * 100 : 0,
    };
  });

  return (
    <div
      className="print-page mx-auto bg-white text-[#111111] box-border"
      style={{
        width: '100%',
        maxWidth: '196mm',
        padding: '14px 18px',
        border: '2px solid #1e293b',
        direction: 'rtl',
        boxSizing: 'border-box',
      }}
    >
      <ReportOfficialHeader
        header={header}
        title="تقرير الإحصائيات ونسب النجاح وتوزيع التقديرات"
        schoolClass={schoolClass}
        academicYear={settings.academicYear}
        termLabel={termLabel}
        extraMeta={`إجمالي الطلاب: ${total}`}
      />

      <div className="grid grid-cols-4 gap-2.5 mb-5 text-center border border-slate-300 rounded-lg p-3 bg-slate-50">
        <div>
          <div className="text-[11px] text-slate-600">إجمالي الطلاب</div>
          <div className="text-[18px] font-bold font-mono-num text-[#111111]">{total}</div>
        </div>
        <div>
          <div className="text-[11px] text-slate-600">مكتمل الرصد</div>
          <div className="text-[18px] font-bold font-mono-num text-[#111111]">{complete}</div>
        </div>
        <div>
          <div className="text-[11px] text-slate-600">الناجحون</div>
          <div className="text-[18px] font-bold font-mono-num text-emerald-700">{passed}</div>
        </div>
        <div>
          <div className="text-[11px] text-slate-600">الراسبون</div>
          <div className="text-[18px] font-bold font-mono-num text-red-700">{failed}</div>
        </div>
      </div>

      <div className="border border-slate-300 rounded-lg p-4 mb-5">
        <h3 className="text-[14px] font-bold text-[#0f172a] mb-3 pb-2 border-b border-slate-200">
          مؤشرات النجاح والرسوب
        </h3>
        <div className="flex items-center gap-8">
          <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 160 160" className="w-40 h-40 -rotate-90">
              <circle cx="80" cy="80" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="18" />
              {arcs.map((arc) => (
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
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[20px] font-bold font-mono-num text-[#111111]">
                {complete > 0 ? `${passRateOfComplete.toFixed(1)}%` : '—'}
              </span>
              <span className="text-[10px] font-semibold text-slate-600">نسبة النجاح</span>
            </div>
          </div>

          <div className="flex-1 text-[12px] divide-y divide-slate-200">
            {segments.map((seg) => (
              <div key={seg.key} className="py-2 flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-semibold">
                  <span
                    className="inline-block w-3 h-3 rounded-xs"
                    style={{ backgroundColor: seg.color }}
                  />
                  {seg.label}
                </span>
                <span className="font-mono-num font-bold">
                  {seg.count} طالب ({seg.pct.toFixed(1)}%)
                </span>
              </div>
            ))}
            <div className="py-2 flex items-center justify-between gap-3 text-slate-700">
              <span>نسبة الرسوب (من المكتمل)</span>
              <span className="font-mono-num font-bold text-red-700">
                {complete > 0 ? `${failRateOfComplete.toFixed(1)}%` : '—'}
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-3 text-slate-700">
              <span>إجمالي نسبة النجاح من كل الطلاب</span>
              <span className="font-mono-num font-bold text-[#173f7b]">
                {passRateOfTotal.toFixed(1)}%
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 mt-4 pt-3 border-t border-slate-200 text-center">
          <div>
            <div className="text-[10.5px] text-slate-600">المتوسط العام للصف</div>
            <div className="text-[14px] font-bold font-mono-num text-[#173f7b]">
              {classAvgRatio !== null ? `${classAvgRatio.toFixed(1)}%` : '—'}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-slate-600">أعلى نسبة</div>
            <div className="text-[14px] font-bold font-mono-num text-emerald-700">
              {highestRatio !== null ? `${highestRatio.toFixed(1)}%` : '—'}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-slate-600">أدنى نسبة</div>
            <div className="text-[14px] font-bold font-mono-num text-slate-700">
              {lowestRatio !== null ? `${lowestRatio.toFixed(1)}%` : '—'}
            </div>
          </div>
        </div>
      </div>

      <div className="border border-slate-300 rounded-lg p-4">
        <h3 className="text-[14px] font-bold text-[#0f172a] mb-3 pb-2 border-b border-slate-200">
          توزيع التقديرات للطلاب مكتملي الرصد ({complete} من {total})
        </h3>
        <div className="space-y-3">
          {gradeDist.map((bucket) => (
            <div key={bucket.key} className="space-y-1">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-bold text-[#111111]">{bucket.label}</span>
                <span className="font-mono-num font-semibold text-slate-700">
                  {bucket.count} طالب ({bucket.pct.toFixed(1)}%)
                </span>
              </div>
              <div className="h-3 w-full bg-slate-100 rounded-sm overflow-hidden border border-slate-200">
                <div
                  className="h-full"
                  style={{
                    width: `${Math.max(bucket.count > 0 ? 3 : 0, Math.min(100, bucket.pct))}%`,
                    backgroundColor: bucket.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <ReportOfficialFooter guideName={guideName} approvalDateText={approvalDateText} />
    </div>
  );
}

function TopStudentsReportPage({
  limit,
  schoolClass,
  summary,
  termLabel,
  settings,
  guideName,
  approvalDateText,
}: {
  limit: 3 | 5 | 10;
  schoolClass: SchoolClass;
  summary: ClassTermSummary;
  termLabel: string;
  settings: SchoolSettings;
  guideName?: string;
  approvalDateText: string;
}) {
  const header = resolveHeaderForClass(settings, schoolClass);
  const completeResults = summary.results
    .filter((r) => r.complete && r.max > 0)
    .sort((a, b) => {
      if (a.rank !== null && b.rank !== null && a.rank !== b.rank) return a.rank - b.rank;
      if (b.ratio !== a.ratio) return b.ratio - a.ratio;
      return a.listIndex - b.listIndex;
    });
  const passedRanked = completeResults.filter((r) => r.passedAll);
  const topList = (passedRanked.length > 0 ? passedRanked : completeResults).slice(0, limit);

  return (
    <div
      className="print-page mx-auto bg-white text-[#111111] box-border"
      style={{
        width: '100%',
        maxWidth: '196mm',
        padding: '14px 18px',
        border: '2px solid #1e293b',
        direction: 'rtl',
        boxSizing: 'border-box',
      }}
    >
      <ReportOfficialHeader
        header={header}
        title={`لوحة شرف وترتيب الأوائل (أول ${limit} طلاب)`}
        schoolClass={schoolClass}
        academicYear={settings.academicYear}
        termLabel={termLabel}
      />

      <table className="w-full border-collapse text-center text-[12.5px]">
        <thead>
          <tr className="bg-slate-200 text-[#0f172a]">
            <th className="border border-slate-700 py-2 px-3 w-24">المركز</th>
            <th className="border border-slate-700 py-2 px-3 text-right">اسم الطالب</th>
            <th className="border border-slate-700 py-2 px-3 w-28">المجموع</th>
            <th className="border border-slate-700 py-2 px-3 w-24">النسبة</th>
            <th className="border border-slate-700 py-2 px-3 w-24">التقدير</th>
            <th className="border border-slate-700 py-2 px-3 w-28">النتيجة</th>
          </tr>
        </thead>
        <tbody>
          {topList.length === 0 ? (
            <tr>
              <td colSpan={6} className="border border-slate-400 py-8 text-slate-500">
                لا توجد نتائج مكتملة لعرض ترتيب الأوائل بعد.
              </td>
            </tr>
          ) : (
            topList.map((item, idx) => (
              <tr key={item.student.id} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                <td className="border border-slate-500 py-2.5 px-3 font-bold text-[#173f7b]">
                  {item.rank === 1
                    ? 'الأول (1)'
                    : item.rank === 2
                      ? 'الثاني (2)'
                      : item.rank === 3
                        ? 'الثالث (3)'
                        : item.rank}
                </td>
                <td className="border border-slate-500 py-2.5 px-3 text-right font-bold">
                  {item.student.name}
                </td>
                <td className="border border-slate-500 py-2.5 px-3 font-mono-num">
                  {item.sum} / {item.max}
                </td>
                <td className="border border-slate-500 py-2.5 px-3 font-mono-num font-bold text-[#173f7b]">
                  {item.ratio.toFixed(1)}%
                </td>
                <td className="border border-slate-500 py-2.5 px-3 font-semibold">{item.gradeLabel}</td>
                <td
                  className={`border border-slate-500 py-2.5 px-3 font-bold ${
                    item.statusKind === 'pass' ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {item.statusLabel}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      <ReportOfficialFooter guideName={guideName} approvalDateText={approvalDateText} />
    </div>
  );
}

function SubjectAveragesReportPage({
  schoolClass,
  summary,
  termLabel,
  settings,
  guideName,
  approvalDateText,
}: {
  schoolClass: SchoolClass;
  summary: ClassTermSummary;
  termLabel: string;
  settings: SchoolSettings;
  guideName?: string;
  approvalDateText: string;
}) {
  const header = resolveHeaderForClass(settings, schoolClass);

  const rows = summary.subjectAverages.map((avg) => {
    let passedSubjCount = 0;
    for (const res of summary.results) {
      const rw = res.rows.find((r) => r.subjectId === avg.subjectId);
      if (rw && rw.score !== null && rw.passedSubject) {
        passedSubjCount += 1;
      }
    }
    const passRate = avg.gradedCount > 0 ? (passedSubjCount / avg.gradedCount) * 100 : null;
    return { ...avg, passedSubjCount, passRate };
  });

  return (
    <div
      className="print-page mx-auto bg-white text-[#111111] box-border"
      style={{
        width: '100%',
        maxWidth: '196mm',
        padding: '14px 18px',
        border: '2px solid #1e293b',
        direction: 'rtl',
        boxSizing: 'border-box',
      }}
    >
      <ReportOfficialHeader
        header={header}
        title="تقرير عائد التحصيل ونسب النجاح لكل مادة"
        schoolClass={schoolClass}
        academicYear={settings.academicYear}
        termLabel={termLabel}
      />

      <div className="border border-slate-300 rounded-lg p-4 mb-5">
        <h3 className="text-[13.5px] font-bold text-[#0f172a] mb-3">مقارنة نسب التحصيل البيانية</h3>
        <div className="space-y-3">
          {rows.map((subj) => {
            const pct = subj.averageRatio ?? 0;
            const color =
              subj.averageRatio === null
                ? '#94a3b8'
                : pct >= 70
                  ? '#173f7b'
                  : pct >= 50
                    ? '#0284c7'
                    : '#dc2626';
            return (
              <div key={subj.subjectId} className="space-y-1">
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="font-bold">{subj.subjectName}</span>
                  <span className="font-mono-num text-slate-700">
                    متوسط: <strong>{subj.average !== null ? subj.average.toFixed(1) : '—'}</strong>/
                    {subj.max} · تحصيل:{' '}
                    <strong>{subj.averageRatio !== null ? `${subj.averageRatio.toFixed(1)}%` : '—'}</strong>
                    {subj.passRate !== null && ` · نجاح: ${subj.passRate.toFixed(0)}%`}
                  </span>
                </div>
                <div className="h-3 w-full bg-slate-100 rounded-sm overflow-hidden border border-slate-200">
                  <div
                    className="h-full"
                    style={{
                      width: `${subj.averageRatio !== null ? Math.max(subj.averageRatio > 0 ? 3 : 0, Math.min(100, pct)) : 0}%`,
                      backgroundColor: color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <table className="w-full border-collapse text-center text-[11.5px]">
        <thead>
          <tr className="bg-slate-200 text-[#0f172a]">
            <th className="border border-slate-700 py-1.5 px-3 text-right">المادة</th>
            <th className="border border-slate-700 py-1.5 px-2">المتوسط الفعلي</th>
            <th className="border border-slate-700 py-1.5 px-2">الدرجة القصوى</th>
            <th className="border border-slate-700 py-1.5 px-2">نسبة التحصيل</th>
            <th className="border border-slate-700 py-1.5 px-2">الناجحون</th>
            <th className="border border-slate-700 py-1.5 px-2">نسبة النجاح</th>
            <th className="border border-slate-700 py-1.5 px-2">المرصودون</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((avg, idx) => (
            <tr key={avg.subjectId} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
              <td className="border border-slate-500 py-1.5 px-3 text-right font-bold">
                {avg.subjectName}
              </td>
              <td className="border border-slate-500 py-1.5 px-2 font-mono-num">
                {avg.average !== null ? avg.average.toFixed(2) : '—'}
              </td>
              <td className="border border-slate-500 py-1.5 px-2 font-mono-num">{avg.max}</td>
              <td className="border border-slate-500 py-1.5 px-2 font-mono-num font-bold text-[#173f7b]">
                {avg.averageRatio !== null ? `${avg.averageRatio.toFixed(1)}%` : '—'}
              </td>
              <td className="border border-slate-500 py-1.5 px-2 font-mono-num text-emerald-700">
                {avg.gradedCount > 0 ? avg.passedSubjCount : '—'}
              </td>
              <td className="border border-slate-500 py-1.5 px-2 font-mono-num font-semibold text-emerald-700">
                {avg.passRate !== null ? `${avg.passRate.toFixed(1)}%` : '—'}
              </td>
              <td className="border border-slate-500 py-1.5 px-2 font-mono-num">
                {avg.gradedCount} من {avg.totalStudents}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <ReportOfficialFooter guideName={guideName} approvalDateText={approvalDateText} />
    </div>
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

  if (target.type === 'subject') {
    const subject = subjects.find((s) => s.id === target.subjectId);
    if (!subject) return null;

    return (
      <section className="hidden print-only">
        <SubjectSheetPage
          subject={subject}
          schoolClass={schoolClass}
          summary={summary}
          term={term}
          termLabel={termLabel}
          settings={settings}
          guideName={guideName}
          approvalDateText={approvalDateText}
        />
      </section>
    );
  }

  if (target.type === 'all-subjects') {
    if (subjects.length === 0) return null;

    return (
      <section className="hidden print-only">
        {subjects.map((subject) => (
          <SubjectSheetPage
            key={subject.id}
            subject={subject}
            schoolClass={schoolClass}
            summary={summary}
            term={term}
            termLabel={termLabel}
            settings={settings}
            guideName={guideName}
            approvalDateText={approvalDateText}
          />
        ))}
      </section>
    );
  }

  if (target.type === 'stats') {
    return (
      <section className="hidden print-only">
        <StatsReportPage
          schoolClass={schoolClass}
          summary={summary}
          termLabel={termLabel}
          settings={settings}
          guideName={guideName}
          approvalDateText={approvalDateText}
        />
      </section>
    );
  }

  if (target.type === 'top-students') {
    return (
      <section className="hidden print-only">
        <TopStudentsReportPage
          limit={target.limit}
          schoolClass={schoolClass}
          summary={summary}
          termLabel={termLabel}
          settings={settings}
          guideName={guideName}
          approvalDateText={approvalDateText}
        />
      </section>
    );
  }

  if (target.type === 'subject-averages') {
    return (
      <section className="hidden print-only">
        <SubjectAveragesReportPage
          schoolClass={schoolClass}
          summary={summary}
          termLabel={termLabel}
          settings={settings}
          guideName={guideName}
          approvalDateText={approvalDateText}
        />
      </section>
    );
  }

  if (target.type === 'analytics-full') {
    return (
      <section className="hidden print-only">
        <StatsReportPage
          schoolClass={schoolClass}
          summary={summary}
          termLabel={termLabel}
          settings={settings}
          guideName={guideName}
          approvalDateText={approvalDateText}
        />
        <SubjectAveragesReportPage
          schoolClass={schoolClass}
          summary={summary}
          termLabel={termLabel}
          settings={settings}
          guideName={guideName}
          approvalDateText={approvalDateText}
        />
        <TopStudentsReportPage
          limit={10}
          schoolClass={schoolClass}
          summary={summary}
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
            yearLabel={yearLabel}
          />
        ))}
      </section>
    );
  }

  return (
    <section className="hidden print-only">
      <div
        className="print-page text-[#111]"
        style={{
          width: '100%',
          maxWidth: '196mm',
          boxSizing: 'border-box',
        }}
      >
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
