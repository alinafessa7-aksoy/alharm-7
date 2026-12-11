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

function buildStudentCertificateHtml(
  item: ComputedStudentResult,
  schoolClass: SchoolClass,
  term: TermKey,
  settings: SchoolSettings,
  guideName?: string,
): string {
  const header = resolveHeaderForClass(settings, schoolClass);
  const termLabel = termDisplayName(term);
  const totalPass = item.rows.reduce((acc, r) => acc + r.passMark, 0);
  const logoUrl = `${window.location.origin}/school-logo.png`;

  const rowsHtml = item.rows
    .map(
      (r) => `
      <tr>
        <td style="border:1px solid #c6ad72;padding:8px 10px;font-weight:600;text-align:right;">${escapeHtml(r.subjectName)}</td>
        <td style="border:1px solid #c6ad72;padding:8px 10px;">${escapeHtml(r.max)}</td>
        <td style="border:1px solid #c6ad72;padding:8px 10px;">${escapeHtml(r.passMark)}</td>
        <td style="border:1px solid #c6ad72;padding:8px 10px;font-weight:bold;">${r.score !== null ? escapeHtml(r.score) : '—'}</td>
      </tr>
    `,
    )
    .join('');

  const notesHtml = item.notes
    ? `<div style="border:1px solid #cbd5e1;border-radius:6px;padding:8px;min-height:56px;font-size:12px;line-height:1.7;">${escapeHtml(item.notes)}</div>`
    : `<div style="height:28px;border-bottom:1px dotted #64748b;"></div><div style="height:28px;border-bottom:1px dotted #64748b;"></div>`;

  return `
    <div class="pdf-page" style="width:794px;padding:34px 38px;background:#ffffff;color:#111827;font-family:Tahoma,Arial,sans-serif;direction:rtl;box-sizing:border-box;">
      <div style="direction:ltr;display:grid;grid-template-columns:148px 1fr;gap:14px;align-items:center;border-bottom:4px double #b38b24;padding-bottom:12px;margin-bottom:12px;">
        <img src="${escapeHtml(logoUrl)}" alt="شعار المدرسة" style="width:140px;height:140px;object-fit:contain;" />
        <div style="direction:rtl;text-align:center;font-weight:bold;line-height:1.7;">
          <div style="font-size:14px;">بسم الله الرحمن الرحيم</div>
          <div style="font-size:12px;">${escapeHtml(header.ministryLine)}</div>
          <div style="font-size:12px;">${escapeHtml(header.localityLine)}</div>
          <div style="font-size:12px;">${escapeHtml(header.officeLine)}</div>
          <div style="font-size:18px;color:#173f7b;margin-top:2px;">${escapeHtml(header.schoolName)}</div>
          <div style="font-size:14px;">نتيجة ${escapeHtml(termLabel)}</div>
        </div>
      </div>

      <div style="text-align:center;font-size:13px;font-weight:600;margin:8px 0;">
        الصف: ${escapeHtml(schoolClass.name)} &nbsp;|&nbsp; العام الدراسي: ${escapeHtml(settings.academicYear)} &nbsp;|&nbsp; ${escapeHtml(termLabel)}
      </div>

      <div style="direction:ltr;display:flex;align-items:center;justify-content:space-between;gap:16px;margin:16px 0;min-height:108px;">
        <div style="width:108px;height:108px;flex:0 0 108px;border:4px double #b38b24;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;background:#fffbf0;color:#173f7b;">
          <strong style="font-size:24px;line-height:1.1;">${item.rank !== null ? escapeHtml(item.rank) : '—'}</strong>
          <span style="font-size:11px;font-weight:bold;margin-top:3px;">الترتيب</span>
          <span style="font-size:14px;font-weight:bold;color:#8a6816;margin-top:2px;">${item.complete ? escapeHtml(`${item.ratio.toFixed(1)}%`) : '—'}</span>
          <span style="font-size:10px;">النسبة</span>
        </div>
        <div style="flex:1;direction:rtl;text-align:right;font-size:19px;font-weight:bold;padding:10px 14px;border-bottom:2px solid #b38b24;">
          اسم الطالب: ${escapeHtml(item.student.name)}
        </div>
      </div>

      <div style="width:90%;margin:16px auto;border:4px double #b38b24;border-radius:12px;padding:5px;background:#fffdf7;">
        <table style="width:100%;border-collapse:collapse;text-align:center;font-size:13px;border:2px solid #173f7b;">
          <thead>
            <tr style="background:#edf2f8;color:#173f7b;">
              <th style="border:1px solid #c6ad72;padding:9px;">المادة</th>
              <th style="border:1px solid #c6ad72;padding:9px;">الدرجة الكاملة</th>
              <th style="border:1px solid #c6ad72;padding:9px;">درجة النجاح</th>
              <th style="border:1px solid #c6ad72;padding:9px;">درجة الطالب</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr style="background:#e7edf7;color:#132f5c;font-weight:bold;">
              <th style="border:1px solid #c6ad72;padding:9px;">المجموع</th>
              <th style="border:1px solid #c6ad72;padding:9px;">${escapeHtml(item.max)}</th>
              <th style="border:1px solid #c6ad72;padding:9px;">${escapeHtml(totalPass)}</th>
              <th style="border:1px solid #c6ad72;padding:9px;">${escapeHtml(item.sum)}</th>
            </tr>
            <tr style="background:#fbf8ef;font-weight:bold;font-size:12px;">
              <td style="border:1px solid #c6ad72;padding:8px;">التقدير العام</td>
              <td style="border:1px solid #c6ad72;padding:8px;">${escapeHtml(item.gradeLabel)}</td>
              <td style="border:1px solid #c6ad72;padding:8px;">النتيجة النهائية</td>
              <td style="border:1px solid #c6ad72;padding:8px;">${escapeHtml(item.statusLabel)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div style="direction:ltr;display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:24px;align-items:start;">
        <div style="direction:rtl;text-align:right;font-size:12px;">
          <div style="font-weight:bold;margin-bottom:4px;">ملاحظات مرشد الصف:</div>
          ${notesHtml}
        </div>
        <div style="direction:rtl;text-align:center;font-size:12px;line-height:2.1;">
          ${guideName ? `<div>مرشد الصف: ${escapeHtml(guideName)}</div>` : ''}
          <div>توقيع مرشد الصف: ........................</div>
          <div style="margin-top:16px;">توقيع مدير المدرسة: ........................</div>
        </div>
      </div>
    </div>
  `;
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
): Promise<void> {
  const safeStudent = item.student.name.replace(/[/\\?*[\]:]/g, '-');
  const html = buildStudentCertificateHtml(item, schoolClass, term, settings, guideName);
  await renderHtmlPagesToPdf([html], `نتيجة_${safeStudent}_${term}.pdf`);
}

export async function exportAllCertificatesPdf(
  results: ComputedStudentResult[],
  schoolClass: SchoolClass,
  term: TermKey,
  settings: SchoolSettings,
  guideName?: string,
): Promise<void> {
  const pages = results.map((item) =>
    buildStudentCertificateHtml(item, schoolClass, term, settings, guideName),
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
