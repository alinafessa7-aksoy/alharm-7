import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { resolveHeaderForClass, termDisplayName } from './grading';
import type {
  ClassTermSummary,
  ComputedStudentResult,
  SchoolClass,
  SchoolSettings,
  Subject,
  TermKey,
  TermLock,
} from '../types/school';

function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      case "'":
        return '&#39;';
      default:
        return ch;
    }
  });
}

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

function buildStudentCertificatePagesHtml(
  item: ComputedStudentResult,
  schoolClass: SchoolClass,
  term: TermKey,
  settings: SchoolSettings,
  guideName?: string,
  termLock?: TermLock | null,
): [string, string] {
  const header = resolveHeaderForClass(settings, schoolClass);
  const termLabel = termDisplayName(term);
  const totalPass = item.rows.reduce((acc, r) => acc + r.passMark, 0);
  const logoUrl = `${window.location.origin}/school-logo-circle.png`;
  const approvalDateText = formatApprovalDate(termLock);
  const yearLabel = resolveCalendarYearLabel(settings.academicYear, termLock);
  const subjectCount = item.rows.length;

  const cellPadY =
    subjectCount >= 13 ? '5px' : subjectCount >= 10 ? '7.5px' : subjectCount >= 7 ? '10px' : '13px';
  const rowFontSize = subjectCount >= 13 ? '11.5px' : '13px';

  const rowsHtml = item.rows
    .map((r, idx) => {
      const isEven = idx % 2 === 1;
      const isLast = idx === item.rows.length - 1;
      const borderBottom = isLast ? 'none' : '1.5px solid #000000';
      const rowBg = isEven ? 'rgba(211,220,232,0.56)' : 'rgba(255,255,255,0.72)';
      const scoreColor = r.score !== null && !r.passedSubject ? '#b91c1c' : '#000000';
      return `
      <tr style="background:${rowBg};">
        <td style="width:38%;padding:${cellPadY} 8px;font-weight:bold;color:#000000;text-align:center;vertical-align:middle;border-left:1.5px solid #000000;border-bottom:${borderBottom};box-sizing:border-box;">${escapeHtml(r.subjectName)}</td>
        <td style="width:21%;padding:${cellPadY} 6px;font-weight:600;color:#000000;text-align:center;vertical-align:middle;border-left:1.5px solid #000000;border-bottom:${borderBottom};box-sizing:border-box;">${escapeHtml(r.max)}</td>
        <td style="width:20%;padding:${cellPadY} 6px;font-weight:600;color:#000000;text-align:center;vertical-align:middle;border-left:1.5px solid #000000;border-bottom:${borderBottom};box-sizing:border-box;">${escapeHtml(r.passMark)}</td>
        <td style="width:21%;padding:${cellPadY} 6px;font-weight:bold;color:${scoreColor};text-align:center;vertical-align:middle;border-bottom:${borderBottom};box-sizing:border-box;">${r.score !== null ? escapeHtml(r.score) : '—'}</td>
      </tr>
    `;
    })
    .join('');

  const statusTone =
    item.statusKind === 'pass' ? '#065f46' : item.statusKind === 'fail' ? '#991b1b' : '#111111';

  const metricStrip = (label: string, value: string, color = '#0f172a') => `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;background:#b9bdc3;border-radius:5px;padding:7px 9px;font-size:11.5px;font-weight:bold;color:#000000;">
      <span style="flex-shrink:0;">${escapeHtml(label)}</span>
      <span style="flex:1;text-align:center;border-bottom:1px dotted #374151;padding-bottom:2px;color:${color};">${escapeHtml(value)}</span>
    </div>
  `;

  const emptyNoteLines = Array.from({ length: 10 })
    .map(() => `<div style="border-bottom:1px dotted #4b5563;height:18px;margin-bottom:6px;"></div>`)
    .join('');

  const notesHtml = item.notes
    ? `<div style="font-size:11.5px;line-height:1.9;color:#111827;white-space:pre-wrap;word-break:break-word;">${escapeHtml(item.notes)}</div>`
    : `<div style="flex:1;display:flex;flex-direction:column;justify-content:space-between;padding-top:4px;">${emptyNoteLines}</div>`;

  const page1 = `
    <div class="pdf-page" style="width:794px;height:1122px;padding:20px;background:#ffffff;color:#111111;font-family:Tahoma,Arial,sans-serif;direction:rtl;box-sizing:border-box;">
      <div style="width:100%;height:100%;border:3px solid #111111;padding:3.5px;box-sizing:border-box;">
        <div style="width:100%;height:100%;border:2px solid #9ca3af;padding:12px 16px 10px 16px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;background:#ffffff;">
          <div>
            <div style="display:grid;grid-template-columns:104px 1fr 104px;gap:8px;align-items:start;direction:rtl;">
              <div style="display:flex;justify-content:center;padding-top:2px;">
                <img src="${escapeHtml(logoUrl)}" alt="شعار المدرسة" style="width:98px;height:98px;object-fit:contain;" />
              </div>
              <div style="text-align:center;line-height:1.5;color:#111111;padding-top:2px;">
                <div style="font-size:14px;font-weight:bold;">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>
                <div style="font-size:12.5px;font-weight:600;margin-top:2px;">﴿ وقل ربي زدني علماً ﴾</div>
                <div style="font-size:12px;font-weight:500;margin-top:2px;">${escapeHtml(header.ministryLine)}</div>
                <div style="font-size:12px;font-weight:500;">${escapeHtml(header.localityLine)}</div>
                <div style="font-size:12px;font-weight:500;">${escapeHtml(header.officeLine)}</div>
                <div style="margin-top:4px;">
                  <span style="display:inline-block;font-size:17.5px;font-weight:800;color:#000000;border-bottom:2px solid #000000;padding:0 4px 2px 4px;">${escapeHtml(header.schoolName)}</span>
                </div>
                <div style="font-size:13.5px;font-weight:bold;margin-top:6px;color:#111111;">
                  نتيجة ${escapeHtml(termLabel)} ${escapeHtml(settings.academicYear)}
                </div>
              </div>
              <div style="display:flex;justify-content:center;padding-top:2px;">
                <img src="${escapeHtml(logoUrl)}" alt="شعار المدرسة" style="width:98px;height:98px;object-fit:contain;" />
              </div>
            </div>

            <div style="display:flex;align-items:baseline;justify-content:space-between;gap:24px;margin:10px 0 12px 0;padding:0 4px 0 18px;font-size:13.5px;font-weight:bold;color:#000000;">
              <div style="display:flex;align-items:baseline;gap:6px;flex:1;min-width:0;">
                <span style="flex-shrink:0;">الإسم :</span>
                <span style="flex:1;border-bottom:1px dotted #4b5563;padding:0 6px 2px 6px;font-size:14px;color:#0f2b48;">${escapeHtml(item.student.name)}</span>
              </div>
              <div style="flex-shrink:0;display:flex;align-items:baseline;gap:6px;">
                <span>الصف:</span>
                <span style="color:#0f2b48;">${escapeHtml(schoolClass.name)}</span>
              </div>
            </div>

            <div style="display:flex;flex-direction:row;align-items:stretch;gap:12px;width:100%;direction:rtl;box-sizing:border-box;">
              <div style="flex:1 1 0%;min-width:0;display:flex;flex-direction:column;">
                <div style="position:relative;width:100%;">
                  <div style="position:absolute;top:36px;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;z-index:0;">
                    <img src="${escapeHtml(logoUrl)}" alt="" style="width:285px;height:285px;object-fit:contain;opacity:0.14;" />
                  </div>
                  <table style="position:relative;z-index:1;width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed;font-size:${rowFontSize};border:2px solid #000000;border-top-left-radius:10px;border-top-right-radius:10px;box-sizing:border-box;">
                    <thead>
                      <tr style="background:#bfc3c9;color:#000000;">
                        <th style="width:38%;padding:8px 6px;font-weight:bold;text-align:center;vertical-align:middle;background:#bfc3c9;border-top-right-radius:8px;border-left:1.5px solid #000000;border-bottom:2px solid #000000;box-sizing:border-box;">المادة</th>
                        <th style="width:21%;padding:8px 4px;font-weight:bold;text-align:center;vertical-align:middle;background:#bfc3c9;border-left:1.5px solid #000000;border-bottom:2px solid #000000;box-sizing:border-box;">الدرجة القصوى</th>
                        <th style="width:20%;padding:8px 4px;font-weight:bold;text-align:center;vertical-align:middle;background:#bfc3c9;border-left:1.5px solid #000000;border-bottom:2px solid #000000;box-sizing:border-box;">درجة النجاح</th>
                        <th style="width:21%;padding:8px 4px;font-weight:bold;text-align:center;vertical-align:middle;background:#bfc3c9;border-top-left-radius:8px;border-bottom:2px solid #000000;box-sizing:border-box;">درجة الطالب</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${rowsHtml}
                    </tbody>
                  </table>
                </div>

                <table style="width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed;font-size:13.5px;border:2px solid #000000;margin-top:20px;box-sizing:border-box;">
                  <tbody>
                    <tr style="font-weight:bold;color:#000000;">
                      <th style="width:38%;padding:9px 6px;text-align:center;vertical-align:middle;background:#c0c4ca;border-left:1.5px solid #000000;box-sizing:border-box;">المجموع</th>
                      <td style="width:21%;padding:9px 6px;text-align:center;vertical-align:middle;background:#ffffff;border-left:1.5px solid #000000;box-sizing:border-box;">${escapeHtml(item.max)}</td>
                      <td style="width:20%;padding:9px 6px;text-align:center;vertical-align:middle;background:#ffffff;border-left:1.5px solid #000000;box-sizing:border-box;">${escapeHtml(totalPass)}</td>
                      <td style="width:21%;padding:9px 6px;text-align:center;vertical-align:middle;background:#ffffff;box-sizing:border-box;">${escapeHtml(item.sum)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div style="flex:0 0 185px;width:185px;min-width:0;display:flex;flex-direction:column;gap:14px;padding-top:8px;">
                <div style="display:flex;flex-direction:column;gap:10px;background:#f1f2f4;border-radius:20px;padding:20px 11px;">
                  ${metricStrip('الترتيب :', item.rank !== null ? String(item.rank) : '—')}
                  ${metricStrip('النسبة :', item.complete ? `${item.ratio.toFixed(1)}%` : '—')}
                  ${metricStrip('التقدير :', item.gradeLabel)}
                  ${metricStrip('النتيجة :', item.statusLabel, statusTone)}
                </div>

                <div style="flex:1;display:flex;flex-direction:column;background:#f1f2f4;border-radius:20px;padding:16px 14px 18px 14px;min-height:190px;">
                  <div style="text-align:center;font-size:12.5px;font-weight:bold;color:#000000;margin-bottom:10px;">الملاحظات</div>
                  ${notesHtml}
                </div>
              </div>
            </div>
          </div>

          <div style="padding-top:16px;padding-bottom:4px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:24px;padding:0 12px;font-size:13.5px;font-weight:bold;color:#000000;">
              <div style="display:flex;align-items:center;gap:10px;flex:1;">
                <span style="display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:50%;background:#12293e;color:#ffffff;flex-shrink:0;">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
                  </svg>
                </span>
                <span style="flex-shrink:0;">مرشد الصف :</span>
                <span style="flex:1;border-bottom:1px dotted #1f2937;padding-bottom:2px;text-align:center;font-size:12.5px;color:#0f2b48;">${guideName ? escapeHtml(guideName) : '&nbsp;'}</span>
              </div>

              <div style="display:flex;align-items:center;gap:10px;flex:1;">
                <span style="display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:50%;background:#12293e;color:#ffffff;flex-shrink:0;">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <rect width="20" height="14" x="2" y="7" rx="2" />
                    <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
                  </svg>
                </span>
                <span style="flex-shrink:0;">المدير :</span>
                <span style="flex:1;border-bottom:1px dotted #1f2937;padding-bottom:2px;text-align:center;">&nbsp;</span>
              </div>
            </div>
            <div style="text-align:center;font-size:10.5px;font-weight:600;color:#475569;margin-top:10px;">
              تاريخ اعتماد النتيجة : ${escapeHtml(approvalDateText)}
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  const page2 = `
    <div class="pdf-page" style="width:794px;height:1122px;padding:20px;background:#ffffff;color:#111111;font-family:Tahoma,Arial,sans-serif;direction:rtl;box-sizing:border-box;">
      <div style="width:100%;height:100%;border:3px solid #111111;padding:28px 34px 24px 34px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;position:relative;background:#ffffff;">
        <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:0;">
          <img src="${escapeHtml(logoUrl)}" alt="" style="width:440px;height:440px;object-fit:contain;opacity:0.11;" />
        </div>

        <div style="position:relative;z-index:1;text-align:center;line-height:1.6;color:#111111;padding-top:12px;">
          <div style="font-size:15px;font-weight:bold;">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>
          <div style="font-size:13px;font-weight:600;margin-top:2px;">${escapeHtml(header.ministryLine)}</div>
          <div style="font-size:13px;font-weight:600;">${escapeHtml(header.localityLine)}</div>
          <div style="font-size:13px;font-weight:600;">${escapeHtml(header.officeLine)}</div>
          <div style="margin-top:6px;">
            <span style="display:inline-block;font-size:18px;font-weight:800;color:#000000;border-bottom:2px solid #000000;padding:0 8px 2px 8px;">${escapeHtml(header.schoolName)}</span>
          </div>
        </div>

        <div style="position:relative;z-index:1;margin:auto 0;padding:32px 0;text-align:right;">
          <div style="margin-bottom:28px;">
            <span style="display:inline-block;font-size:21px;font-weight:800;color:#000000;border-bottom:2px solid #000000;padding-bottom:2px;">إرشادات عامة:-</span>
          </div>

          <div style="margin-bottom:32px;font-size:15px;line-height:2.2;color:#111111;">
            <div style="font-weight:800;font-size:16px;color:#000000;margin-bottom:8px;">السيد ولي الأمر :</div>
            <div style="padding-right:16px;font-weight:500;">
              <div style="margin-bottom:8px;">* حضوركم للمدرسة يشرفنا وتعاونكم معنا زادنا لتحقيق خططنا وبرامجنا.</div>
              <div>* تربية وتعليم الأبناء مشروع استثماري مستقبلي.</div>
            </div>
          </div>

          <div style="font-size:15px;line-height:2.25;color:#111111;">
            <div style="font-weight:800;font-size:16px;color:#000000;margin-bottom:8px;">أيها التلميذ :</div>
            <ul style="padding-right:24px;margin:0;list-style:disc;font-weight:500;">
              <li style="margin-bottom:10px;">حافظ على أداء الصلوات في مواعيدها.</li>
              <li style="margin-bottom:10px;">احترم معلميك وتعاون معهم لمصلحتك ومصلحة أسرتك والمجتمع والوطن.</li>
              <li style="margin-bottom:10px;">اظهر بالمظهر المشرف وتحلى بالسلوك القويم داخل وخارج المدرسة.</li>
              <li style="margin-bottom:10px;">ساعد أسرتك في ما تطلبه من أعمال.</li>
              <li>اجتهد في استذكار دروسك اليومية لتحقيق النجاح والتفوق.</li>
            </ul>
          </div>
        </div>

        <div style="position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding-bottom:8px;">
          <img src="${escapeHtml(logoUrl)}" alt="شعار المدرسة" style="width:116px;height:116px;object-fit:contain;margin-bottom:6px;" />
          <div style="font-size:16px;font-weight:800;color:#000000;">${escapeHtml(yearLabel)}</div>
          <div style="font-size:11.5px;font-weight:600;color:#475569;margin-top:4px;">
            تاريخ اعتماد النتيجة : ${escapeHtml(approvalDateText)}
          </div>
        </div>
      </div>
    </div>
  `;

  return [page1, page2];
}

function buildClassSheetHtml(
  schoolClass: SchoolClass,
  subjects: Subject[],
  summary: ClassTermSummary,
  term: TermKey,
  settings: SchoolSettings,
  guideName?: string,
): string {
  const header = resolveHeaderForClass(settings, schoolClass);
  const termLabel = termDisplayName(term);
  const rankedResults = [...summary.results].sort((a, b) => {
    if (a.rank !== null && b.rank !== null) return a.rank - b.rank;
    if (a.rank !== null) return -1;
    if (b.rank !== null) return 1;
    return a.listIndex - b.listIndex;
  });

  const subjectHeaders = subjects
    .map((s) => `<th style="border:1px solid #94a3b8;padding:6px 5px;">${escapeHtml(s.name)}</th>`)
    .join('');

  const studentRows = rankedResults
    .map(
      (item) => `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:6px 5px;font-weight:600;">${item.rank !== null ? escapeHtml(item.rank) : '—'}</td>
        <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-weight:600;">${escapeHtml(item.student.name)}</td>
        ${item.rows
          .map(
            (r) =>
              `<td style="border:1px solid #cbd5e1;padding:6px 5px;">${r.score !== null ? escapeHtml(r.score) : '—'}</td>`,
          )
          .join('')}
        <td style="border:1px solid #cbd5e1;padding:6px 5px;">${escapeHtml(item.sum)}/${escapeHtml(item.max)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px 5px;">${item.complete ? escapeHtml(`${item.ratio.toFixed(1)}%`) : 'غير مكتمل'}</td>
        <td style="border:1px solid #cbd5e1;padding:6px 5px;">${escapeHtml(item.gradeLabel)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px 5px;">${escapeHtml(item.statusLabel)}</td>
      </tr>
    `,
    )
    .join('');

  const avgRows = summary.subjectAverages
    .map(
      (avg) => `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:5px 8px;text-align:right;">${escapeHtml(avg.subjectName)}</td>
        <td style="border:1px solid #cbd5e1;padding:5px 8px;">${avg.average !== null ? escapeHtml(avg.average.toFixed(2)) : '—'}</td>
        <td style="border:1px solid #cbd5e1;padding:5px 8px;">${escapeHtml(avg.max)}</td>
        <td style="border:1px solid #cbd5e1;padding:5px 8px;">${avg.averageRatio !== null ? escapeHtml(`${avg.averageRatio.toFixed(1)}%`) : '—'}</td>
        <td style="border:1px solid #cbd5e1;padding:5px 8px;">${escapeHtml(`${avg.gradedCount} من ${avg.totalStudents}`)}</td>
      </tr>
    `,
    )
    .join('');

  return `
    <div class="pdf-page" style="width:794px;padding:30px 32px;background:#ffffff;color:#111827;font-family:Tahoma,Arial,sans-serif;direction:rtl;box-sizing:border-box;">
      <div style="text-align:center;line-height:1.7;border-bottom:2px solid #1e293b;padding-bottom:10px;margin-bottom:12px;">
        <div style="font-size:14px;font-weight:bold;">بسم الله الرحمن الرحيم</div>
        <div style="font-size:12px;">${escapeHtml(header.ministryLine)}</div>
        <div style="font-size:12px;">${escapeHtml(header.localityLine)} — ${escapeHtml(header.officeLine)}</div>
        <div style="font-size:18px;font-weight:bold;color:#173f7b;margin-top:2px;">${escapeHtml(header.schoolName)}</div>
        <div style="font-size:13px;font-weight:bold;">كشف نتائج ${escapeHtml(termLabel)}</div>
      </div>

      <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:600;margin-bottom:10px;">
        <span>الصف: ${escapeHtml(schoolClass.name)}</span>
        <span>العام الدراسي: ${escapeHtml(settings.academicYear)}</span>
        <span>عدد الطلاب: ${escapeHtml(summary.totalStudents)}</span>
      </div>

      <table style="width:100%;border-collapse:collapse;text-align:center;font-size:11px;margin-bottom:16px;">
        <thead>
          <tr style="background:#f1f5f9;color:#173f7b;">
            <th style="border:1px solid #94a3b8;padding:6px 5px;">الترتيب</th>
            <th style="border:1px solid #94a3b8;padding:6px 8px;text-align:right;">اسم الطالب</th>
            ${subjectHeaders}
            <th style="border:1px solid #94a3b8;padding:6px 5px;">المجموع</th>
            <th style="border:1px solid #94a3b8;padding:6px 5px;">النسبة</th>
            <th style="border:1px solid #94a3b8;padding:6px 5px;">التقدير</th>
            <th style="border:1px solid #94a3b8;padding:6px 5px;">النتيجة</th>
          </tr>
        </thead>
        <tbody>
          ${studentRows}
        </tbody>
      </table>

      <div style="font-size:12px;font-weight:bold;margin-bottom:6px;">
        عائد التحصيل لكل مادة (المتوسط الفعلي للطلاب المرصودة درجاتهم):
      </div>
      <table style="width:100%;border-collapse:collapse;text-align:center;font-size:11px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="border:1px solid #cbd5e1;padding:6px 8px;">المادة</th>
            <th style="border:1px solid #cbd5e1;padding:6px 8px;">المتوسط</th>
            <th style="border:1px solid #cbd5e1;padding:6px 8px;">الدرجة الكاملة</th>
            <th style="border:1px solid #cbd5e1;padding:6px 8px;">نسبة التحصيل</th>
            <th style="border:1px solid #cbd5e1;padding:6px 8px;">المرصودون</th>
          </tr>
        </thead>
        <tbody>
          ${avgRows}
        </tbody>
      </table>

      <div style="display:flex;justify-content:space-between;font-size:12px;margin-top:26px;">
        <span>${guideName ? `مرشد الصف (${escapeHtml(guideName)}): ........................` : 'توقيع مرشد الصف: ........................'}</span>
        <span>اعتماد مدير المدرسة: ........................</span>
      </div>
    </div>
  `;
}

async function renderHtmlPagesToPdf(pagesHtml: string[], filename: string): Promise<void> {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '820px';
  iframe.style.height = '1200px';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument;
    if (!iframeDoc) {
      throw new Error('تعذر تهيئة مستند PDF.');
    }

    iframeDoc.open();
    iframeDoc.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>body{margin:0;padding:0;background:#ffffff;color:#111827;font-family:Tahoma,Arial,sans-serif;}</style></head><body></body></html>`);
    iframeDoc.close();

    if (iframeDoc.fonts?.ready) {
      await iframeDoc.fonts.ready;
    }

    const pdf = new jsPDF('p', 'mm', 'a4');
    const pageWidthMm = 210;
    const pageHeightMm = 297;
    let firstPdfPage = true;

    for (const pageHtml of pagesHtml) {
      iframeDoc.body.innerHTML = pageHtml;
      const pageEl = iframeDoc.body.firstElementChild as HTMLElement | null;
      if (!pageEl) continue;

      const imgs = Array.from(pageEl.querySelectorAll('img'));
      await Promise.all(
        imgs.map(
          (img) =>
            new Promise<void>((resolve) => {
              if (img.complete) return resolve();
              img.onload = () => resolve();
              img.onerror = () => resolve();
            }),
        ),
      );

      const canvas = await html2canvas(pageEl, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
      });

      const totalHeightMm = (canvas.height * pageWidthMm) / canvas.width;

      if (totalHeightMm <= pageHeightMm + 1) {
        if (!firstPdfPage) pdf.addPage();
        firstPdfPage = false;
        pdf.addImage(
          canvas.toDataURL('image/jpeg', 0.94),
          'JPEG',
          0,
          0,
          pageWidthMm,
          Math.min(pageHeightMm, totalHeightMm),
        );
      } else {
        // Multi-page vertical slice so tall class tables never get squashed onto 1 page
        const sliceHeightPx = Math.floor((canvas.width * pageHeightMm) / pageWidthMm);
        let offsetY = 0;
        while (offsetY < canvas.height) {
          const chunkPx = Math.min(sliceHeightPx, canvas.height - offsetY);
          const sliceCanvas = document.createElement('canvas');
          sliceCanvas.width = canvas.width;
          sliceCanvas.height = chunkPx;
          const ctx = sliceCanvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
            ctx.drawImage(canvas, 0, offsetY, canvas.width, chunkPx, 0, 0, canvas.width, chunkPx);
          }
          if (!firstPdfPage) pdf.addPage();
          firstPdfPage = false;
          const chunkHeightMm = (chunkPx * pageWidthMm) / canvas.width;
          pdf.addImage(
            sliceCanvas.toDataURL('image/jpeg', 0.94),
            'JPEG',
            0,
            0,
            pageWidthMm,
            chunkHeightMm,
          );
          offsetY += chunkPx;
        }
      }
    }

    pdf.save(filename);
  } finally {
    iframe.remove();
  }
}

