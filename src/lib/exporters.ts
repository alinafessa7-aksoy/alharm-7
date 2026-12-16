import {
  MAX_LENGTHS,
  PATTERNS,
  type ClassTermSummary,
  type SchoolBackupPayload,
  type SchoolClass,
  type SchoolSettings,
  type Subject,
  type TermKey,
} from '../types/school';
import { resolveHeaderForClass, termDisplayName } from './grading';

function xmlEsc(value: string | number): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/**
 * Generates an RTL-native Excel SpreadsheetML (.xls) Blob with zero third-party CVEs.
 */
export function buildClassResultsExcelBlob(
  schoolClass: SchoolClass,
  subjects: Subject[],
  summary: ClassTermSummary,
  term: TermKey,
  settings: SchoolSettings,
): { blob: Blob; filename: string } {
  const termName = termDisplayName(term);
  const header = resolveHeaderForClass(settings, schoolClass);
  const safeClassName = schoolClass.name.replace(/[/\\?*[\]:]/g, '-');

  const headerCells = [
    'الترتيب',
    'اسم الطالب',
    ...subjects.map((s) => `${s.name} (${term === 'first' ? s.maxFirst : s.maxLast})`),
    'المجموع',
    'الدرجة الكاملة',
    'النسبة المئوية',
    'التقدير',
    'النتيجة',
    'ملاحظات مرشد الصف',
  ];

  const sortedResults = [...summary.results].sort((a, b) => {
    if (a.rank !== null && b.rank !== null) return a.rank - b.rank;
    if (a.rank !== null) return -1;
    if (b.rank !== null) return 1;
    return a.listIndex - b.listIndex;
  });

  const rowsXml = sortedResults
    .map((item) => {
      const cells = [
        `<Cell ss:StyleID="CellNum"><Data ss:Type="${item.rank !== null ? 'Number' : 'String'}">${xmlEsc(item.rank ?? '—')}</Data></Cell>`,
        `<Cell ss:StyleID="CellText"><Data ss:Type="String">${xmlEsc(item.student.name)}</Data></Cell>`,
        ...item.rows.map((r) =>
          r.score !== null
            ? `<Cell ss:StyleID="CellNum"><Data ss:Type="Number">${r.score}</Data></Cell>`
            : `<Cell ss:StyleID="CellNum"><Data ss:Type="String">—</Data></Cell>`,
        ),
        `<Cell ss:StyleID="CellNum"><Data ss:Type="Number">${item.sum}</Data></Cell>`,
        `<Cell ss:StyleID="CellNum"><Data ss:Type="Number">${item.max}</Data></Cell>`,
        `<Cell ss:StyleID="CellNum"><Data ss:Type="String">${xmlEsc(item.complete ? `${item.ratio.toFixed(1)}%` : 'غير مكتمل')}</Data></Cell>`,
        `<Cell ss:StyleID="CellCenter"><Data ss:Type="String">${xmlEsc(item.gradeLabel)}</Data></Cell>`,
        `<Cell ss:StyleID="CellCenter"><Data ss:Type="String">${xmlEsc(item.statusLabel)}</Data></Cell>`,
        `<Cell ss:StyleID="CellText"><Data ss:Type="String">${xmlEsc(item.notes || '')}</Data></Cell>`,
      ];
      return `<Row>${cells.join('')}</Row>`;
    })
    .join('\n');

  const avgRowsXml = summary.subjectAverages
    .map(
      (avg) => `<Row>
        <Cell ss:StyleID="CellText"><Data ss:Type="String">${xmlEsc(avg.subjectName)}</Data></Cell>
        <Cell ss:StyleID="CellNum"><Data ss:Type="String">${xmlEsc(avg.average !== null ? avg.average.toFixed(2) : '—')}</Data></Cell>
        <Cell ss:StyleID="CellNum"><Data ss:Type="Number">${avg.max}</Data></Cell>
        <Cell ss:StyleID="CellNum"><Data ss:Type="String">${xmlEsc(avg.averageRatio !== null ? `${avg.averageRatio.toFixed(1)}%` : '—')}</Data></Cell>
        <Cell ss:StyleID="CellNum"><Data ss:Type="String">${xmlEsc(`${avg.gradedCount} من ${avg.totalStudents}`)}</Data></Cell>
      </Row>`,
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:x="urn:schemas-microsoft-com:office:excel">
  <Styles>
    <Style ss:ID="Title">
      <Font ss:Bold="1" ss:Size="13" ss:Color="#173F7B"/>
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
    </Style>
    <Style ss:ID="Header">
      <Font ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#173F7B" ss:Pattern="Solid"/>
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
      </Borders>
    </Style>
    <Style ss:ID="CellText">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="CellCenter">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="CellNum">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
  </Styles>
  <Worksheet ss:Name="${xmlEsc(safeClassName.slice(0, 28))}" ss:RightToLeft="1">
    <Table>
      <Row>
        <Cell ss:MergeAcross="${Math.max(headerCells.length - 1, 1)}" ss:StyleID="Title">
          <Data ss:Type="String">${xmlEsc(`${header.schoolName} — ${schoolClass.name} — ${termName} (${settings.academicYear})`)}</Data>
        </Cell>
      </Row>
      <Row>
        ${headerCells.map((h) => `<Cell ss:StyleID="Header"><Data ss:Type="String">${xmlEsc(h)}</Data></Cell>`).join('')}
      </Row>
      ${rowsXml}
    </Table>
  </Worksheet>
  <Worksheet ss:Name="عائد التحصيل" ss:RightToLeft="1">
    <Table>
      <Row>
        <Cell ss:MergeAcross="4" ss:StyleID="Title">
          <Data ss:Type="String">${xmlEsc(`عائد التحصيل لكل مادة — ${schoolClass.name} — ${termName}`)}</Data>
        </Cell>
      </Row>
      <Row>
        <Cell ss:StyleID="Header"><Data ss:Type="String">المادة</Data></Cell>
        <Cell ss:StyleID="Header"><Data ss:Type="String">المتوسط الفعلي</Data></Cell>
        <Cell ss:StyleID="Header"><Data ss:Type="String">الدرجة الكاملة</Data></Cell>
        <Cell ss:StyleID="Header"><Data ss:Type="String">نسبة التحصيل</Data></Cell>
        <Cell ss:StyleID="Header"><Data ss:Type="String">عدد المرصودين</Data></Cell>
      </Row>
      ${avgRowsXml}
    </Table>
  </Worksheet>
</Workbook>`;

  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
  return { blob, filename: `نتائج_${safeClassName}_${term}.xls` };
}

export function exportClassResultsToExcel(
  schoolClass: SchoolClass,
  subjects: Subject[],
  summary: ClassTermSummary,
  term: TermKey,
  settings: SchoolSettings,
): void {
  const { blob, filename } = buildClassResultsExcelBlob(
    schoolClass,
    subjects,
    summary,
    term,
    settings,
  );
  downloadBlob(blob, filename);
}

function csvCell(value: string | number): string {
  let s = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s) && s !== '—') {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportClassResultsToCsv(
  schoolClass: SchoolClass,
  subjects: Subject[],
  summary: ClassTermSummary,
  term: TermKey,
): void {
  const safeClassName = schoolClass.name.replace(/[/\\?*[\]:]/g, '-');
  const headers = [
    'الترتيب',
    'اسم الطالب',
    ...subjects.map((s) => `${s.name} (${term === 'first' ? s.maxFirst : s.maxLast})`),
    'المجموع',
    'الدرجة الكاملة',
    'النسبة',
    'التقدير',
    'النتيجة',
    'ملاحظات المرشد',
  ];

  const lines: string[] = [headers.map(csvCell).join(',')];

  for (const item of summary.results) {
    lines.push(
      [
        item.rank ?? '—',
        item.student.name,
        ...item.rows.map((r) => (r.score !== null ? r.score : '—')),
        item.sum,
        item.max,
        item.complete ? `${item.ratio.toFixed(1)}%` : 'غير مكتمل',
        item.gradeLabel,
        item.statusLabel,
        item.notes || '',
      ]
        .map(csvCell)
        .join(','),
    );
  }

  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  downloadBlob(blob, `نتائج_${safeClassName}_${term}.csv`);
}

export function exportBackupJson(payload: SchoolBackupPayload): void {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  downloadBlob(blob, `haram_school_backup_${dateStamp}.json`);
}

export function validateBackupPayload(raw: unknown): { valid: true; data: SchoolBackupPayload } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'صيغة ملف النسخة الاحتياطية غير صالحة.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 2 && obj.version !== 3 && obj.version !== 4) {
    return { valid: false, error: 'إصدار النسخة الاحتياطية غير مدعوم.' };
  }
  const settings = obj.settings as Record<string, unknown> | undefined;
  if (
    !settings ||
    typeof settings !== 'object' ||
    Array.isArray(settings) ||
    typeof settings.schoolName !== 'string' ||
    typeof settings.academicYear !== 'string' ||
    !PATTERNS.ACADEMIC_YEAR.test(settings.academicYear) ||
    settings.schoolName.trim().length === 0 ||
    settings.schoolName.length > MAX_LENGTHS.SCHOOL_NAME
  ) {
    return { valid: false, error: 'بيانات إعدادات المدرسة داخل الملف غير مكتملة أو غير صالحة.' };
  }

  const optionalSettingChecks: Array<[unknown, number]> = [
    [settings.ministryLine, MAX_LENGTHS.MINISTRY_LINE],
    [settings.localityLine, MAX_LENGTHS.LOCALITY_LINE],
    [settings.officeLine, MAX_LENGTHS.OFFICE_LINE],
    [settings.middleSchoolName, MAX_LENGTHS.SCHOOL_NAME],
    [settings.middleOfficeLine, MAX_LENGTHS.OFFICE_LINE],
  ];
  for (const [val, maxLen] of optionalSettingChecks) {
    if (val !== undefined && (typeof val !== 'string' || val.length > maxLen)) {
      return { valid: false, error: 'أحد حقول ترويسة المدرسة داخل الملف غير صالح.' };
    }
  }

  if (!Array.isArray(obj.classes)) {
    return { valid: false, error: 'قائمة الصفوف مفقودة من الملف.' };
  }

  for (const cls of obj.classes) {
    if (!cls || typeof cls !== 'object' || Array.isArray(cls)) {
      return { valid: false, error: 'يوجد سجل صف تالف في الملف.' };
    }
    const c = cls as Record<string, unknown>;
    if (
      typeof c.id !== 'string' ||
      !PATTERNS.ID.test(c.id) ||
      c.id.length > MAX_LENGTHS.ID ||
      typeof c.name !== 'string' ||
      c.name.trim().length === 0 ||
      c.name.length > MAX_LENGTHS.CLASS_NAME ||
      (c.stage !== undefined && c.stage !== 'primary' && c.stage !== 'middle') ||
      (c.order !== undefined && (typeof c.order !== 'number' || !Number.isFinite(c.order) || c.order < 0 || c.order > 10000)) ||
      !Array.isArray(c.subjects) ||
      !Array.isArray(c.students) ||
      !Array.isArray(c.scores)
    ) {
      return { valid: false, error: `بيانات الصف "${String(c.name ?? '')}" غير صالحة.` };
    }

    for (const subj of c.subjects) {
      if (!subj || typeof subj !== 'object' || Array.isArray(subj)) {
        return { valid: false, error: `توجد مادة تالفة في صف ${c.name}.` };
      }
      const s = subj as Record<string, unknown>;
      if (
        typeof s.id !== 'string' ||
        !PATTERNS.ID.test(s.id) ||
        s.id.length > MAX_LENGTHS.ID ||
        typeof s.name !== 'string' ||
        s.name.trim().length === 0 ||
        s.name.length > MAX_LENGTHS.SUBJECT_NAME ||
        typeof s.maxFirst !== 'number' ||
        !Number.isFinite(s.maxFirst) ||
        s.maxFirst <= 0 ||
        s.maxFirst > 1000 ||
        typeof s.maxLast !== 'number' ||
        !Number.isFinite(s.maxLast) ||
        s.maxLast <= 0 ||
        s.maxLast > 1000 ||
        (s.order !== undefined && (typeof s.order !== 'number' || !Number.isFinite(s.order) || s.order < 0 || s.order > 10000))
      ) {
        return { valid: false, error: `توجد مادة غير صالحة في صف ${c.name}.` };
      }
    }

    for (const st of c.students) {
      if (!st || typeof st !== 'object' || Array.isArray(st)) {
        return { valid: false, error: `يوجد سجل طالب تالف في صف ${c.name}.` };
      }
      const student = st as Record<string, unknown>;
      if (
        typeof student.id !== 'string' ||
        !PATTERNS.ID.test(student.id) ||
        student.id.length > MAX_LENGTHS.ID ||
        typeof student.name !== 'string' ||
        student.name.trim().length === 0 ||
        student.name.length > MAX_LENGTHS.STUDENT_NAME ||
        (student.order !== undefined &&
          (typeof student.order !== 'number' || !Number.isFinite(student.order) || student.order < 0 || student.order > 10000))
      ) {
        return { valid: false, error: `يوجد اسم طالب غير صالح في صف ${c.name}.` };
      }
    }

    for (const score of c.scores) {
      if (!score || typeof score !== 'object' || Array.isArray(score)) {
        return { valid: false, error: `يوجد سجل درجات غير صالح في صف ${c.name}.` };
      }
      const sc = score as Record<string, unknown>;
      if (
        typeof sc.studentId !== 'string' ||
        !PATTERNS.ID.test(sc.studentId) ||
        sc.studentId.length > MAX_LENGTHS.ID ||
        (sc.term !== 'first' && sc.term !== 'last') ||
        !sc.values ||
        typeof sc.values !== 'object' ||
        Array.isArray(sc.values) ||
        (sc.notes !== undefined && (typeof sc.notes !== 'string' || sc.notes.length > MAX_LENGTHS.NOTES))
      ) {
        return { valid: false, error: `يوجد سجل درجات غير صالح في صف ${c.name}.` };
      }

      const entries = Object.entries(sc.values as Record<string, unknown>);
      if (entries.length > MAX_LENGTHS.SCORE_VALUES) {
        return { valid: false, error: `عدد الدرجات في أحد السجلات يتجاوز الحد المسموح في صف ${c.name}.` };
      }
      for (const [subjId, val] of entries) {
        if (
          !PATTERNS.ID.test(subjId) ||
          subjId.length > MAX_LENGTHS.ID ||
          typeof val !== 'number' ||
          !Number.isFinite(val) ||
          val < 0 ||
          val > 1000
        ) {
          return { valid: false, error: `توجد درجة غير صالحة في صف ${c.name}.` };
        }
      }
    }
  }

  if (obj.staffAccounts !== undefined) {
    if (!Array.isArray(obj.staffAccounts)) {
      return { valid: false, error: 'قائمة حسابات الوكلاء والمرشدين غير صالحة.' };
    }
    for (const acc of obj.staffAccounts) {
      if (!acc || typeof acc !== 'object' || Array.isArray(acc)) {
        return { valid: false, error: 'يوجد سجل وكيل أو مرشد غير صالح في الملف.' };
      }
      const item = acc as Record<string, unknown>;
      if (
        typeof item.id !== 'string' ||
        !PATTERNS.ID.test(item.id) ||
        item.id.length > MAX_LENGTHS.ID ||
        typeof item.username !== 'string' ||
        item.username.trim().length === 0 ||
        item.username.length > MAX_LENGTHS.USERNAME ||
        typeof item.displayName !== 'string' ||
        item.displayName.trim().length === 0 ||
        item.displayName.length > MAX_LENGTHS.DISPLAY_NAME ||
        (item.role !== 'deputy' && item.role !== 'guide' && item.role !== 'teacher') ||
        typeof item.currentCredHash !== 'string' ||
        !PATTERNS.SHA256.test(item.currentCredHash) ||
        !Array.isArray(item.assignedClassIds) ||
        item.assignedClassIds.length > MAX_LENGTHS.ASSIGNED_CLASSES ||
        !item.assignedClassIds.every((cid) => typeof cid === 'string' && PATTERNS.ID.test(cid) && cid.length <= MAX_LENGTHS.ID)
      ) {
        return { valid: false, error: 'يوجد سجل موظف غير صالح في الملف.' };
      }

      if (item.assignedSubjectIdsByClass !== undefined) {
        if (
          !item.assignedSubjectIdsByClass ||
          typeof item.assignedSubjectIdsByClass !== 'object' ||
          Array.isArray(item.assignedSubjectIdsByClass)
        ) {
          return { valid: false, error: 'توزيع المواد لأحد المعلمين غير صالح في الملف.' };
        }
        const mapEntries = Object.entries(item.assignedSubjectIdsByClass as Record<string, unknown>);
        if (mapEntries.length > MAX_LENGTHS.ASSIGNED_CLASSES) {
          return { valid: false, error: 'عدد الصفوف المسندة لأحد المعلمين يتجاوز الحد المسموح.' };
        }
        for (const [cid, subIds] of mapEntries) {
          if (
            !PATTERNS.ID.test(cid) ||
            cid.length > MAX_LENGTHS.ID ||
            !Array.isArray(subIds) ||
            subIds.length > 50 ||
            !subIds.every((sid) => typeof sid === 'string' && PATTERNS.ID.test(sid) && sid.length <= MAX_LENGTHS.ID)
          ) {
            return { valid: false, error: 'توزيع المواد لأحد المعلمين غير صالح في الملف.' };
          }
        }
      } else if (item.role === 'teacher') {
        return { valid: false, error: 'سجل معلم المادة يفتقد توزيع المواد الدراسية في الملف.' };
      }
    }
  }

  return { valid: true, data: obj as unknown as SchoolBackupPayload };
}
