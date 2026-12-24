import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup } from 'firebase/auth';
import {
  BarChart3,
  ClipboardPenLine,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Menu,
  Settings,
  X,
} from 'lucide-react';
import { AdminView } from './components/AdminView';
import { AuthGate, SchoolCrest } from './components/AuthGate';
import { ChangePasscodeDialog } from './components/ChangePasscodeDialog';
import { ConfirmDialog, type ConfirmState } from './components/ConfirmDialog';
import { FeedbackToast, type ToastMessage } from './components/FeedbackToast';
import { GoogleWorkspaceDialog } from './components/GoogleWorkspaceDialog';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OfflineSyncDialog } from './components/OfflineSyncDialog';
import { PrintViews, type PrintTarget } from './components/PrintViews';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ResultsView } from './components/ResultsView';
import { ScoreEntryView } from './components/ScoreEntryView';
import { TeacherScoreEntryView } from './components/TeacherScoreEntryView';
import {
  cacheAccessTokenFromCredential,
  clearWorkspaceAccessToken,
} from './lib/workspaceAuth';
import {
  auth,
  flushPendingWritesToServer,
  getReadableFirestoreMessage,
  googleProvider,
  syncFirestoreNetworkState,
  testConnection,
} from './lib/firebase';
import { hasPendingOfflineWrites, setOnlineStatus } from './lib/offlineSyncState';
import {
  computeClassTermSummary,
  resolveHeaderForClass,
  stageDisplayName,
  termDisplayName,
} from './lib/grading';
import {
  logAuditEvent,
  resolveUserSession,
  signInWithStaffCredentials,
  signOutCleanly,
  subscribeAuditLogs,
  subscribeClassBundle,
  subscribeClassesForAdmin,
  subscribeClassesForGuide,
  subscribeSchoolSettings,
  subscribeStaffAccounts,
  toggleTermLock,
} from './services/firestoreService';
import {
  DEFAULT_SCHOOL_SETTINGS,
  type AppView,
  type AuditLogEntry,
  type SchoolClass,
  type SchoolSettings,
  type ScoreRecord,
  type SessionState,
  type StaffAccount,
  type Student,
  type Subject,
  type TermKey,
  type TermLock,
} from './types/school';

const CACHED_SESSION_KEY = 'alharam_cached_session_v1';

