import { signInAnonymously, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  runFirestoreWrite,
} from '../lib/firebase';
import { setServerPendingWrites } from '../lib/offlineSyncState';
import { compareArabicNames, normalizeArabicText, subjectMaxForTerm } from '../lib/grading';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  DEFAULT_SCHOOL_SETTINGS,
  DEFAULT_STAFF_PASSCODE,
  MAX_LENGTHS,
  PATTERNS,
  type AuditLogEntry,
  type SchoolBackupPayload,
  type SchoolClass,
  type SchoolSettings,
  type SchoolStage,
  type ScoreRecord,
  type SessionState,
  type StaffAccount,
  type StaffAuthLookup,
  type StaffMember,
  type StaffSession,
  type Student,
  type Subject,
  type TermKey,
  type TermLock,
} from '../types/school';

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function cleanText(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function normalizeAssignedSubjectMap(
  rawMap: Record<string, string[]> | undefined,
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return out;
  for (const [cid, subIds] of Object.entries(rawMap).slice(0, MAX_LENGTHS.ASSIGNED_CLASSES)) {
    if (!PATTERNS.ID.test(cid) || cid.length > MAX_LENGTHS.ID) continue;
    if (!Array.isArray(subIds)) continue;
    const cleanSubIds = Array.from(
      new Set(
        subIds.filter(
          (sid) => typeof sid === 'string' && PATTERNS.ID.test(sid) && sid.length <= MAX_LENGTHS.ID,
        ),
      ),
    ).slice(0, 50);
    if (cleanSubIds.length > 0) {
      out[cid] = cleanSubIds;
    }
  }
  return out;
}

export function normalizeLoginUsername(username: string): string {
  return username.trim().replace(/\s+/g, ' ').toLowerCase().slice(0, MAX_LENGTHS.USERNAME);
}

export async function computeStaffCredentialHash(
  username: string,
  passcode: string,
): Promise<string> {
  const normalized = normalizeLoginUsername(username);
  const raw = `alharam_v3::${normalized}::${passcode}`;
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    throw new Error('متصفحك لا يدعم التشفير الآمن لكلمات المرور.');
  }
  const encoded = new TextEncoder().encode(raw);
  const digest = await window.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function resolveUserSession(firebaseUser: User): Promise<SessionState> {
  // Path A: Deputy / Guide authenticated via Anonymous session + verified StaffSession
  if (firebaseUser.isAnonymous) {
    const uid = firebaseUser.uid;
    let sessionDoc: StaffSession | null = null;
    try {
      const sessionSnap = await getDoc(doc(db, 'staffSessions', uid));
      if (!sessionSnap.exists()) {
        return { status: 'signed_out' };
      }
      sessionDoc = sessionSnap.data() as StaffSession;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `staffSessions/${uid}`);
    }

    if (!sessionDoc) {
      return { status: 'signed_out' };
    }

    try {
      const authSnap = await getDoc(doc(db, 'staffAuth', sessionDoc.credHash));
      if (!authSnap.exists()) {
        return {
          status: 'unauthorized',
          email: sessionDoc.username,
          displayName: sessionDoc.displayName,
          reason: 'session_expired',
        };
      }
      const authData = authSnap.data() as StaffAuthLookup;
      if (!authData.active) {
        return {
          status: 'unauthorized',
          email: authData.username,
          displayName: authData.displayName,
          reason: 'inactive',
        };
      }
      return {
        status: 'authorized',
        staff: {
          uid,
          email: '',
          username: authData.username,
          displayName: authData.displayName,
          role: authData.role,
          accountId: authData.accountId,
          active: true,
        },
        assignedClassIds: authData.assignedClassIds || [],
        assignedSubjectIdsByClass: authData.assignedSubjectIdsByClass || {},
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `staffAuth/${sessionDoc.credHash}`);
    }
  }

  // Path B: Admin / Supervisor authenticated via Google Email
  const email = (firebaseUser.email || '').trim().toLowerCase();
  const displayName = cleanText(firebaseUser.displayName || email || 'المدير', MAX_LENGTHS.DISPLAY_NAME);

  if (!firebaseUser.emailVerified || !email) {
    return {
      status: 'unauthorized',
      email: email || 'غير معروف',
      displayName,
      reason: 'unverified',
    };
  }

  const uid = firebaseUser.uid;
  const adminDocPath = `admins/${uid}`;
  let isAdminUser = email === BOOTSTRAP_ADMIN_EMAIL;

  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    if (adminSnap.exists()) {
      isAdminUser = true;
    } else if (email === BOOTSTRAP_ADMIN_EMAIL) {
      await setDoc(doc(db, 'admins', uid), {
        uid,
        email,
        displayName,
        role: 'admin',
        createdAt: serverTimestamp(),
        createdBy: uid,
      });
      isAdminUser = true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, adminDocPath);
  }

  if (!isAdminUser) {
    return {
      status: 'unauthorized',
      email,
      displayName,
      reason: 'no_invite',
    };
  }

  return {
    status: 'authorized',
    staff: {
      uid,
      email,
      displayName,
      role: 'admin',
      active: true,
    },
    assignedClassIds: [],
  };
}

const STAFF_LOGIN_WINDOW_MS = 60_000;
const STAFF_LOGIN_MAX_ATTEMPTS = 5;
const STAFF_LOGIN_LOCKOUT_MS = 30_000;
let failedStaffLoginTimestamps: number[] = [];
let staffLoginBlockedUntil = 0;

