import { resolveHeaderForClass, termDisplayName } from '../lib/grading';
import type {
  ClassTermSummary,
  ComputedStudentResult,
  SchoolClass,
  SchoolSettings,
  Subject,
  TermKey,
} from '../types/school';

export type PrintTarget =
  | { type: 'student'; studentId: string }
  | { type: 'all-students' }
  | { type: 'class' }
  | null;

function StudentCertificatePage({
  item,
  schoolClass,
  termLabel,
  settings,
  guideName,
}: {
  item: ComputedStudentResult;
  schoolClass: SchoolClass;
  termLabel: string;
  settings: SchoolSettings;
  guideName?: string;
}) {
  const header = resolveHeaderForClass(settings, schoolClass);
  const totalPass = item.rows.reduce((acc, r) => acc + r.passMark, 0);

  return (
    <div className="print-page max-w-[190mm] mx-auto text-[#111]">
      <div
        className="grid items-center gap-4 pb-3 mb-3"
        style={{
          direction: 'ltr',
          gridTemplateColumns: '148px 1fr',
          borderBottom: '4px double #b38b24',
        }}
      >
        <img src="/school-logo.png" alt="شعار المدرسة" className="w-36 h-36 object-contain" />
        <div className="text-center font-bold leading-relaxed" style={{ direction: 'rtl' }}>
          <div className="text-sm">بسم الله الرحمن الرحيم</div>
          <div className="text-xs">{header.ministryLine}</div>
          <div className="text-xs">{header.localityLine}</div>
          <div className="text-xs">{header.officeLine}</div>
          <div className="text-lg text-[#173f7b] mt-0.5">{header.schoolName}</div>
          <div className="text-sm">نتيجة {termLabel}</div>
        </div>
      </div>

      <div className="text-center text-xs font-medium my-2">
        الصف: {schoolClass.name} &nbsp;|&nbsp; العام الدراسي: {settings.academicYear} &nbsp;|&nbsp;{' '}
        {termLabel}
      </div>

      <div
        className="flex items-center justify-between gap-4 my-4"
        style={{ direction: 'ltr', minHeight: '108px' }}
      >
        <div
          className="flex flex-col items-center justify-center text-center rounded-full shrink-0"
          style={{
            width: '108px',
            height: '108px',
            border: '4px double #b38b24',
            background: 'linear-gradient(145deg,#fffdf6,#f3ead1)',
            color: '#173f7b',
          }}
        >
          <strong className="text-2xl leading-none font-mono-num">
            {item.rank !== null ? item.rank : '—'}
          </strong>
          <span className="text-[11px] font-bold mt-1">الترتيب</span>
          <span className="text-sm font-bold text-[#8a6816] font-mono-num mt-0.5">
            {item.complete ? `${item.ratio.toFixed(1)}%` : '—'}
          </span>
          <span className="text-[10px]">النسبة</span>
        </div>

        <div
          className="flex-1 text-right font-bold text-lg py-3 px-4"
          style={{ direction: 'rtl', borderBottom: '2px solid #b38b24' }}
        >
          اسم الطالب: {item.student.name}
        </div>
      </div>

      <div
        className="mx-auto my-4 p-1.5 rounded-xl bg-[#fffdf7]"
        style={{ width: '88%', border: '4px double #b38b24' }}
      >
        <table
          className="w-full border-collapse text-center text-sm"
          style={{ border: '2px solid #173f7b' }}
        >
          <thead>
            <tr className="bg-[#edf2f8] text-[#173f7b]">
              <th className="border border-[#c6ad72] py-2 px-3">المادة</th>
              <th className="border border-[#c6ad72] py-2 px-3">الدرجة الكاملة</th>
              <th className="border border-[#c6ad72] py-2 px-3">درجة النجاح</th>
              <th className="border border-[#c6ad72] py-2 px-3">درجة الطالب</th>
            </tr>
          </thead>
          <tbody>
            {item.rows.map((r) => (
              <tr key={r.subjectId}>
                <td className="border border-[#c6ad72] py-2 px-3 font-medium">{r.subjectName}</td>
                <td className="border border-[#c6ad72] py-2 px-3 font-mono-num">{r.max}</td>
                <td className="border border-[#c6ad72] py-2 px-3 font-mono-num">{r.passMark}</td>
                <td className="border border-[#c6ad72] py-2 px-3 font-mono-num font-bold">
                  {r.score !== null ? r.score : '—'}
                </td>
              </tr>
            ))}
            <tr className="bg-[#e7edf7] text-[#132f5c] font-bold">
              <th className="border border-[#c6ad72] py-2 px-3">المجموع</th>
              <th className="border border-[#c6ad72] py-2 px-3 font-mono-num">{item.max}</th>
              <th className="border border-[#c6ad72] py-2 px-3 font-mono-num">{totalPass}</th>
              <th className="border border-[#c6ad72] py-2 px-3 font-mono-num">{item.sum}</th>
            </tr>
            <tr className="bg-[#fbf8ef] font-bold text-xs">
              <td className="border border-[#c6ad72] py-2 px-3">التقدير العام</td>
              <td className="border border-[#c6ad72] py-2 px-3">{item.gradeLabel}</td>
              <td className="border border-[#c6ad72] py-2 px-3">النتيجة النهائية</td>
              <td className="border border-[#c6ad72] py-2 px-3">{item.statusLabel}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-2 gap-6 mt-6 items-start" style={{ direction: 'ltr' }}>
        <div className="text-right text-xs" style={{ direction: 'rtl' }}>
          <div className="font-bold mb-1">ملاحظات مرشد الصف:</div>
          {item.notes ? (
            <div className="border border-slate-300 rounded p-2 min-h-[58px] text-xs leading-relaxed">
              {item.notes}
            </div>
          ) : (
            <>
              <div className="h-7 border-b border-dotted border-slate-500" />
              <div className="h-7 border-b border-dotted border-slate-500" />
            </>
          )}
        </div>
        <div className="text-center text-xs leading-loose" style={{ direction: 'rtl' }}>
          {guideName && <div>مرشد الصف: {guideName}</div>}
          <div>توقيع مرشد الصف: ........................</div>
          <div className="mt-5">توقيع مدير المدرسة: ........................</div>
        </div>
      </div>
    </div>
  );
}

export function PrintViews({
  target,
  schoolClass,
  subjects,
  summary,
  term,
  settings,
  guideName,
}: {
  target: PrintTarget;
  schoolClass: SchoolClass | null;
  subjects: Subject[];
  summary: ClassTermSummary;
  term: TermKey;
  settings: SchoolSettings;
  guideName?: string;
}) {
  if (!target || !schoolClass) return null;

  const termLabel = termDisplayName(term);
  const header = resolveHeaderForClass(settings, schoolClass);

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
