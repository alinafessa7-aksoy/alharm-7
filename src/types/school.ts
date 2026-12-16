export type TermKey = 'first' | 'last';

export type SchoolStage = 'primary' | 'middle';

export type StaffRole = 'admin' | 'deputy' | 'guide' | 'teacher';

export type AppView = 'scores' | 'results' | 'admin';

export const MAX_LENGTHS = {
  ID: 128,
  SCHOOL_NAME: 120,
  MINISTRY_LINE: 120,
  LOCALITY_LINE: 120,
  OFFICE_LINE: 120,
  ACADEMIC_YEAR: 30,
  EMAIL: 160,
  USERNAME: 80,
  DISPLAY_NAME: 100,
  CLASS_NAME: 80,
  SUBJECT_NAME: 80,
  STUDENT_NAME: 100,
  NOTES: 500,
  ASSIGNED_CLASSES: 20,
  SCORE_VALUES: 50,
  LOG_ACTION: 60,
  LOG_DETAILS: 260,
} as const;

export const PATTERNS = {
  ID: /^[a-zA-Z0-9_-]+$/,
  SHA256: /^[a-f0-9]{64}$/,
  ACADEMIC_YEAR: /^[0-9/\-\s]{4,30}$/,
  EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
} as const;

export const BOOTSTRAP_ADMIN_EMAIL = 'alinafessa7@gmail.com';
export const DEFAULT_STAFF_PASSCODE = '1234';

export interface SchoolSettings {
  schoolName: string;
  ministryLine: string;
  localityLine: string;
  officeLine: string;
  middleSchoolName?: string;
  middleOfficeLine?: string;
  academicYear: string;
  updatedAt?: unknown;
  updatedBy?: string;
}

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  schoolName: 'مدرسة الحرم المكي الابتدائية الخاصة',
  ministryLine: 'وزارة التعليم والتربية الوطنية',
  localityLine: 'محلية أم درمان',
  officeLine: 'إدارة التعليم الابتدائي الخاص',
  middleSchoolName: 'مدرسة الحرم المكي المتوسطة الخاصة',
  middleOfficeLine: 'إدارة التعليم المتوسط الخاص',
  academicYear: '2026 / 2027',
};

export interface AdminRecord {
  uid: string;
  email: string;
  displayName: string;
  role: 'admin';
  createdAt?: unknown;
  createdBy: string;
}

export interface StaffAccount {
  id: string;
  username: string;
  normalizedUsername: string;
  displayName: string;
  role: 'deputy' | 'guide' | 'teacher';
  assignedClassIds: string[];
  assignedSubjectIdsByClass?: Record<string, string[]>;
  currentCredHash: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdBy: string;
}

export interface StaffAuthLookup {
  accountId: string;
  username: string;
  displayName: string;
  role: 'deputy' | 'guide' | 'teacher';
  assignedClassIds: string[];
  assignedSubjectIdsByClass?: Record<string, string[]>;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffSession {
  uid: string;
  accountId: string;
  credHash: string;
  username: string;
  displayName: string;
  role: 'deputy' | 'guide' | 'teacher';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffMember {
  uid: string;
  email: string;
  username?: string;
  displayName: string;
  role: StaffRole;
  accountId?: string;
  active: boolean;
}

export interface SchoolClass {
  id: string;
  name: string;
  stage?: SchoolStage;
  order: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TermLock {
  term: TermKey;
  locked: boolean;
  lockedByUid: string;
  lockedByName: string;
  updatedAt?: unknown;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  action: string;
  details: string;
  classId?: string;
  createdAt?: unknown;
}

export interface Subject {
  id: string;
  name: string;
  maxFirst: number;
  maxLast: number;
  order: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Student {
  id: string;
  name: string;
  order: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScoreRecord {
  id: string; // `${studentId}_${term}`
  studentId: string;
  term: TermKey;
  values: Record<string, number>;
  notes: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubjectScoreRow {
  subjectId: string;
  subjectName: string;
  score: number | null;
  max: number;
  passMark: number;
  ratio: number | null;
  passedSubject: boolean;
}

export interface ComputedStudentResult {
  student: Student;
  listIndex: number;
  rank: number | null;
  rows: SubjectScoreRow[];
  sum: number;
  max: number;
  ratio: number;
  hasSubjects: boolean;
  complete: boolean;
  passedAll: boolean;
  gradeLabel: string;
  statusLabel: string;
  statusKind: 'pass' | 'fail' | 'incomplete' | 'empty';
  notes: string;
}

export interface SubjectAverageStats {
  subjectId: string;
  subjectName: string;
  max: number;
  gradedCount: number;
  totalStudents: number;
  average: number | null;
  averageRatio: number | null;
}

export interface ClassTermSummary {
  results: ComputedStudentResult[];
  subjectAverages: SubjectAverageStats[];
  totalStudents: number;
  completeCount: number;
  passedCount: number;
  failedCount: number;
  incompleteCount: number;
}

export type SessionState =
  | { status: 'loading' }
  | { status: 'signed_out' }
  | {
      status: 'unauthorized';
      email: string;
      displayName: string;
      reason: 'no_invite' | 'inactive' | 'unverified' | 'session_expired';
    }
  | {
      status: 'authorized';
      staff: StaffMember;
      assignedClassIds: string[];
      assignedSubjectIdsByClass?: Record<string, string[]>;
    };

export interface BackupClassBundle {
  id: string;
  name: string;
  stage?: SchoolStage;
  order: number;
  lockedFirst?: boolean;
  lockedLast?: boolean;
  subjects: Array<{ id: string; name: string; maxFirst: number; maxLast: number; order: number }>;
  students: Array<{ id: string; name: string; order: number }>;
  scores: Array<{
    studentId: string;
    term: TermKey;
    values: Record<string, number>;
    notes: string;
  }>;
}

export interface BackupStaffAccount {
  id: string;
  username: string;
  normalizedUsername: string;
  displayName: string;
  role: 'deputy' | 'guide' | 'teacher';
  assignedClassIds: string[];
  assignedSubjectIdsByClass?: Record<string, string[]>;
  currentCredHash: string;
  active: boolean;
}

export interface SchoolBackupPayload {
  version: 2 | 3 | 4;
  exportedAt: string;
  settings: SchoolSettings;
  classes: BackupClassBundle[];
  staffAccounts?: BackupStaffAccount[];
}