export async function signInWithStaffCredentials(
  usernameInput: string,
  passcodeInput: string,
): Promise<SessionState> {
  const now = Date.now();
  if (now < staffLoginBlockedUntil) {
    const waitSec = Math.max(1, Math.ceil((staffLoginBlockedUntil - now) / 1000));
    throw new Error(`تم تسجيل عدة محاولات دخول غير صحيحة. يرجى الانتظار ${waitSec} ثانية ثم المحاولة مجدداً.`);
  }

  const cleanUser = cleanText(usernameInput, MAX_LENGTHS.USERNAME);
  if (!cleanUser) {
    throw new Error('يرجى كتابة الاسم المحدد من الإدارة.');
  }
  if (!passcodeInput) {
    throw new Error('يرجى إدخال كلمة السر.');
  }

  if (auth.currentUser && !auth.currentUser.isAnonymous) {
    await signOut(auth);
  }

  const user = auth.currentUser?.isAnonymous
    ? auth.currentUser
    : (await signInAnonymously(auth)).user;

  const credHash = await computeStaffCredentialHash(cleanUser, passcodeInput);

  let authSnap;
  try {
    authSnap = await getDoc(doc(db, 'staffAuth', credHash));
  } catch (error) {
    await signOut(auth).catch(() => {});
    handleFirestoreError(error, OperationType.GET, `staffAuth/${credHash}`);
  }

  if (!authSnap.exists()) {
    const failNow = Date.now();
    failedStaffLoginTimestamps = failedStaffLoginTimestamps.filter(
      (ts) => failNow - ts < STAFF_LOGIN_WINDOW_MS,
    );
    failedStaffLoginTimestamps.push(failNow);
    if (failedStaffLoginTimestamps.length >= STAFF_LOGIN_MAX_ATTEMPTS) {
      staffLoginBlockedUntil = failNow + STAFF_LOGIN_LOCKOUT_MS;
      failedStaffLoginTimestamps = [];
    }
    await signOut(auth).catch(() => {});
    throw new Error('الاسم أو كلمة السر غير صحيحة. تأكد من الاسم كما حدده المدير.');
  }

  const authData = authSnap.data() as StaffAuthLookup;
  if (!authData.active) {
    await signOut(auth).catch(() => {});
    throw new Error('تم إيقاف صلاحية هذا الحساب من قبل المشرف.');
  }

  failedStaffLoginTimestamps = [];
  staffLoginBlockedUntil = 0;

  const sessionRef = doc(db, 'staffSessions', user.uid);
  try {
    const existingSession = await getDoc(sessionRef);
    if (existingSession.exists()) {
      await updateDoc(sessionRef, {
        accountId: authData.accountId,
        credHash,
        username: authData.username,
        displayName: authData.displayName,
        role: authData.role,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(sessionRef, {
        uid: user.uid,
        accountId: authData.accountId,
        credHash,
        username: authData.username,
        displayName: authData.displayName,
        role: authData.role,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    await signOut(auth).catch(() => {});
    handleFirestoreError(error, OperationType.WRITE, `staffSessions/${user.uid}`);
  }

  return {
    status: 'authorized',
    staff: {
      uid: user.uid,
      email: '',
      username: authData.username,
      displayName: authData.displayName,
      role: authData.role,
      accountId: authData.accountId,
      active: true,
    },
    assignedClassIds: authData.assignedClassIds || [],
    assignedSubjectIdsByClass: authData.assignedSubjectIdsByClass || {},
  };
}

export async function signOutCleanly(): Promise<void> {
  const user = auth.currentUser;
  if (user?.isAnonymous) {
    try {
      await deleteDoc(doc(db, 'staffSessions', user.uid));
    } catch {
      // Ignore cleanup errors during sign-out
    }
  }
  await signOut(auth);
}

export function subscribeSchoolSettings(
  onData: (settings: SchoolSettings) => void,
): Unsubscribe {
  const ref = doc(db, 'schoolSettings', 'main');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        onData({ ...DEFAULT_SCHOOL_SETTINGS, ...(snap.data() as Partial<SchoolSettings>) });
      } else {
        onData(DEFAULT_SCHOOL_SETTINGS);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, 'schoolSettings/main');
    },
  );
}

export async function saveSchoolSettings(
  settings: SchoolSettings,
  uid: string,
): Promise<void> {
  const academicYear = cleanText(settings.academicYear, MAX_LENGTHS.ACADEMIC_YEAR);
  if (!PATTERNS.ACADEMIC_YEAR.test(academicYear)) {
    throw new Error('صيغة العام الدراسي غير صالحة (استخدم أرقاماً مثل 2026 / 2027).');
  }
  const schoolName = cleanText(settings.schoolName, MAX_LENGTHS.SCHOOL_NAME);
  const ministryLine = cleanText(settings.ministryLine, MAX_LENGTHS.MINISTRY_LINE);
  const localityLine = cleanText(settings.localityLine, MAX_LENGTHS.LOCALITY_LINE);
  const officeLine = cleanText(settings.officeLine, MAX_LENGTHS.OFFICE_LINE);
  const middleSchoolName = cleanText(
    settings.middleSchoolName || DEFAULT_SCHOOL_SETTINGS.middleSchoolName!,
    MAX_LENGTHS.SCHOOL_NAME,
  );
  const middleOfficeLine = cleanText(
    settings.middleOfficeLine || DEFAULT_SCHOOL_SETTINGS.middleOfficeLine!,
    MAX_LENGTHS.OFFICE_LINE,
  );

  if (!schoolName || !ministryLine || !localityLine || !officeLine || !middleSchoolName || !middleOfficeLine) {
    throw new Error('يرجى استكمال كافة حقول ترويسة المدرسة للمرحلتين.');
  }

  try {
    await runFirestoreWrite(
      setDoc(doc(db, 'schoolSettings', 'main'), {
        schoolName,
        ministryLine,
        localityLine,
        officeLine,
        middleSchoolName,
        middleOfficeLine,
        academicYear,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'schoolSettings/main');
  }
}

export function subscribeClassesForAdmin(
  onData: (classes: SchoolClass[]) => void,
): Unsubscribe {
  const q = query(collection(db, 'classes'), orderBy('order', 'asc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SchoolClass, 'id'>) })));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'classes');
    },
  );
}

export function subscribeClassesForGuide(
  assignedClassIds: string[],
  onData: (classes: SchoolClass[]) => void,
): Unsubscribe {
  const safeIds = assignedClassIds.filter((id) => PATTERNS.ID.test(id)).slice(0, MAX_LENGTHS.ASSIGNED_CLASSES);
  if (safeIds.length === 0) {
    onData([]);
    return () => {};
  }

  const classMap = new Map<string, SchoolClass>();
  const unsubscribes: Unsubscribe[] = safeIds.map((classId) =>
    onSnapshot(
      doc(db, 'classes', classId),
      (snap) => {
        if (snap.exists()) {
          classMap.set(classId, { id: snap.id, ...(snap.data() as Omit<SchoolClass, 'id'>) });
        } else {
          classMap.delete(classId);
        }
        const list = Array.from(classMap.values()).sort((a, b) => a.order - b.order);
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `classes/${classId}`);
      },
    ),
  );

  return () => {
    unsubscribes.forEach((u) => u());
  };
}

export function subscribeClassBundle(
  classId: string,
  onSubjects: (subjects: Subject[]) => void,
  onStudents: (students: Student[]) => void,
  onScores: (scores: ScoreRecord[]) => void,
  onLocks: (locks: Record<TermKey, TermLock | null>) => void,
): Unsubscribe {
  const subjQ = query(collection(db, 'classes', classId, 'subjects'), orderBy('order', 'asc'), limit(50));
  const studQ = query(collection(db, 'classes', classId, 'students'), orderBy('order', 'asc'), limit(200));
  const scoreQ = query(collection(db, 'classes', classId, 'scores'), limit(400));
  const lockQ = query(collection(db, 'classes', classId, 'termLocks'), limit(4));

  const pendingFlags = { subj: false, stud: false, score: false, lock: false };
  const publishPending = () => {
    setServerPendingWrites(
      pendingFlags.subj || pendingFlags.stud || pendingFlags.score || pendingFlags.lock,
    );
  };

  const u1 = onSnapshot(
    subjQ,
    { includeMetadataChanges: true },
    (snap) => {
      pendingFlags.subj = snap.metadata.hasPendingWrites;
      publishPending();
      onSubjects(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Subject, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `classes/${classId}/subjects`),
  );
  const u2 = onSnapshot(
    studQ,
    { includeMetadataChanges: true },
    (snap) => {
      pendingFlags.stud = snap.metadata.hasPendingWrites;
      publishPending();
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) }))
        .sort((a, b) => compareArabicNames(a.name, b.name));
      onStudents(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `classes/${classId}/students`),
  );
  const u3 = onSnapshot(
    scoreQ,
    { includeMetadataChanges: true },
    (snap) => {
      pendingFlags.score = snap.metadata.hasPendingWrites;
      publishPending();
      onScores(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ScoreRecord, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `classes/${classId}/scores`),
  );
  const u4 = onSnapshot(
    lockQ,
    { includeMetadataChanges: true },
    (snap) => {
      pendingFlags.lock = snap.metadata.hasPendingWrites;
      publishPending();
      const result: Record<TermKey, TermLock | null> = { first: null, last: null };
      for (const d of snap.docs) {
        if (d.id === 'first' || d.id === 'last') {
          result[d.id] = d.data() as TermLock;
        }
      }
      onLocks(result);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `classes/${classId}/termLocks`),
  );

  return () => {
    u1();
    u2();
    u3();
    u4();
  };
}

export async function fetchSubjectsForAllClasses(
  classes: SchoolClass[],
): Promise<Record<string, Subject[]>> {
  try {
    const entries = await Promise.all(
      classes.map(async (cls) => {
        const snap = await getDocs(
          query(collection(db, 'classes', cls.id, 'subjects'), orderBy('order', 'asc'), limit(50)),
        );
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Subject, 'id'>) }));
        return [cls.id, list] as const;
      }),
    );
    return Object.fromEntries(entries);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'classes/subjects');
  }
}

export function subscribeStaffAccounts(onData: (accounts: StaffAccount[]) => void): Unsubscribe {
  const q = query(collection(db, 'staffAccounts'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StaffAccount, 'id'>) }));
      list.sort((a, b) => a.role.localeCompare(b.role) || a.username.localeCompare(b.username, 'ar'));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'staffAccounts');
    },
  );
}

export function subscribeAuditLogs(onData: (logs: AuditLogEntry[]) => void): Unsubscribe {
  const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLogEntry, 'id'>) })));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'auditLogs');
    },
  );
}

export async function logAuditEvent(
  staff: StaffMember,
  action: string,
  details: string,
  classId?: string,
): Promise<void> {
  const id = makeSafeId('log');
  const actorName = cleanText(
    staff.displayName || staff.username || staff.email || 'مستخدم',
    MAX_LENGTHS.DISPLAY_NAME,
  );
  const payload: Record<string, unknown> = {
    actorUid: staff.uid,
    actorName,
    actorRole: staff.role,
    action: cleanText(action, MAX_LENGTHS.LOG_ACTION) || 'عملية',
    details: cleanText(details, MAX_LENGTHS.LOG_DETAILS) || '—',
    createdAt: serverTimestamp(),
  };
  if (classId && PATTERNS.ID.test(classId)) {
    payload.classId = classId;
  }
  // Non-blocking audit log write (auto-queued by Firestore when offline)
  void setDoc(doc(db, 'auditLogs', id), payload).catch(() => {
    // Non-blocking audit log write
  });
}