function readCachedAuthorizedSession(uid: string): SessionState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CACHED_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionState;
    if (parsed?.status === 'authorized' && parsed.staff?.uid === uid) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function saveCachedAuthorizedSession(state: SessionState): void {
  if (typeof window === 'undefined') return;
  try {
    if (state.status === 'authorized') {
      window.localStorage.setItem(CACHED_SESSION_KEY, JSON.stringify(state));
    } else {
      window.localStorage.removeItem(CACHED_SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function clearCachedAuthorizedSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(CACHED_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const [session, setSession] = useState<SessionState>({ status: 'loading' });
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [view, setView] = useState<AppView>('scores');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [settings, setSettings] = useState<SchoolSettings>(DEFAULT_SCHOOL_SETTINGS);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [term, setTerm] = useState<TermKey>('first');

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [scores, setScores] = useState<ScoreRecord[]>([]);
  const [termLocks, setTermLocks] = useState<Record<TermKey, TermLock | null>>({
    first: null,
    last: null,
  });
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [passcodeDialogOpen, setPasscodeDialogOpen] = useState(false);
  const [offlineSyncOpen, setOfflineSyncOpen] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [printTarget, setPrintTarget] = useState<PrintTarget>(null);
  const staffSignInPendingRef = useRef(false);

  const pushToast = useCallback((kind: 'success' | 'error' | 'info', text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    const displayText =
      kind === 'error' && text.trim().startsWith('{')
        ? getReadableFirestoreMessage(text, 'حدث خطأ أثناء الاتصال بقاعدة البيانات.')
        : text;
    setToasts((prev) => [...prev, { id, kind, text: displayText }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Verify Firestore connectivity on startup & continuously auto-sync pending writes
  useEffect(() => {
    let active = true;
    let lastResumeSyncAt = 0;

    const runProbe = async (force = false, runConnectionTest = true) => {
      const online = typeof navigator === 'undefined' ? true : navigator.onLine;
      setOnlineStatus(online);
      await syncFirestoreNetworkState(online);
      if (online && hasPendingOfflineWrites()) {
        const synced = await flushPendingWritesToServer();
        if (active && synced) {
          pushToast('success', 'تمت المزامنة التلقائية لجميع التعديلات المحفوظة محلياً.');
        }
      }
      if (runConnectionTest) {
        await testConnection(force);
      }
    };

    void runProbe(false, true);

    const handleOnline = () => {
      void runProbe(true, true);
    };
    const handleOffline = () => {
      setOnlineStatus(false);
      void syncFirestoreNetworkState(false);
    };
    const handleResume = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastResumeSyncAt < 2000) return;
      lastResumeSyncAt = now;
      if (navigator.onLine) {
        void runProbe(false, false);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('focus', handleResume);
    window.addEventListener('pageshow', handleResume);
    document.addEventListener('visibilitychange', handleResume);

    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('pageshow', handleResume);
      document.removeEventListener('visibilitychange', handleResume);
    };
  }, [pushToast]);

  // Firebase Auth listener -> resolves Admin (Google) or Deputy/Guide/Teacher (StaffSession)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser && firebaseUser.isAnonymous && staffSignInPendingRef.current) {
        return;
      }
      if (!firebaseUser) {
        clearWorkspaceAccessToken();
        clearCachedAuthorizedSession();
        setSession({ status: 'signed_out' });
        setClasses([]);
        setSubjects([]);
        setStudents([]);
        setScores([]);
        setTermLocks({ first: null, last: null });
        setStaffAccounts([]);
        setAuditLogs([]);
        return;
      }

      const online = typeof navigator === 'undefined' ? true : navigator.onLine;
      if (!online) {
        await syncFirestoreNetworkState(false);
      }

      setSession({ status: 'loading' });
      try {
        const resolved = await resolveUserSession(firebaseUser);
        setAuthError(null);
        setSession(resolved);
        saveCachedAuthorizedSession(resolved);
        if (resolved.status === 'authorized' && resolved.staff.role === 'teacher') {
          setView('scores');
        } else if (resolved.status === 'authorized' && resolved.staff.role === 'guide') {
          setView((prev) => (prev === 'admin' ? 'scores' : prev));
        }
      } catch (err) {
        const cached = !online ? readCachedAuthorizedSession(firebaseUser.uid) : null;
        if (cached && cached.status === 'authorized') {
          setAuthError(null);
          setSession(cached);
          if (cached.staff.role === 'teacher') {
            setView('scores');
          } else if (cached.staff.role === 'guide') {
            setView((prev) => (prev === 'admin' ? 'scores' : prev));
          }
          return;
        }
        setAuthError(getReadableFirestoreMessage(err, 'تعذر التحقق من صلاحيات الحساب.'));
        setSession({ status: 'signed_out' });
      }
    });

    return () => unsub();
  }, []);

  // Subscribe to school settings, classes, staffAccounts, and auditLogs when authorized
  useEffect(() => {
    if (session.status !== 'authorized') return;

    const unsubSettings = subscribeSchoolSettings(setSettings);
    let unsubClasses: () => void = () => {};
    let unsubAccounts: () => void = () => {};
    let unsubLogs: () => void = () => {};

    if (session.staff.role === 'admin' || session.staff.role === 'deputy') {
      unsubClasses = subscribeClassesForAdmin(setClasses);
      unsubAccounts = subscribeStaffAccounts(setStaffAccounts);
      unsubLogs = subscribeAuditLogs(setAuditLogs);
    } else {
      unsubClasses = subscribeClassesForGuide(session.assignedClassIds, setClasses);
      setStaffAccounts([]);
      setAuditLogs([]);
    }

    return () => {
      unsubSettings();
      unsubClasses();
      unsubAccounts();
      unsubLogs();
    };
  }, [session]);

  // Keep selectedClassId valid across real-time updates
  useEffect(() => {
    if (classes.length === 0) {
      setSelectedClassId('');
      setSubjects([]);
      setStudents([]);
      setScores([]);
      setTermLocks({ first: null, last: null });
      return;
    }
    if (!classes.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(classes[0].id);
    }
  }, [classes, selectedClassId]);

  // Subscribe to subjects, students, scores, and term locks of the active class
  useEffect(() => {
    if (session.status !== 'authorized' || !selectedClassId) {
      setSubjects([]);
      setStudents([]);
      setScores([]);
      setTermLocks({ first: null, last: null });
      return;
    }

    const unsub = subscribeClassBundle(
      selectedClassId,
      setSubjects,
      setStudents,
      setScores,
      setTermLocks,
    );
    return () => unsub();
  }, [session.status, selectedClassId]);

  // Trigger native A4 print reliably after PrintViews renders
  useEffect(() => {
    if (!printTarget) return;

    const handleAfterPrint = () => {
      setPrintTarget(null);
    };

    window.addEventListener('afterprint', handleAfterPrint);
    const timerId = window.setTimeout(() => {
      window.print();
    }, 80);

    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      window.clearTimeout(timerId);
    };
  }, [printTarget]);

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || null,
    [classes, selectedClassId],
  );

  const summary = useMemo(
    () => computeClassTermSummary(students, subjects, scores, term),
    [students, subjects, scores, term],
  );

  const activeHeader = useMemo(
    () => resolveHeaderForClass(settings, selectedClass),
    [settings, selectedClass],
  );

  const isCurrentTermLocked = Boolean(termLocks[term]?.locked);

  const assignedGuideName = useMemo(
    () =>
      staffAccounts.find(
        (a) => a.role === 'guide' && a.active && a.assignedClassIds.includes(selectedClassId),
      )?.displayName,
    [staffAccounts, selectedClassId],
  );

  async function handleGoogleSignIn() {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      cacheAccessTokenFromCredential(result);
    } catch (err) {
      setAuthError(
        getReadableFirestoreMessage(
          err,
          'تعذر إتمام تسجيل الدخول بحساب Google. يرجى المحاولة مرة أخرى.',
        ),
      );
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleStaffSignIn(username: string, passcode: string) {
    setAuthError(null);
    setAuthBusy(true);
    staffSignInPendingRef.current = true;
    try {
      const resolved = await signInWithStaffCredentials(username, passcode);
      setSession(resolved);
      saveCachedAuthorizedSession(resolved);
      setView('scores');
    } catch (err) {
      setAuthError(
        getReadableFirestoreMessage(
          err,
          'تعذر تسجيل الدخول. تأكد من الاسم وكلمة السر.',
        ),
      );
    } finally {
      staffSignInPendingRef.current = false;
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    try {
      await signOutCleanly();
      clearWorkspaceAccessToken();
      clearCachedAuthorizedSession();
      setPasscodeDialogOpen(false);
      setOfflineSyncOpen(false);
      setWorkspaceOpen(false);
      setView('scores');
      setSelectedClassId('');
    } catch {
      pushToast('error', 'تعذر تسجيل الخروج.');
    }
  }

  async function handleExecuteConfirm() {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } catch (err) {
      pushToast('error', getReadableFirestoreMessage(err, 'تعذر تنفيذ العملية.'));
    } finally {
      setConfirmBusy(false);
    }
  }

  async function handleToggleTermLock() {
    if (
      !selectedClass ||
      session.status !== 'authorized' ||
      (session.staff.role !== 'admin' && session.staff.role !== 'deputy')
    )
      return;
    const nextLocked = !isCurrentTermLocked;
    try {
      const result = await toggleTermLock(selectedClass.id, term, nextLocked, session.staff);
      void logAuditEvent(
        session.staff,
        nextLocked ? 'اعتماد وقفل الفترة' : 'فتح الفترة للتعديل',
        `${selectedClass.name} — ${termDisplayName(term)}`,
        selectedClass.id,
      );
      pushToast(
        result.queuedOffline ? 'info' : 'success',
        result.queuedOffline
          ? nextLocked
            ? `تم قفل ${termDisplayName(term)} محلياً — ستتم المزامنة تلقائياً عند عودة الشبكة.`
            : `تم فتح ${termDisplayName(term)} محلياً — ستتم المزامنة تلقائياً عند عودة الشبكة.`
          : nextLocked
            ? `تم اعتماد وقفل ${termDisplayName(term)} لصف ${selectedClass.name}.`
            : `تم فتح ${termDisplayName(term)} للتعديل لصف ${selectedClass.name}.`,
      );
    } catch (err) {
      pushToast('error', getReadableFirestoreMessage(err, 'تعذر تغيير حالة اعتماد الفترة.'));
    }
  }

  if (session.status !== 'authorized') {
    return (
      <AuthGate
        session={session}
        authBusy={authBusy}
        authError={authError}
        onGoogleSignIn={() => {
          void handleGoogleSignIn();
        }}
        onStaffSignIn={handleStaffSignIn}
        onSignOut={() => {
          void handleSignOut();
        }}
      />
    );
  }

  const isAdmin = session.staff.role === 'admin';
  const hasFullAdmin = session.staff.role === 'admin' || session.staff.role === 'deputy';
  const isTeacher = session.staff.role === 'teacher';
  const canManageAcademics = hasFullAdmin;
  const roleLabel =
    session.staff.role === 'admin'
      ? 'المدير والمشرف'
      : session.staff.role === 'deputy'
        ? 'وكيل المدرسة (صلاحيات كاملة)'
        : session.staff.role === 'teacher'
          ? 'معلم مادة'
          : 'مرشد صف معتمد';

  const navItems: Array<{ id: AppView; label: string; icon: typeof ClipboardPenLine }> = isTeacher
    ? [{ id: 'scores', label: 'رصد درجات المواد', icon: ClipboardPenLine }]
    : [
        { id: 'scores', label: 'إدخال الدرجات', icon: ClipboardPenLine },
        { id: 'results', label: 'كشوف النتائج', icon: BarChart3 },
        ...(canManageAcademics
          ? [
              {
                id: 'admin' as const,
                label: 'لوحة الإدارة',
                icon: Settings,
              },
            ]
          : []),
      ];

  const activeView: AppView = isTeacher
    ? 'scores'
    : !canManageAcademics && view === 'admin'
      ? 'scores'
      : view;

  const teacherAssignedSubjects = isTeacher
    ? subjects.filter((s) => (session.assignedSubjectIdsByClass?.[selectedClassId] || []).includes(s.id))
    : subjects;

  return (
    <>
      <div className="no-print min-h-screen w-full max-w-full overflow-x-clip bg-slate-50 flex flex-col">
        {/* Top Bar: 3 distinct zones with clean whitespace */}
        <header className="bg-white border-b border-slate-200 sticky top-0 z-30 w-full overflow-x-clip">
          <div className="max-w-[1280px] w-full mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3 lg:gap-5">
            {/* Zone 1: Brand + Context */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="القائمة الرئيسية"
                className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
              <SchoolCrest className="w-9 h-9 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 truncate">
                  {activeHeader.schoolName}
                </div>
                <div className="text-xs text-slate-500 truncate">
                  العام الدراسي {settings.academicYear}
                </div>
              </div>
            </div>

            {/* Zone 2: Horizontal Primary Navigation (desktop) */}
            <nav className="hidden lg:flex items-center gap-1.5 shrink-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setView(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs xl:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#173f7b] text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: End Actions */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <PWAInstallButton compact />
              {!isTeacher && (
                <button
                  type="button"
                  onClick={() => setOfflineSyncOpen(true)}
                  aria-label="نسخة الكمبيوتر والمزامنة"
                  className="inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#173f7b] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Laptop className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden xl:inline">نسخة الكمبيوتر والمزامنة</span>
                </button>
              )}
              {!isAdmin && (
                <button
                  type="button"
                  onClick={() => setPasscodeDialogOpen(true)}
                  aria-label="تغيير كلمة السر"
                  className="inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#173f7b] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden xl:inline">تغيير كلمة السر</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>خروج</span>
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Drawer Navigation */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setView(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                    active ? 'bg-[#173f7b] text-white' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            {!isTeacher && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setOfflineSyncOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-[#173f7b] hover:bg-slate-100 cursor-pointer"
              >
                <Laptop className="w-4 h-4" />
                <span>نسخة الكمبيوتر والمزامنة</span>
              </button>
            )}
            {!isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setPasscodeDialogOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-[#173f7b] hover:bg-slate-100 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>تغيير كلمة السر</span>
              </button>
            )}
            <div className="pt-2 mt-2 border-t border-slate-100 text-xs text-slate-500">
              {session.staff.displayName} · {roleLabel}
            </div>
          </div>
        )}

        {/* Workspace Shell */}
        <div className="flex-1 max-w-[1280px] w-full mx-auto flex overflow-x-clip">
          {/* Fixed 248px Desktop Sidebar */}
          <aside className="hidden lg:flex w-[240px] shrink-0 border-l border-slate-200 bg-white flex-col justify-between p-5">
            <div className="space-y-6">
              <div>
                <div className="text-xs font-semibold text-slate-400 mb-2">أقسام النظام</div>
                <div className="space-y-1">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setView(item.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-slate-100 text-[#173f7b] font-semibold'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeView !== 'admin' && (
                <div>
                  <div className="text-xs font-semibold text-slate-400 mb-2">ملخص الصف الحالي</div>
                  {selectedClass ? (
                    <div className="text-xs text-slate-600 space-y-1.5">
                      <div className="font-semibold text-slate-900">{selectedClass.name}</div>
                      <div className="text-slate-500">{stageDisplayName(selectedClass.stage)}</div>
                      <div className="font-mono-num">الطلاب: {students.length}</div>
                      <div className="font-mono-num">
                        {isTeacher ? `موادك: ${teacherAssignedSubjects.length}` : `المواد: ${subjects.length}`}
                      </div>
                      {!isTeacher && (
                        <div className="font-mono-num">
                          المرصود مكتمل: {summary.completeCount} / {summary.totalStudents}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500">لا يوجد صف محدد</div>
                  )}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 text-xs">
              <div className="font-semibold text-slate-900 truncate">{session.staff.displayName}</div>
              <div className="text-slate-500 mt-0.5">{roleLabel}</div>
              <div className="text-slate-400 font-mono-num truncate mt-1" dir="ltr">
                {session.staff.email || session.staff.username}
              </div>
              {!isTeacher && (
                <button
                  type="button"
                  onClick={() => setOfflineSyncOpen(true)}
                  className="mt-3 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#173f7b] hover:bg-slate-50 cursor-pointer"
                >
                  <Laptop className="w-3.5 h-3.5" />
                  <span>نسخة الكمبيوتر والمزامنة</span>
                </button>
              )}
              {!isAdmin && (
                <button
                  type="button"
                  onClick={() => setPasscodeDialogOpen(true)}
                  className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#173f7b] hover:bg-slate-50 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>تغيير كلمة السر</span>
                </button>
              )}
            </div>
          </aside>

          {/* Main Content Area */}
          <main className="flex-1 min-w-0 max-w-full overflow-x-clip p-4 sm:p-6 space-y-6">
            {/* Shared Class + Term Selector Toolbar (hidden on Admin/Academic Dashboard) */}
            {activeView !== 'admin' && (
              <section className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 min-w-0 max-w-full">
                <div className="flex flex-wrap items-center gap-4 min-w-0">
                  <div>
                    <label htmlFor="class_picker" className="block text-xs font-semibold text-slate-500 mb-1">
                      الصف الدراسي
                    </label>
                    {classes.length === 0 ? (
                      <div className="text-sm font-medium text-slate-500">لا توجد صفوف متاحة</div>
                    ) : !canManageAcademics && !isTeacher && classes.length === 1 ? (
                      <div className="text-sm font-bold text-slate-900 py-1.5">{classes[0].name}</div>
                    ) : (
                      <select
                        id="class_picker"
                        value={selectedClassId}
                        onChange={(e) => setSelectedClassId(e.target.value)}
                        className="px-3 py-2 text-sm font-semibold border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25 min-w-[200px]"
                      >
                        {classes.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {cls.name} ({stageDisplayName(cls.stage)})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-slate-500 mb-1">الفترة الدراسية</span>
                    <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setTerm('first')}
                        className={`inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          term === 'first'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {termLocks.first?.locked && <Lock className="w-3 h-3 text-amber-600" />}
                        <span>الفترة الأولى</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTerm('last')}
                        className={`inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          term === 'last'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {termLocks.last?.locked && <Lock className="w-3 h-3 text-amber-600" />}
                        <span>الفترة الأخيرة</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-500 leading-relaxed">
                  <div>{activeHeader.ministryLine}</div>
                  <div>{activeHeader.localityLine} · {activeHeader.officeLine}</div>
                </div>
              </section>
            )}

            {/* Active Workspace View */}
            {activeView === 'scores' && (
              isTeacher ? (
                <TeacherScoreEntryView
                  schoolClass={selectedClass}
                  assignedSubjects={teacherAssignedSubjects}
                  students={students}
                  scores={scores}
                  term={term}
                  isTermLocked={isCurrentTermLocked}
                  staff={session.staff}
                  onToast={pushToast}
                />
              ) : (
                <ScoreEntryView
                  schoolClass={selectedClass}
                  subjects={subjects}
                  students={students}
                  scores={scores}
                  summary={summary}
                  term={term}
                  isTermLocked={isCurrentTermLocked}
                  staff={session.staff}
                  onToast={pushToast}
                  onGoAdmin={canManageAcademics ? () => setView('admin') : null}
                />
              )
            )}

            {activeView === 'results' && (
              <ResultsView
                schoolClass={selectedClass}
                subjects={subjects}
                summary={summary}
                term={term}
                termLock={termLocks[term]}
                isTermLocked={isCurrentTermLocked}
                settings={settings}
                staff={session.staff}
                guideName={assignedGuideName}
                onToggleLock={handleToggleTermLock}
                onPrintStudent={(studentId) => setPrintTarget({ type: 'student', studentId })}
                onPrintAll={() => setPrintTarget({ type: 'all-students' })}
                onPrintClass={() => setPrintTarget({ type: 'class' })}
                onPrintTarget={(target) => setPrintTarget(target)}
                onToast={pushToast}
              />
            )}

            {activeView === 'admin' && canManageAcademics && (
              <AdminView
                classes={classes}
                selectedClass={selectedClass}
                subjects={subjects}
                students={students}
                scores={scores}
                staffAccounts={staffAccounts}
                auditLogs={auditLogs}
                settings={settings}
                staff={session.staff}
                onSelectClass={setSelectedClassId}
                onToast={pushToast}
                onConfirm={setConfirmState}
                onOpenWorkspace={hasFullAdmin ? () => setWorkspaceOpen(true) : undefined}
              />
            )}
          </main>
        </div>

        <FeedbackToast toasts={toasts} onDismiss={dismissToast} />
        <ConfirmDialog
          state={confirmState}
          busy={confirmBusy}
          onConfirm={() => {
            void handleExecuteConfirm();
          }}
          onCancel={() => {
            if (!confirmBusy) setConfirmState(null);
          }}
        />
        {!isAdmin && (
          <ChangePasscodeDialog
            open={passcodeDialogOpen}
            staff={session.staff}
            onClose={() => setPasscodeDialogOpen(false)}
            onSuccess={() => pushToast('success', 'تم تحديث كلمة السر الخاصة بك بنجاح.')}
          />
        )}
        {!isTeacher && (
          <OfflineSyncDialog
            open={offlineSyncOpen}
            onClose={() => setOfflineSyncOpen(false)}
            settings={settings}
            classes={classes}
            staff={session.staff}
            assignedClassIds={session.assignedClassIds}
            onToast={pushToast}
          />
        )}
        {hasFullAdmin && (
          <GoogleWorkspaceDialog
            open={workspaceOpen}
            onClose={() => setWorkspaceOpen(false)}
            settings={settings}
            classes={classes}
            selectedClass={selectedClass}
            subjects={subjects}
            students={students}
            summary={summary}
            term={term}
            staffAccounts={staffAccounts}
            staff={session.staff}
            onToast={pushToast}
            onConfirm={setConfirmState}
          />
        )}
        <OfflineIndicator />
      </div>

      {/* Printable Official A4 Views (hidden on screen, rendered cleanly for window.print()) */}
      <PrintViews
        target={printTarget}
        schoolClass={selectedClass}
        subjects={subjects}
        summary={summary}
        term={term}
        termLock={termLocks[term]}
        settings={settings}
        guideName={assignedGuideName}
      />
    </>
  );
}