export async function exportStudentCertificatePdf(
  item: ComputedStudentResult,
  schoolClass: SchoolClass,
  term: TermKey,
  settings: SchoolSettings,
  guideName?: string,
  termLock?: TermLock | null,
): Promise<void> {
  const safeStudent = item.student.name.replace(/[/\\?*[\]:]/g, '-');
  const pages = buildStudentCertificatePagesHtml(
    item,
    schoolClass,
    term,
    settings,
    guideName,
    termLock,
  );
  await renderHtmlPagesToPdf(pages, `نتيجة_${safeStudent}_${term}.pdf`);
}

export async function exportAllCertificatesPdf(
  results: ComputedStudentResult[],
  schoolClass: SchoolClass,
  term: TermKey,
  settings: SchoolSettings,
  guideName?: string,
  termLock?: TermLock | null,
): Promise<void> {
  const pages = results.flatMap((item) =>
    buildStudentCertificatePagesHtml(item, schoolClass, term, settings, guideName, termLock),
  );
  const safeClass = schoolClass.name.replace(/[/\\?*[\]:]/g, '-');
  await renderHtmlPagesToPdf(pages, `شهادات_${safeClass}_${term}.pdf`);
}

export async function exportClassSheetPdf(
  schoolClass: SchoolClass,
  subjects: Subject[],
  summary: ClassTermSummary,
  term: TermKey,
  settings: SchoolSettings,
  guideName?: string,
): Promise<void> {
  const safeClass = schoolClass.name.replace(/[/\\?*[\]:]/g, '-');
  const html = buildClassSheetHtml(schoolClass, subjects, summary, term, settings, guideName);
  await renderHtmlPagesToPdf([html], `كشف_${safeClass}_${term}.pdf`);
}