export async function toggleTermLock(
  classId: string,
  term: TermKey,
  locked: boolean,
  staff: StaffMember,
): Promise<{ queuedOffline: boolean }> {
  const actorName = cleanText(staff.displayName || staff.email || 'المدير', MAX_LENGTHS.DISPLAY_NAME);
  try {
    return await runFirestoreWrite(
      setDoc(doc(db, 'classes', classId, 'termLocks', term), {
        term,
        locked,
        lockedByUid: staff.uid,
        lockedByName: actorName,
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `classes/${classId}/termLocks/${term}`);
  }
}

export async function seedStarterSchoolData(
  uid: string,
  includeSettings = true,
): Promise<string> {
  const batch = writeBatch(db);
  if (includeSettings) {
    batch.set(doc(db, 'schoolSettings', 'main'), {
      ...DEFAULT_SCHOOL_SETTINGS,
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    });
  }

  const classId = 'c1';
  batch.set(doc(db, 'classes', classId), {
    name: 'الصف الأول الابتدائي',
    stage: 'primary',
    order: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const defaultSubjects = [
    { id: 's1', name: 'اللغة العربية', maxFirst: 50, maxLast: 50, order: 1 },
    { id: 's2', name: 'اللغة الإنجليزية', maxFirst: 50, maxLast: 50, order: 2 },
    { id: 's3', name: 'الرياضيات', maxFirst: 50, maxLast: 50, order: 3 },
    { id: 's4', name: 'التربية الإسلامية', maxFirst: 50, maxLast: 50, order: 4 },
  ];

  for (const s of defaultSubjects) {
    batch.set(doc(db, 'classes', classId, 'subjects', s.id), {
      name: s.name,
      maxFirst: s.maxFirst,
      maxLast: s.maxLast,
      order: s.order,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return classId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'classes/c1');
  }
}

export async function addClass(
  name: string,
  stage: SchoolStage,
  nextOrder: number,
): Promise<string> {
  const cleanName = cleanText(name, MAX_LENGTHS.CLASS_NAME);
  if (!cleanName) throw new Error('اكتب اسم الصف.');
  const id = makeSafeId('c');
  try {
    await runFirestoreWrite(
      setDoc(doc(db, 'classes', id), {
        name: cleanName,
        stage,
        order: nextOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `classes/${id}`);
  }
}

export async function updateClassDetails(
  classId: string,
  name: string,
  stage: SchoolStage,
): Promise<void> {
  const cleanName = cleanText(name, MAX_LENGTHS.CLASS_NAME);
  if (!cleanName) throw new Error('اسم الصف مطلوب.');
  try {
    await runFirestoreWrite(
      updateDoc(doc(db, 'classes', classId), {
        name: cleanName,
        stage,
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `classes/${classId}`);
  }
}

export async function deleteClassCascade(classId: string): Promise<void> {
  try {
    const [scoresSnap, studentsSnap, subjectsSnap, locksSnap] = await Promise.all([
      getDocs(query(collection(db, 'classes', classId, 'scores'), limit(500))),
      getDocs(query(collection(db, 'classes', classId, 'students'), limit(500))),
      getDocs(query(collection(db, 'classes', classId, 'subjects'), limit(500))),
      getDocs(query(collection(db, 'classes', classId, 'termLocks'), limit(10))),
    ]);

    const refs = [
      ...scoresSnap.docs.map((d) => d.ref),
      ...studentsSnap.docs.map((d) => d.ref),
      ...subjectsSnap.docs.map((d) => d.ref),
      ...locksSnap.docs.map((d) => d.ref),
    ];

    for (let i = 0; i < refs.length; i += 350) {
      const batch = writeBatch(db);
      refs.slice(i, i + 350).forEach((r) => batch.delete(r));
      await batch.commit();
    }

    await deleteDoc(doc(db, 'classes', classId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `classes/${classId}`);
  }
}

export async function addSubject(
  classId: string,
  name: string,
  maxFirst: number,
  maxLast: number,
  nextOrder: number,
): Promise<string> {
  const cleanName = cleanText(name, MAX_LENGTHS.SUBJECT_NAME);
  if (!cleanName) throw new Error('أدخل اسم المادة.');
  if (!Number.isFinite(maxFirst) || maxFirst <= 0 || maxFirst > 1000) {
    throw new Error('الدرجة الكاملة للفترة الأولى يجب أن تكون بين 1 و 1000.');
  }
  if (!Number.isFinite(maxLast) || maxLast <= 0 || maxLast > 1000) {
    throw new Error('الدرجة الكاملة للفترة الأخيرة يجب أن تكون بين 1 و 1000.');
  }

  const id = makeSafeId('s');
  try {
    await runFirestoreWrite(
      setDoc(doc(db, 'classes', classId, 'subjects', id), {
        name: cleanName,
        maxFirst,
        maxLast,
        order: nextOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `classes/${classId}/subjects/${id}`);
  }
}

export async function updateSubject(
  classId: string,
  subjectId: string,
  updates: { name: string; maxFirst: number; maxLast: number },
): Promise<void> {
  const cleanName = cleanText(updates.name, MAX_LENGTHS.SUBJECT_NAME);
  if (!cleanName) throw new Error('اسم المادة مطلوب.');
  if (!Number.isFinite(updates.maxFirst) || updates.maxFirst <= 0 || updates.maxFirst > 1000) {
    throw new Error('الدرجة الكاملة للفترة الأولى يجب أن تكون بين 1 و 1000.');
  }
  if (!Number.isFinite(updates.maxLast) || updates.maxLast <= 0 || updates.maxLast > 1000) {
    throw new Error('الدرجة الكاملة للفترة الأخيرة يجب أن تكون بين 1 و 1000.');
  }

  try {
    await runFirestoreWrite(
      updateDoc(doc(db, 'classes', classId, 'subjects', subjectId), {
        name: cleanName,
        maxFirst: updates.maxFirst,
        maxLast: updates.maxLast,
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `classes/${classId}/subjects/${subjectId}`);
  }
}

export async function deleteSubjectAndCleanScores(
  classId: string,
  subjectId: string,
  existingScores: ScoreRecord[],
  staff: StaffMember,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'classes', classId, 'subjects', subjectId));

    for (const sc of existingScores) {
      if (Object.prototype.hasOwnProperty.call(sc.values, subjectId)) {
        const nextValues = { ...sc.values };
        delete nextValues[subjectId];
        batch.update(doc(db, 'classes', classId, 'scores', sc.id), {
          values: nextValues,
          updatedByUid: staff.uid,
          updatedByName: cleanText(staff.displayName, MAX_LENGTHS.DISPLAY_NAME),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `classes/${classId}/subjects/${subjectId}`);
  }
}

export async function addStudent(classId: string, name: string, nextOrder: number): Promise<string> {
  const cleanName = cleanText(name, MAX_LENGTHS.STUDENT_NAME);
  if (!cleanName) throw new Error('أدخل اسم الطالب.');
  const id = makeSafeId('st');
  try {
    await runFirestoreWrite(
      setDoc(doc(db, 'classes', classId, 'students', id), {
        name: cleanName,
        order: nextOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `classes/${classId}/students/${id}`);
  }
}

export async function updateStudentName(classId: string, studentId: string, name: string): Promise<void> {
  const cleanName = cleanText(name, MAX_LENGTHS.STUDENT_NAME);
  if (!cleanName) throw new Error('اسم الطالب مطلوب.');
  try {
    await runFirestoreWrite(
      updateDoc(doc(db, 'classes', classId, 'students', studentId), {
        name: cleanName,
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `classes/${classId}/students/${studentId}`);
  }
}

export async function deleteStudentAndScores(classId: string, studentId: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'classes', classId, 'students', studentId));
    batch.delete(doc(db, 'classes', classId, 'scores', `${studentId}_first`));
    batch.delete(doc(db, 'classes', classId, 'scores', `${studentId}_last`));
    await runFirestoreWrite(batch.commit());
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `classes/${classId}/students/${studentId}`);
  }
}

export async function saveStudentTermScore(
  classId: string,
  studentId: string,
  term: TermKey,
  values: Record<string, number>,
  notes: string,
  staff: StaffMember,
  existingRecord?: ScoreRecord,
): Promise<{ queuedOffline: boolean }> {
  if (!PATTERNS.ID.test(classId) || !PATTERNS.ID.test(studentId)) {
    throw new Error('معرّف الصف أو الطالب غير صالح.');
  }

  const cleanValues: Record<string, number> = {};
  const entries = Object.entries(values || {});
  if (entries.length > MAX_LENGTHS.SCORE_VALUES) {
    throw new Error('عدد المواد المدخلة يتجاوز الحد المسموح.');
  }
  for (const [subjId, rawVal] of entries) {
    if (!PATTERNS.ID.test(subjId) || subjId.length > MAX_LENGTHS.ID) continue;
    if (typeof rawVal !== 'number' || !Number.isFinite(rawVal) || rawVal < 0 || rawVal > 1000) {
      throw new Error('توجد درجة غير صالحة (يجب أن تكون بين 0 و 1000).');
    }
    cleanValues[subjId] = rawVal;
  }

  const scoreId = `${studentId}_${term}`;
  const cleanNotes = cleanText(notes, MAX_LENGTHS.NOTES);
  const actorName = cleanText(staff.displayName || staff.username || staff.email, MAX_LENGTHS.DISPLAY_NAME);

  try {
    if (existingRecord) {
      return await runFirestoreWrite(
        updateDoc(doc(db, 'classes', classId, 'scores', scoreId), {
          values: cleanValues,
          notes: cleanNotes,
          updatedByUid: staff.uid,
          updatedByName: actorName,
          updatedAt: serverTimestamp(),
        }),
      );
    }
    return await runFirestoreWrite(
      setDoc(doc(db, 'classes', classId, 'scores', scoreId), {
        studentId,
        term,
        values: cleanValues,
        notes: cleanNotes,
        updatedByUid: staff.uid,
        updatedByName: actorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `classes/${classId}/scores/${scoreId}`);
  }
}

export async function saveTeacherSubjectScores(
  classId: string,
  term: TermKey,
  updates: Array<{ studentId: string; subjectValues: Record<string, number | null> }>,
  allowedSubjectIds: string[],
  staff: StaffMember,
  existingScoresMap: Map<string, ScoreRecord>,
): Promise<{ count: number; queuedOffline: boolean }> {
  if (!PATTERNS.ID.test(classId)) {
    throw new Error('معرّف الصف غير صالح.');
  }
  const allowedSet = new Set(
    allowedSubjectIds.filter((sid) => PATTERNS.ID.test(sid) && sid.length <= MAX_LENGTHS.ID),
  );
  if (allowedSet.size === 0) {
    throw new Error('لا توجد مواد دراسية مخولة لك في هذا الصف.');
  }

  const actorName = cleanText(staff.displayName || staff.username || staff.email, MAX_LENGTHS.DISPLAY_NAME);
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  for (const item of updates) {
    if (!PATTERNS.ID.test(item.studentId)) continue;
    const scoreId = `${item.studentId}_${term}`;
    const existingRecord = existingScoresMap.get(scoreId);

    if (existingRecord) {
      const patch: Record<string, unknown> = {
        updatedByUid: staff.uid,
        updatedByName: actorName,
        updatedAt: serverTimestamp(),
      };
      let changedCount = 0;

      for (const subjId of allowedSet) {
        if (!Object.prototype.hasOwnProperty.call(item.subjectValues, subjId)) continue;
        const nextVal = item.subjectValues[subjId];
        const prevVal = existingRecord.values?.[subjId];

        if (nextVal === null) {
          if (typeof prevVal === 'number') {
            patch[`values.${subjId}`] = deleteField();
            changedCount += 1;
          }
        } else {
          if (typeof nextVal !== 'number' || !Number.isFinite(nextVal) || nextVal < 0 || nextVal > 1000) {
            throw new Error('توجد درجة غير صالحة (يجب أن تكون بين 0 و 1000).');
          }
          if (prevVal !== nextVal) {
            patch[`values.${subjId}`] = nextVal;
            changedCount += 1;
          }
        }
      }

      if (changedCount > 0) {
        ops.push((batch) =>
          batch.update(doc(db, 'classes', classId, 'scores', scoreId), patch),
        );
      }
    } else {
      const cleanValues: Record<string, number> = {};
      for (const subjId of allowedSet) {
        const nextVal = item.subjectValues[subjId];
        if (nextVal === null || nextVal === undefined) continue;
        if (typeof nextVal !== 'number' || !Number.isFinite(nextVal) || nextVal < 0 || nextVal > 1000) {
          throw new Error('توجد درجة غير صالحة (يجب أن تكون بين 0 و 1000).');
        }
        cleanValues[subjId] = nextVal;
      }

      if (Object.keys(cleanValues).length > 0) {
        ops.push((batch) =>
          batch.set(doc(db, 'classes', classId, 'scores', scoreId), {
            studentId: item.studentId,
            term,
            values: cleanValues,
            notes: '',
            updatedByUid: staff.uid,
            updatedByName: actorName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );
      }
    }
  }

  try {
    let anyQueuedOffline = false;
    for (let i = 0; i < ops.length; i += 300) {
      const batch = writeBatch(db);
      ops.slice(i, i + 300).forEach((fn) => fn(batch));
      const { queuedOffline } = await runFirestoreWrite(batch.commit());
      if (queuedOffline) anyQueuedOffline = true;
    }
    return { count: ops.length, queuedOffline: anyQueuedOffline };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `classes/${classId}/scores`);
  }
}

export async function saveStaffAccount(
  payload: {
    id?: string;
    username: string;
    displayName: string;
    role: 'deputy' | 'guide' | 'teacher';
    assignedClassIds: string[];
    assignedSubjectIdsByClass?: Record<string, string[]>;
    passcode?: string;
    active: boolean;
  },
  existingAccount: StaffAccount | null,
  existingAccounts: StaffAccount[],
  adminUid: string,
): Promise<void> {
  const username = cleanText(payload.username, MAX_LENGTHS.USERNAME);
  const normalizedUsername = normalizeLoginUsername(username);
  const displayName = cleanText(payload.displayName || username, MAX_LENGTHS.DISPLAY_NAME);
  const normalizedSubjectMap =
    payload.role === 'teacher' ? normalizeAssignedSubjectMap(payload.assignedSubjectIdsByClass) : {};
  const assignedClassIds =
    payload.role === 'teacher'
      ? Object.keys(normalizedSubjectMap)
      : payload.role === 'guide'
        ? payload.assignedClassIds.filter((id) => PATTERNS.ID.test(id)).slice(0, MAX_LENGTHS.ASSIGNED_CLASSES)
        : [];

  if (!username) {
    throw new Error('يرجى إدخال اسم الدخول الذي سيستخدمه الموظف.');
  }
  if (!displayName) {
    throw new Error('يرجى إدخال الاسم الكامل للموظف.');
  }
  if (payload.role === 'guide' && assignedClassIds.length === 0) {
    throw new Error('يرجى اختيار صف واحد على الأقل لمرشد الصف.');
  }
  if (payload.role === 'teacher' && assignedClassIds.length === 0) {
    throw new Error('يرجى اختيار صف واحد ومادة واحدة على الأقل لمعلم المادة.');
  }
  if (
    existingAccounts.some(
      (a) => a.id !== payload.id && a.normalizedUsername === normalizedUsername,
    )
  ) {
    throw new Error('اسم الدخول هذا مسجل لموظف آخر؛ اختر اسماً مميزاً.');
  }

  const passcodeTrimmed = (payload.passcode ?? '').trim();

  if (!existingAccount) {
    const finalPasscode = passcodeTrimmed || DEFAULT_STAFF_PASSCODE;
    if (finalPasscode.length < 4 || finalPasscode.length > 64) {
      throw new Error('كلمة السر يجب أن تكون بين 4 و 64 حرفاً أو رقماً.');
    }
    const accountId = makeSafeId(
      payload.role === 'deputy' ? 'dep' : payload.role === 'teacher' ? 'tch' : 'gde',
    );
    const credHash = await computeStaffCredentialHash(username, finalPasscode);

    const accountDoc: Record<string, unknown> = {
      username,
      normalizedUsername,
      displayName,
      role: payload.role,
      assignedClassIds,
      currentCredHash: credHash,
      active: payload.active,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: adminUid,
    };
    const authDoc: Record<string, unknown> = {
      accountId,
      username,
      displayName,
      role: payload.role,
      assignedClassIds,
      active: payload.active,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.role === 'teacher') {
      accountDoc.assignedSubjectIdsByClass = normalizedSubjectMap;
      authDoc.assignedSubjectIdsByClass = normalizedSubjectMap;
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'staffAccounts', accountId), accountDoc);
    batch.set(doc(db, 'staffAuth', credHash), authDoc);

    try {
      await batch.commit();
      return;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `staffAccounts/${accountId}`);
    }
  }

  // Editing an existing account
  const usernameChanged = existingAccount.normalizedUsername !== normalizedUsername;
  if (usernameChanged && !passcodeTrimmed) {
    throw new Error('عند تعديل اسم الدخول، يرجى إدخال كلمة السر الجديدة أو كتابة 1234 لإعادة تعيينها.');
  }
  if (passcodeTrimmed && (passcodeTrimmed.length < 4 || passcodeTrimmed.length > 64)) {
    throw new Error('كلمة السر الجديدة يجب أن تكون بين 4 و 64 حرفاً أو رقماً.');
  }

  const newCredHash = passcodeTrimmed
    ? await computeStaffCredentialHash(username, passcodeTrimmed)
    : existingAccount.currentCredHash;

  const accountUpdate: Record<string, unknown> = {
    username,
    normalizedUsername,
    displayName,
    role: payload.role,
    assignedClassIds,
    currentCredHash: newCredHash,
    active: payload.active,
    updatedAt: serverTimestamp(),
  };
  if (payload.role === 'teacher') {
    accountUpdate.assignedSubjectIdsByClass = normalizedSubjectMap;
  } else if (existingAccount.assignedSubjectIdsByClass !== undefined) {
    accountUpdate.assignedSubjectIdsByClass = deleteField();
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'staffAccounts', existingAccount.id), accountUpdate);

  if (newCredHash !== existingAccount.currentCredHash) {
    batch.delete(doc(db, 'staffAuth', existingAccount.currentCredHash));
    const newAuthDoc: Record<string, unknown> = {
      accountId: existingAccount.id,
      username,
      displayName,
      role: payload.role,
      assignedClassIds,
      active: payload.active,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.role === 'teacher') {
      newAuthDoc.assignedSubjectIdsByClass = normalizedSubjectMap;
    }
    batch.set(doc(db, 'staffAuth', newCredHash), newAuthDoc);
  } else {
    const authRef = doc(db, 'staffAuth', newCredHash);
    const authSnap = await getDoc(authRef);
    if (authSnap.exists()) {
      const authUpdate: Record<string, unknown> = {
        username,
        displayName,
        role: payload.role,
        assignedClassIds,
        active: payload.active,
        updatedAt: serverTimestamp(),
      };
      if (payload.role === 'teacher') {
        authUpdate.assignedSubjectIdsByClass = normalizedSubjectMap;
      } else if ((authSnap.data() as StaffAuthLookup).assignedSubjectIdsByClass !== undefined) {
        authUpdate.assignedSubjectIdsByClass = deleteField();
      }
      batch.update(authRef, authUpdate);
    } else {
      const newAuthDoc: Record<string, unknown> = {
        accountId: existingAccount.id,
        username,
        displayName,
        role: payload.role,
        assignedClassIds,
        active: payload.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (payload.role === 'teacher') {
        newAuthDoc.assignedSubjectIdsByClass = normalizedSubjectMap;
      }
      batch.set(authRef, newAuthDoc);
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `staffAccounts/${existingAccount.id}`);
  }
}

export async function deleteStaffAccount(account: StaffAccount): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'staffAccounts', account.id));
    batch.delete(doc(db, 'staffAuth', account.currentCredHash));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `staffAccounts/${account.id}`);
  }
}

export async function changeOwnStaffPasscode(
  staff: StaffMember,
  currentPasscode: string,
  newPasscode: string,
): Promise<void> {
  if (staff.role !== 'deputy' && staff.role !== 'guide' && staff.role !== 'teacher') {
    throw new Error('تغيير كلمة السر من هنا مخصص للوكلاء والمرشدين ومعلمي المواد فقط.');
  }
  if (!staff.accountId || !staff.username) {
    throw new Error('بيانات الحساب غير مكتملة؛ يرجى إعادة تسجيل الدخول.');
  }

  const curTrimmed = currentPasscode.trim();
  const nextTrimmed = newPasscode.trim();

  if (!curTrimmed) {
    throw new Error('يرجى إدخال كلمة السر الحالية.');
  }
  if (nextTrimmed.length < 4 || nextTrimmed.length > 64) {
    throw new Error('كلمة السر الجديدة يجب أن تكون بين 4 و 64 حرفاً أو رقماً.');
  }

  let sessionSnap;
  try {
    sessionSnap = await getDoc(doc(db, 'staffSessions', staff.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `staffSessions/${staff.uid}`);
  }

  if (!sessionSnap.exists()) {
    throw new Error('انتهت صلاحية الجلسة؛ يرجى إعادة تسجيل الدخول.');
  }
  const sessionDoc = sessionSnap.data() as StaffSession;

  let oldCredHash = await computeStaffCredentialHash(staff.username, curTrimmed);
  if (oldCredHash !== sessionDoc.credHash && currentPasscode !== curTrimmed) {
    const rawHash = await computeStaffCredentialHash(staff.username, currentPasscode);
    if (rawHash === sessionDoc.credHash) {
      oldCredHash = rawHash;
    }
  }

  if (oldCredHash !== sessionDoc.credHash) {
    throw new Error('كلمة السر الحالية غير صحيحة.');
  }

  const newCredHash = await computeStaffCredentialHash(staff.username, nextTrimmed);
  if (newCredHash === oldCredHash) {
    throw new Error('كلمة السر الجديدة يجب أن تختلف عن كلمة السر الحالية.');
  }

  let authSnap;
  try {
    authSnap = await getDoc(doc(db, 'staffAuth', oldCredHash));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `staffAuth/${oldCredHash}`);
  }

  if (!authSnap.exists()) {
    throw new Error('تعذر التحقق من سجل الدخول الحالي؛ يرجى إعادة تسجيل الدخول.');
  }
  const authData = authSnap.data() as StaffAuthLookup;
  if (authData.accountId !== staff.accountId) {
    throw new Error('بيانات الجلسة غير متطابقة مع الحساب.');
  }

  const newAuthPayload: Record<string, unknown> = {
    accountId: authData.accountId,
    username: authData.username,
    displayName: authData.displayName,
    role: authData.role,
    assignedClassIds: authData.assignedClassIds || [],
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (authData.assignedSubjectIdsByClass) {
    newAuthPayload.assignedSubjectIdsByClass = authData.assignedSubjectIdsByClass;
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'staffAuth', newCredHash), newAuthPayload);
  batch.delete(doc(db, 'staffAuth', oldCredHash));
  batch.update(doc(db, 'staffAccounts', authData.accountId), {
    currentCredHash: newCredHash,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'staffSessions', staff.uid), {
    credHash: newCredHash,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staffAccounts/${authData.accountId}`);
  }

  void logAuditEvent(staff, 'تغيير كلمة السر', 'تم تحديث كلمة السر الشخصية');
}

export async function buildFullSchoolBackup(
  settings: SchoolSettings,
  classes: SchoolClass[],
  accounts: StaffAccount[],
): Promise<SchoolBackupPayload> {
  try {
    const classBundles = await Promise.all(
      classes.map(async (cls) => {
        const [subjSnap, studSnap, scoreSnap, lockSnap] = await Promise.all([
          getDocs(query(collection(db, 'classes', cls.id, 'subjects'), orderBy('order', 'asc'), limit(100))),
          getDocs(query(collection(db, 'classes', cls.id, 'students'), orderBy('order', 'asc'), limit(500))),
          getDocs(query(collection(db, 'classes', cls.id, 'scores'), limit(1000))),
          getDocs(query(collection(db, 'classes', cls.id, 'termLocks'), limit(4))),
        ]);

        const lockMap: Record<string, boolean> = {};
        lockSnap.docs.forEach((d) => {
          lockMap[d.id] = Boolean((d.data() as TermLock).locked);
        });

        return {
          id: cls.id,
          name: cls.name,
          stage: cls.stage || 'primary',
          order: cls.order,
          lockedFirst: Boolean(lockMap.first),
          lockedLast: Boolean(lockMap.last),
          subjects: subjSnap.docs.map((d) => {
            const data = d.data() as Omit<Subject, 'id'>;
            return {
              id: d.id,
              name: data.name,
              maxFirst: data.maxFirst,
              maxLast: data.maxLast,
              order: data.order,
            };
          }),
          students: studSnap.docs.map((d) => {
            const data = d.data() as Omit<Student, 'id'>;
            return { id: d.id, name: data.name, order: data.order };
          }),
          scores: scoreSnap.docs.map((d) => {
            const data = d.data() as Omit<ScoreRecord, 'id'>;
            return {
              studentId: data.studentId,
              term: data.term,
              values: data.values || {},
              notes: data.notes || '',
            };
          }),
        };
      }),
    );

    return {
      version: 4,
      exportedAt: new Date().toISOString(),
      settings: {
        schoolName: settings.schoolName,
        ministryLine: settings.ministryLine,
        localityLine: settings.localityLine,
        officeLine: settings.officeLine,
        middleSchoolName: settings.middleSchoolName || DEFAULT_SCHOOL_SETTINGS.middleSchoolName,
        middleOfficeLine: settings.middleOfficeLine || DEFAULT_SCHOOL_SETTINGS.middleOfficeLine,
        academicYear: settings.academicYear,
      },
      classes: classBundles,
      staffAccounts: accounts.map((a) => ({
        id: a.id,
        username: a.username,
        normalizedUsername: a.normalizedUsername,
        displayName: a.displayName,
        role: a.role,
        assignedClassIds: a.assignedClassIds,
        ...(a.assignedSubjectIdsByClass ? { assignedSubjectIdsByClass: a.assignedSubjectIdsByClass } : {}),
        currentCredHash: a.currentCredHash,
        active: a.active,
      })),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'backup');
  }
}

export async function restoreSchoolBackup(
  payload: SchoolBackupPayload,
  staff: StaffMember,
): Promise<void> {
  const actorName = cleanText(staff.displayName || staff.email, MAX_LENGTHS.DISPLAY_NAME);
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  ops.push((batch) =>
    batch.set(doc(db, 'schoolSettings', 'main'), {
      schoolName: cleanText(payload.settings.schoolName, MAX_LENGTHS.SCHOOL_NAME),
      ministryLine: cleanText(payload.settings.ministryLine, MAX_LENGTHS.MINISTRY_LINE),
      localityLine: cleanText(payload.settings.localityLine, MAX_LENGTHS.LOCALITY_LINE),
      officeLine: cleanText(payload.settings.officeLine, MAX_LENGTHS.OFFICE_LINE),
      middleSchoolName: cleanText(
        payload.settings.middleSchoolName || DEFAULT_SCHOOL_SETTINGS.middleSchoolName!,
        MAX_LENGTHS.SCHOOL_NAME,
      ),
      middleOfficeLine: cleanText(
        payload.settings.middleOfficeLine || DEFAULT_SCHOOL_SETTINGS.middleOfficeLine!,
        MAX_LENGTHS.OFFICE_LINE,
      ),
      academicYear: cleanText(payload.settings.academicYear, MAX_LENGTHS.ACADEMIC_YEAR),
      updatedAt: serverTimestamp(),
      updatedBy: staff.uid,
    }),
  );

  try {
    if (payload.staffAccounts && payload.staffAccounts.length > 0) {
      const existingAccSnap = await getDocs(query(collection(db, 'staffAccounts'), limit(200)));
      const existingAccMap = new Map(existingAccSnap.docs.map((d) => [d.id, d.data() as StaffAccount]));

      for (const acc of payload.staffAccounts) {
        const accRef = doc(db, 'staffAccounts', acc.id);
        const authRef = doc(db, 'staffAuth', acc.currentCredHash);
        const cleanUser = cleanText(acc.username, MAX_LENGTHS.USERNAME);
        const normUser = normalizeLoginUsername(acc.normalizedUsername || cleanUser);
        const cleanDisplay = cleanText(acc.displayName, MAX_LENGTHS.DISPLAY_NAME);
        const normSubjMap =
          acc.role === 'teacher' ? normalizeAssignedSubjectMap(acc.assignedSubjectIdsByClass) : {};
        const classIds =
          acc.role === 'teacher'
            ? Object.keys(normSubjMap)
            : (acc.assignedClassIds || []).slice(0, MAX_LENGTHS.ASSIGNED_CLASSES);

        const prevAcc = existingAccMap.get(acc.id);
        if (prevAcc) {
          const accPatch: Record<string, unknown> = {
            username: cleanUser,
            normalizedUsername: normUser,
            displayName: cleanDisplay,
            role: acc.role,
            assignedClassIds: classIds,
            currentCredHash: acc.currentCredHash,
            active: Boolean(acc.active),
            updatedAt: serverTimestamp(),
          };
          if (acc.role === 'teacher') {
            accPatch.assignedSubjectIdsByClass = normSubjMap;
          } else if (prevAcc.assignedSubjectIdsByClass !== undefined) {
            accPatch.assignedSubjectIdsByClass = deleteField();
          }
          ops.push((batch) => batch.update(accRef, accPatch));
        } else {
          const accNew: Record<string, unknown> = {
            username: cleanUser,
            normalizedUsername: normUser,
            displayName: cleanDisplay,
            role: acc.role,
            assignedClassIds: classIds,
            currentCredHash: acc.currentCredHash,
            active: Boolean(acc.active),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            createdBy: staff.uid,
          };
          if (acc.role === 'teacher') {
            accNew.assignedSubjectIdsByClass = normSubjMap;
          }
          ops.push((batch) => batch.set(accRef, accNew));
        }

        const existingAuth = await getDoc(authRef);
        if (existingAuth.exists()) {
          const authPatch: Record<string, unknown> = {
            username: cleanUser,
            displayName: cleanDisplay,
            role: acc.role,
            assignedClassIds: classIds,
            active: Boolean(acc.active),
            updatedAt: serverTimestamp(),
          };
          if (acc.role === 'teacher') {
            authPatch.assignedSubjectIdsByClass = normSubjMap;
          } else if ((existingAuth.data() as StaffAuthLookup).assignedSubjectIdsByClass !== undefined) {
            authPatch.assignedSubjectIdsByClass = deleteField();
          }
          ops.push((batch) => batch.update(authRef, authPatch));
        } else {
          const authNew: Record<string, unknown> = {
            accountId: acc.id,
            username: cleanUser,
            displayName: cleanDisplay,
            role: acc.role,
            assignedClassIds: classIds,
            active: Boolean(acc.active),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (acc.role === 'teacher') {
            authNew.assignedSubjectIdsByClass = normSubjMap;
          }
          ops.push((batch) => batch.set(authRef, authNew));
        }
      }
    }

    for (const cls of payload.classes) {
      const classRef = doc(db, 'classes', cls.id);
      const classSnap = await getDoc(classRef);
      const existingSubjectIds = new Set<string>();
      const existingStudentIds = new Set<string>();
      const existingScoreIds = new Set<string>();

      if (classSnap.exists()) {
        const [subjSnap, studSnap, scoreSnap] = await Promise.all([
          getDocs(query(collection(db, 'classes', cls.id, 'subjects'), limit(100))),
          getDocs(query(collection(db, 'classes', cls.id, 'students'), limit(500))),
          getDocs(query(collection(db, 'classes', cls.id, 'scores'), limit(1000))),
        ]);
        subjSnap.docs.forEach((d) => existingSubjectIds.add(d.id));
        studSnap.docs.forEach((d) => existingStudentIds.add(d.id));
        scoreSnap.docs.forEach((d) => existingScoreIds.add(d.id));

        ops.push((batch) =>
          batch.update(classRef, {
            name: cleanText(cls.name, MAX_LENGTHS.CLASS_NAME),
            stage: cls.stage === 'middle' ? 'middle' : 'primary',
            order: Number(cls.order) || 0,
            updatedAt: serverTimestamp(),
          }),
        );
      } else {
        ops.push((batch) =>
          batch.set(classRef, {
            name: cleanText(cls.name, MAX_LENGTHS.CLASS_NAME),
            stage: cls.stage === 'middle' ? 'middle' : 'primary',
            order: Number(cls.order) || 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );
      }

      if (typeof cls.lockedFirst === 'boolean') {
        ops.push((batch) =>
          batch.set(doc(db, 'classes', cls.id, 'termLocks', 'first'), {
            term: 'first',
            locked: cls.lockedFirst,
            lockedByUid: staff.uid,
            lockedByName: actorName,
            updatedAt: serverTimestamp(),
          }),
        );
      }
      if (typeof cls.lockedLast === 'boolean') {
        ops.push((batch) =>
          batch.set(doc(db, 'classes', cls.id, 'termLocks', 'last'), {
            term: 'last',
            locked: cls.lockedLast,
            lockedByUid: staff.uid,
            lockedByName: actorName,
            updatedAt: serverTimestamp(),
          }),
        );
      }

      for (const s of cls.subjects) {
        const ref = doc(db, 'classes', cls.id, 'subjects', s.id);
        if (existingSubjectIds.has(s.id)) {
          ops.push((batch) =>
            batch.update(ref, {
              name: cleanText(s.name, MAX_LENGTHS.SUBJECT_NAME),
              maxFirst: Number(s.maxFirst),
              maxLast: Number(s.maxLast),
              order: Number(s.order) || 0,
              updatedAt: serverTimestamp(),
            }),
          );
        } else {
          ops.push((batch) =>
            batch.set(ref, {
              name: cleanText(s.name, MAX_LENGTHS.SUBJECT_NAME),
              maxFirst: Number(s.maxFirst),
              maxLast: Number(s.maxLast),
              order: Number(s.order) || 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
          );
        }
      }

      for (const st of cls.students) {
        const ref = doc(db, 'classes', cls.id, 'students', st.id);
        if (existingStudentIds.has(st.id)) {
          ops.push((batch) =>
            batch.update(ref, {
              name: cleanText(st.name, MAX_LENGTHS.STUDENT_NAME),
              order: Number(st.order) || 0,
              updatedAt: serverTimestamp(),
            }),
          );
        } else {
          ops.push((batch) =>
            batch.set(ref, {
              name: cleanText(st.name, MAX_LENGTHS.STUDENT_NAME),
              order: Number(st.order) || 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
          );
        }
      }

      for (const sc of cls.scores) {
        if (sc.term !== 'first' && sc.term !== 'last') continue;
        const scoreId = `${sc.studentId}_${sc.term}`;
        const ref = doc(db, 'classes', cls.id, 'scores', scoreId);
        if (existingScoreIds.has(scoreId)) {
          ops.push((batch) =>
            batch.update(ref, {
              values: sc.values || {},
              notes: cleanText(sc.notes || '', MAX_LENGTHS.NOTES),
              updatedByUid: staff.uid,
              updatedByName: actorName,
              updatedAt: serverTimestamp(),
            }),
          );
        } else {
          ops.push((batch) =>
            batch.set(ref, {
              studentId: sc.studentId,
              term: sc.term,
              values: sc.values || {},
              notes: cleanText(sc.notes || '', MAX_LENGTHS.NOTES),
              updatedByUid: staff.uid,
              updatedByName: actorName,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
          );
        }
      }
    }

    for (let i = 0; i < ops.length; i += 350) {
      const batch = writeBatch(db);
      ops.slice(i, i + 350).forEach((fn) => fn(batch));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'restoreBackup');
  }
}

export async function buildOfflineDesktopSnapshot(
  settings: SchoolSettings,
  classes: SchoolClass[],
): Promise<SchoolBackupPayload> {
  try {
    const classBundles = await Promise.all(
      classes.map(async (cls) => {
        const [subjSnap, studSnap, scoreSnap, lockSnap] = await Promise.all([
          getDocs(query(collection(db, 'classes', cls.id, 'subjects'), orderBy('order', 'asc'), limit(100))),
          getDocs(query(collection(db, 'classes', cls.id, 'students'), orderBy('order', 'asc'), limit(500))),
          getDocs(query(collection(db, 'classes', cls.id, 'scores'), limit(1000))),
          getDocs(query(collection(db, 'classes', cls.id, 'termLocks'), limit(4))),
        ]);

        const lockMap: Record<string, boolean> = {};
        lockSnap.docs.forEach((d) => {
          lockMap[d.id] = Boolean((d.data() as TermLock).locked);
        });

        return {
          id: cls.id,
          name: cls.name,
          stage: cls.stage || 'primary',
          order: cls.order,
          lockedFirst: Boolean(lockMap.first),
          lockedLast: Boolean(lockMap.last),
          subjects: subjSnap.docs.map((d) => {
            const data = d.data() as Omit<Subject, 'id'>;
            return {
              id: d.id,
              name: data.name,
              maxFirst: data.maxFirst,
              maxLast: data.maxLast,
              order: data.order,
            };
          }),
          students: studSnap.docs.map((d) => {
            const data = d.data() as Omit<Student, 'id'>;
            return { id: d.id, name: data.name, order: data.order };
          }),
          scores: scoreSnap.docs.map((d) => {
            const data = d.data() as Omit<ScoreRecord, 'id'>;
            return {
              studentId: data.studentId,
              term: data.term,
              values: data.values || {},
              notes: data.notes || '',
            };
          }),
        };
      }),
    );

    return {
      version: 4,
      exportedAt: new Date().toISOString(),
      settings: {
        schoolName: settings.schoolName,
        ministryLine: settings.ministryLine,
        localityLine: settings.localityLine,
        officeLine: settings.officeLine,
        middleSchoolName: settings.middleSchoolName || DEFAULT_SCHOOL_SETTINGS.middleSchoolName,
        middleOfficeLine: settings.middleOfficeLine || DEFAULT_SCHOOL_SETTINGS.middleOfficeLine,
        academicYear: settings.academicYear,
      },
      classes: classBundles,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'offlineSnapshot');
  }
}

export interface OfflineSyncResult {
  syncedClasses: number;
  addedClasses: number;
  addedSubjects: number;
  addedStudents: number;
  renamedStudents: number;
  savedScores: number;
  skippedClasses: number;
  skippedLockedTerms: number;
}

export async function syncOfflinePackageToFirestore(
  payload: SchoolBackupPayload,
  staff: StaffMember,
  assignedClassIds: string[],
  existingClasses: SchoolClass[],
): Promise<OfflineSyncResult> {
  if (staff.role === 'teacher') {
    throw new Error('المزامنة عبر نسخة الكمبيوتر غير متاحة لحساب معلم المادة.');
  }
  const canManageAcademics = staff.role === 'admin' || staff.role === 'deputy';
  const actorName = cleanText(
    staff.displayName || staff.username || staff.email || 'مستخدم',
    MAX_LENGTHS.DISPLAY_NAME,
  );

  const result: OfflineSyncResult = {
    syncedClasses: 0,
    addedClasses: 0,
    addedSubjects: 0,
    addedStudents: 0,
    renamedStudents: 0,
    savedScores: 0,
    skippedClasses: 0,
    skippedLockedTerms: 0,
  };

  const phase1Ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  const phase2Ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  const classById = new Map(existingClasses.map((c) => [c.id, c]));
  const classByName = new Map(existingClasses.map((c) => [normalizeArabicText(c.name), c]));
  let maxClassOrder = existingClasses.reduce((m, c) => Math.max(m, Number(c.order) || 0), 0);

  try {
    for (const incCls of payload.classes) {
      const cleanClsName = cleanText(incCls.name, MAX_LENGTHS.CLASS_NAME);
      if (!cleanClsName) continue;

      const matchedClass =
        classById.get(incCls.id) || classByName.get(normalizeArabicText(cleanClsName)) || null;

      let targetClassId = '';
      if (matchedClass) {
        if (staff.role === 'guide' && !assignedClassIds.includes(matchedClass.id)) {
          result.skippedClasses += 1;
          continue;
        }
        targetClassId = matchedClass.id;
      } else {
        if (!canManageAcademics) {
          result.skippedClasses += 1;
          continue;
        }
        targetClassId =
          PATTERNS.ID.test(incCls.id) && !classById.has(incCls.id) ? incCls.id : makeSafeId('c');
        maxClassOrder += 1;
        const classStage: SchoolStage = incCls.stage === 'middle' ? 'middle' : 'primary';
        const newClassObj: SchoolClass = {
          id: targetClassId,
          name: cleanClsName,
          stage: classStage,
          order: Number(incCls.order) || maxClassOrder,
        };
        classById.set(targetClassId, newClassObj);
        classByName.set(normalizeArabicText(cleanClsName), newClassObj);
        phase1Ops.push((batch) =>
          batch.set(doc(db, 'classes', targetClassId), {
            name: cleanClsName,
            stage: classStage,
            order: newClassObj.order,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );
        result.addedClasses += 1;
      }

      result.syncedClasses += 1;

      const existingSubjects: Subject[] = [];
      const existingStudents: Student[] = [];
      const existingScoresMap = new Map<string, ScoreRecord>();
      const lockedTerms: Record<TermKey, boolean> = { first: false, last: false };

      if (matchedClass) {
        const [subjSnap, studSnap, scoreSnap, lockSnap] = await Promise.all([
          getDocs(query(collection(db, 'classes', targetClassId, 'subjects'), orderBy('order', 'asc'), limit(100))),
          getDocs(query(collection(db, 'classes', targetClassId, 'students'), orderBy('order', 'asc'), limit(500))),
          getDocs(query(collection(db, 'classes', targetClassId, 'scores'), limit(1000))),
          getDocs(query(collection(db, 'classes', targetClassId, 'termLocks'), limit(4))),
        ]);
        subjSnap.docs.forEach((d) =>
          existingSubjects.push({ id: d.id, ...(d.data() as Omit<Subject, 'id'>) }),
        );
        studSnap.docs.forEach((d) =>
          existingStudents.push({ id: d.id, ...(d.data() as Omit<Student, 'id'>) }),
        );
        scoreSnap.docs.forEach((d) => {
          existingScoresMap.set(d.id, { id: d.id, ...(d.data() as Omit<ScoreRecord, 'id'>) });
        });
        lockSnap.docs.forEach((d) => {
          if (d.id === 'first' || d.id === 'last') {
            lockedTerms[d.id] = Boolean((d.data() as TermLock).locked);
          }
        });
      }

      // Map incoming subjects -> target Firestore subject IDs & metadata
      const subjById = new Map(existingSubjects.map((s) => [s.id, s]));
      const subjByName = new Map(existingSubjects.map((s) => [normalizeArabicText(s.name), s]));
      const subjectIdMap = new Map<string, Subject>();
      let maxSubjOrder = existingSubjects.reduce((m, s) => Math.max(m, Number(s.order) || 0), 0);

      for (const incSubj of incCls.subjects) {
        const cleanSubjName = cleanText(incSubj.name, MAX_LENGTHS.SUBJECT_NAME);
        if (!cleanSubjName) continue;
        const matchedSubj =
          subjById.get(incSubj.id) || subjByName.get(normalizeArabicText(cleanSubjName)) || null;
        if (matchedSubj) {
          subjectIdMap.set(incSubj.id, matchedSubj);
        } else if (canManageAcademics) {
          const newSubjId =
            PATTERNS.ID.test(incSubj.id) && !subjById.has(incSubj.id) ? incSubj.id : makeSafeId('s');
          maxSubjOrder += 1;
          const m1 = Number(incSubj.maxFirst) > 0 && Number(incSubj.maxFirst) <= 1000 ? Number(incSubj.maxFirst) : 50;
          const m2 = Number(incSubj.maxLast) > 0 && Number(incSubj.maxLast) <= 1000 ? Number(incSubj.maxLast) : 50;
          const createdSubj: Subject = {
            id: newSubjId,
            name: cleanSubjName,
            maxFirst: m1,
            maxLast: m2,
            order: Number(incSubj.order) || maxSubjOrder,
          };
          subjById.set(newSubjId, createdSubj);
          subjByName.set(normalizeArabicText(cleanSubjName), createdSubj);
          subjectIdMap.set(incSubj.id, createdSubj);
          phase1Ops.push((batch) =>
            batch.set(doc(db, 'classes', targetClassId, 'subjects', newSubjId), {
              name: createdSubj.name,
              maxFirst: createdSubj.maxFirst,
              maxLast: createdSubj.maxLast,
              order: createdSubj.order,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
          );
          result.addedSubjects += 1;
        }
      }

      // Map incoming students -> target Firestore student IDs
      const studById = new Map(existingStudents.map((st) => [st.id, st]));
      const studByName = new Map(existingStudents.map((st) => [normalizeArabicText(st.name), st]));
      const studentIdMap = new Map<string, string>();
      let maxStudOrder = existingStudents.reduce((m, st) => Math.max(m, Number(st.order) || 0), 0);

      for (const incSt of incCls.students) {
        const cleanStName = cleanText(incSt.name, MAX_LENGTHS.STUDENT_NAME);
        if (!cleanStName) continue;

        const byIdMatch = studById.get(incSt.id);
        if (byIdMatch) {
          studentIdMap.set(incSt.id, byIdMatch.id);
          if (byIdMatch.name.trim() !== cleanStName) {
            phase1Ops.push((batch) =>
              batch.update(doc(db, 'classes', targetClassId, 'students', byIdMatch.id), {
                name: cleanStName,
                updatedAt: serverTimestamp(),
              }),
            );
            result.renamedStudents += 1;
          }
          continue;
        }

        const byNameMatch = studByName.get(normalizeArabicText(cleanStName));
        if (byNameMatch) {
          studentIdMap.set(incSt.id, byNameMatch.id);
          continue;
        }

        const newStId =
          PATTERNS.ID.test(incSt.id) && !studById.has(incSt.id) ? incSt.id : makeSafeId('st');
        maxStudOrder += 1;
        const createdSt: Student = {
          id: newStId,
          name: cleanStName,
          order: Number(incSt.order) || maxStudOrder,
        };
        studById.set(newStId, createdSt);
        studByName.set(normalizeArabicText(cleanStName), createdSt);
        studentIdMap.set(incSt.id, newStId);
        phase1Ops.push((batch) =>
          batch.set(doc(db, 'classes', targetClassId, 'students', newStId), {
            name: createdSt.name,
            order: createdSt.order,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );
        result.addedStudents += 1;
      }

      // Sync scores safely (Phase 2 so newly created students exist in Firestore)
      for (const incScore of incCls.scores) {
        if (incScore.term !== 'first' && incScore.term !== 'last') continue;
        const targetStudentId = studentIdMap.get(incScore.studentId);
        if (!targetStudentId) continue;

        if (staff.role !== 'admin' && staff.role !== 'deputy' && lockedTerms[incScore.term]) {
          result.skippedLockedTerms += 1;
          continue;
        }

        const translatedValues: Record<string, number> = {};
        for (const [rawSubjId, rawNum] of Object.entries(incScore.values || {})) {
          const targetSubj = subjectIdMap.get(rawSubjId) || subjById.get(rawSubjId);
          if (!targetSubj) continue;
          const maxVal = subjectMaxForTerm(targetSubj, incScore.term);
          if (typeof rawNum === 'number' && Number.isFinite(rawNum) && rawNum >= 0 && rawNum <= maxVal) {
            translatedValues[targetSubj.id] = rawNum;
          }
        }

        const cleanNotes = cleanText(incScore.notes || '', MAX_LENGTHS.NOTES);
        const scoreId = `${targetStudentId}_${incScore.term}`;
        const existingScore = existingScoresMap.get(scoreId);

        if (Object.keys(translatedValues).length === 0 && !cleanNotes && !existingScore) {
          continue;
        }

        const mergedValues = { ...(existingScore?.values || {}), ...translatedValues };
        const finalNotes = cleanNotes || existingScore?.notes || '';

        if (existingScore) {
          const prevValuesStr = JSON.stringify(existingScore.values || {});
          const nextValuesStr = JSON.stringify(mergedValues);
          if (prevValuesStr === nextValuesStr && (existingScore.notes || '') === finalNotes) {
            continue;
          }
          phase2Ops.push((batch) =>
            batch.update(doc(db, 'classes', targetClassId, 'scores', scoreId), {
              values: mergedValues,
              notes: finalNotes,
              updatedByUid: staff.uid,
              updatedByName: actorName,
              updatedAt: serverTimestamp(),
            }),
          );
        } else {
          phase2Ops.push((batch) =>
            batch.set(doc(db, 'classes', targetClassId, 'scores', scoreId), {
              studentId: targetStudentId,
              term: incScore.term,
              values: mergedValues,
              notes: finalNotes,
              updatedByUid: staff.uid,
              updatedByName: actorName,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
          );
        }
        result.savedScores += 1;
      }
    }

    for (let i = 0; i < phase1Ops.length; i += 300) {
      const batch = writeBatch(db);
      phase1Ops.slice(i, i + 300).forEach((fn) => fn(batch));
      await batch.commit();
    }

    for (let i = 0; i < phase2Ops.length; i += 300) {
      const batch = writeBatch(db);
      phase2Ops.slice(i, i + 300).forEach((fn) => fn(batch));
      await batch.commit();
    }

    void logAuditEvent(
      staff,
      'مزامنة من نسخة الكمبيوتر',
      `صفوف: ${result.syncedClasses}، طلاب مضافون: ${result.addedStudents}، درجات محدثة: ${result.savedScores}`,
    );

    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'offlineSync');
  }
}
