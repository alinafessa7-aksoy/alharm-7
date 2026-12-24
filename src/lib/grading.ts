import {
  DEFAULT_SCHOOL_SETTINGS,
  type ClassTermSummary,
  type ComputedStudentResult,
  type SchoolClass,
  type SchoolSettings,
  type SchoolStage,
  type ScoreRecord,
  type Student,
  type Subject,
  type SubjectAverageStats,
  type SubjectScoreRow,
  type TermKey,
} from '../types/school';

export function normalizeArabicText(value: string): string {
  return String(value ?? '')
    .replace(/[\u064B-\u065F\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function compareArabicNames(a: string, b: string): number {
  const normA = normalizeArabicText(a);
  const normB = normalizeArabicText(b);
  return normA.localeCompare(normB, 'ar') || String(a).localeCompare(String(b), 'ar');
}

export function sortByAcademicRank(a: ComputedStudentResult, b: ComputedStudentResult): number {
  if (a.rank !== null && b.rank !== null && a.rank !== b.rank) return a.rank - b.rank;
  if (a.rank !== null && b.rank === null) return -1;
  if (a.rank === null && b.rank !== null) return 1;
  if (a.rank !== null && b.rank !== null && b.ratio !== a.ratio) return b.ratio - a.ratio;
  return compareArabicNames(a.student.name, b.student.name);
}

export function termDisplayName(term: TermKey): string {
  return term === 'first' ? 'الفترة الأولى' : 'الفترة الأخيرة';
}

export function stageDisplayName(stage?: SchoolStage): string {
  return stage === 'middle' ? 'المرحلة المتوسطة' : 'المرحلة الابتدائية';
}

export function resolveHeaderForClass(
  settings: SchoolSettings,
  schoolClass?: SchoolClass | null,
): {
  schoolName: string;
  ministryLine: string;
  localityLine: string;
  officeLine: string;
  stageLabel: string;
} {
  const isMiddle = schoolClass?.stage === 'middle';
  return {
    schoolName: isMiddle
      ? settings.middleSchoolName?.trim() || DEFAULT_SCHOOL_SETTINGS.middleSchoolName!
      : settings.schoolName,
    ministryLine: settings.ministryLine,
    localityLine: settings.localityLine,
    officeLine: isMiddle
      ? settings.middleOfficeLine?.trim() || DEFAULT_SCHOOL_SETTINGS.middleOfficeLine!
      : settings.officeLine,
    stageLabel: stageDisplayName(schoolClass?.stage),
  };
}

export function subjectMaxForTerm(subject: Subject, term: TermKey): number {
  return term === 'first' ? subject.maxFirst : subject.maxLast;
}

export function subjectPassMark(max: number): number {
  return Math.ceil(max * 0.5);
}

export function gradeLabelFromRatio(ratio: number): string {
  if (ratio >= 90) return 'ممتاز';
  if (ratio >= 80) return 'جيد جداً';
  if (ratio >= 70) return 'جيد';
  if (ratio >= 50) return 'مقبول';
  return 'ضعيف';
}

export function computeClassTermSummary(
  students: Student[],
  subjects: Subject[],
  scores: ScoreRecord[],
  term: TermKey,
): ClassTermSummary {
  const scoreMap = new Map<string, ScoreRecord>();
  for (const record of scores) {
    if (record.term === term) {
      scoreMap.set(record.studentId, record);
    }
  }

  const hasSubjects = subjects.length > 0;

  const baseResults: ComputedStudentResult[] = students.map((student, listIndex) => {
    const record = scoreMap.get(student.id);
    const values = record?.values ?? {};
    const notes = record?.notes ?? '';

    let sum = 0;
    let max = 0;
    let complete = hasSubjects;

    const rows: SubjectScoreRow[] = subjects.map((subj) => {
      const subjMax = subjectMaxForTerm(subj, term);
      const passMark = subjectPassMark(subjMax);
      const rawVal = values[subj.id];
      const hasValidScore =
        typeof rawVal === 'number' && Number.isFinite(rawVal) && rawVal >= 0 && rawVal <= subjMax;

      if (!hasValidScore) {
        complete = false;
      }

      const score = hasValidScore ? rawVal : null;
      if (score !== null) {
        sum += score;
      }
      max += subjMax;

      const ratio = score !== null && subjMax > 0 ? (score / subjMax) * 100 : null;
      const passedSubject = score !== null && score >= passMark;

      return {
        subjectId: subj.id,
        subjectName: subj.name,
        score,
        max: subjMax,
        passMark,
        ratio,
        passedSubject,
      };
    });

    const ratio = max > 0 ? (sum / max) * 100 : 0;
    const passedAll = hasSubjects && complete && rows.every((r) => r.passedSubject);

    let statusKind: ComputedStudentResult['statusKind'] = 'incomplete';
    let statusLabel = 'غير مكتمل';

    if (!hasSubjects) {
      statusKind = 'empty';
      statusLabel = 'لا توجد مواد';
    } else if (!complete) {
      statusKind = 'incomplete';
      statusLabel = 'غير مكتمل';
    } else if (passedAll) {
      statusKind = 'pass';
      statusLabel = 'ناجح';
    } else {
      statusKind = 'fail';
      statusLabel = 'راسب في مادة';
    }

    return {
      student,
      listIndex,
      rank: null,
      rows,
      sum,
      max,
      ratio,
      hasSubjects,
      complete,
      passedAll,
      gradeLabel: complete ? gradeLabelFromRatio(ratio) : '—',
      statusLabel,
      statusKind,
      notes,
    };
  });

  // Compute true academic rank across all complete students (ties share the same rank)
  for (const item of baseResults) {
    if (!item.complete || item.max <= 0) {
      item.rank = null;
      continue;
    }
    let higherCount = 0;
    for (const other of baseResults) {
      if (other.student.id === item.student.id || !other.complete || other.max <= 0) continue;
      if (other.ratio > item.ratio + 1e-9) {
        higherCount += 1;
      }
    }
    item.rank = 1 + higherCount;
  }

  // Compute accurate subject achievement averages over ONLY students who actually have a recorded score
  const subjectAverages: SubjectAverageStats[] = subjects.map((subj) => {
    const subjMax = subjectMaxForTerm(subj, term);
    let sum = 0;
    let gradedCount = 0;

    for (const student of students) {
      const record = scoreMap.get(student.id);
      const rawVal = record?.values?.[subj.id];
      if (typeof rawVal === 'number' && Number.isFinite(rawVal) && rawVal >= 0 && rawVal <= subjMax) {
        sum += rawVal;
        gradedCount += 1;
      }
    }

    const average = gradedCount > 0 ? sum / gradedCount : null;
    const averageRatio = average !== null && subjMax > 0 ? (average / subjMax) * 100 : null;

    return {
      subjectId: subj.id,
      subjectName: subj.name,
      max: subjMax,
      gradedCount,
      totalStudents: students.length,
      average,
      averageRatio,
    };
  });

  const completeCount = baseResults.filter((r) => r.complete).length;
  const passedCount = baseResults.filter((r) => r.statusKind === 'pass').length;
  const failedCount = baseResults.filter((r) => r.statusKind === 'fail').length;
  const incompleteCount = baseResults.length - completeCount;

  return {
    results: baseResults,
    subjectAverages,
    totalStudents: students.length,
    completeCount,
    passedCount,
    failedCount,
    incompleteCount,
  };
}
