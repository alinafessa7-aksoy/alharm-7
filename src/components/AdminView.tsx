import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  DatabaseBackup,
  Eye,
  EyeOff,
  History,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { exportBackupJson, validateBackupPayload } from '../lib/exporters';
import { getReadableFirestoreMessage } from '../lib/firebase';
import { stageDisplayName } from '../lib/grading';
import {
  addClass,
  addStudent,
  addSubject,
  buildFullSchoolBackup,
  deleteClassCascade,
  deleteStaffAccount,
  deleteStudentAndScores,
  deleteSubjectAndCleanScores,
  fetchSubjectsForAllClasses,
  logAuditEvent,
  restoreSchoolBackup,
  saveSchoolSettings,
  saveStaffAccount,
  seedStarterSchoolData,
  updateClassDetails,
  updateStudentName,
  updateSubject,
} from '../services/firestoreService';
import {
  DEFAULT_SCHOOL_SETTINGS,
  DEFAULT_STAFF_PASSCODE,
  MAX_LENGTHS,
  type AuditLogEntry,
  type SchoolClass,
  type SchoolSettings,
  type SchoolStage,
  type ScoreRecord,
  type StaffAccount,
  type StaffMember,
  type Student,
  type Subject,
} from '../types/school';
import type { ConfirmState } from './ConfirmDialog';

type AdminTab = 'academic' | 'staff' | 'settings' | 'logs';

function formatAuditTimestamp(raw: unknown): string {
  if (!raw) return 'الآن';
  try {
    const maybeTs = raw as { toDate?: () => Date; seconds?: number };
    const date =
      typeof maybeTs.toDate === 'function'
        ? maybeTs.toDate()
        : typeof maybeTs.seconds === 'number'
          ? new Date(maybeTs.seconds * 1000)
          : raw instanceof Date
            ? raw
            : null;
    if (!date || Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('ar-EG', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return '—';
  }
}

function roleDisplayName(role: StaffMember['role']): string {
  if (role === 'admin') return 'المدير';
  if (role === 'deputy') return 'الوكيل';
  if (role === 'teacher') return 'معلم مادة';
  return 'المرشد';
}

export function AdminView({
  classes,
  selectedClass,
  subjects,
  students,
  scores,
  staffAccounts,
  auditLogs,
  settings,
  staff,
  onSelectClass,
  onToast,
  onConfirm,
  onOpenWorkspace,
}: {
  classes: SchoolClass[];
  selectedClass: SchoolClass | null;
  subjects: Subject[];
  students: Student[];
  scores: ScoreRecord[];
  staffAccounts: StaffAccount[];
  auditLogs: AuditLogEntry[];
  settings: SchoolSettings;
  staff: StaffMember;
  onSelectClass: (id: string) => void;
  onToast: (kind: 'success' | 'error' | 'info', text: string) => void;
  onConfirm: (state: ConfirmState) => void;
  onOpenWorkspace?: () => void;
}) {
  const isAdmin = staff.role === 'admin' || staff.role === 'deputy';
  const [tab, setTab] = useState<AdminTab>('academic');
  const [expandedClassId, setExpandedClassId] = useState<string | null>(null);
  const [detailSection, setDetailSection] = useState<'subjects' | 'students' | null>(null);
  const [busy, setBusy] = useState(false);

  // Class form & inline edit
  const [newClassName, setNewClassName] = useState('');
  const [newClassStage, setNewClassStage] = useState<SchoolStage>('primary');
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [editingClassName, setEditingClassName] = useState('');
  const [editingClassStage, setEditingClassStage] = useState<SchoolStage>('primary');

  // Subject form & inline edit
  const [newSubjName, setNewSubjName] = useState('');
  const [newMaxFirst, setNewMaxFirst] = useState('50');
  const [newMaxLast, setNewMaxLast] = useState('50');
  const [editingSubjId, setEditingSubjId] = useState<string | null>(null);
  const [editingSubjDraft, setEditingSubjDraft] = useState({
    name: '',
    maxFirst: '50',
    maxLast: '50',
  });

  // Student form & bulk add & inline edit
  const [newStudentName, setNewStudentName] = useState('');
  const [bulkStudentsText, setBulkStudentsText] = useState('');
  const [showBulkBox, setShowBulkBox] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [editingStudentName, setEditingStudentName] = useState('');

  // Staff account form (Deputy / Class Guide / Subject Teacher)
  const [accountEditId, setAccountEditId] = useState<string | null>(null);
  const [accountUsername, setAccountUsername] = useState('');
  const [accountDisplayName, setAccountDisplayName] = useState('');
  const [accountRole, setAccountRole] = useState<'deputy' | 'guide' | 'teacher'>('guide');
  const [accountPasscode, setAccountPasscode] = useState<string>(DEFAULT_STAFF_PASSCODE);
  const [showPasscode, setShowPasscode] = useState(false);
  const [accountClasses, setAccountClasses] = useState<string[]>([]);
  const [accountSubjectMap, setAccountSubjectMap] = useState<Record<string, string[]>>({});
  const [accountActive, setAccountActive] = useState(true);
  const [classSubjectsMap, setClassSubjectsMap] = useState<Record<string, Subject[]>>({});
  const [loadingClassSubjects, setLoadingClassSubjects] = useState(false);
  const [showStaffForm, setShowStaffForm] = useState(false);

  // School settings form
  const [settingsDraft, setSettingsDraft] = useState<SchoolSettings>(settings);
  const [showSchoolHeaderForm, setShowSchoolHeaderForm] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSettingsDraft({
      ...DEFAULT_SCHOOL_SETTINGS,
      ...settings,
      middleSchoolName: settings.middleSchoolName || DEFAULT_SCHOOL_SETTINGS.middleSchoolName,
      middleOfficeLine: settings.middleOfficeLine || DEFAULT_SCHOOL_SETTINGS.middleOfficeLine,
    });
  }, [settings]);

  useEffect(() => {
    if (!isAdmin || tab !== 'staff' || classes.length === 0) return;
    let active = true;
    setLoadingClassSubjects(true);
    fetchSubjectsForAllClasses(classes)
      .then((map) => {
        if (active) setClassSubjectsMap(map);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingClassSubjects(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin, tab, classes]);

  async function handleSeedStarter() {
    setBusy(true);
    try {
      const id = await seedStarterSchoolData(staff.uid, isAdmin);
      void logAuditEvent(staff, 'تهيئة البيانات الافتراضية', 'تمت تهيئة الصف الأول الابتدائي والمواد الأساسية', id);
      onSelectClass(id);
      onToast('success', 'تمت تهيئة الصف الأول الابتدائي والمواد الأساسية بنجاح.');
    } catch (err) {
      onToast('error', getReadableFirestoreMessage(err, 'تعذرت التهيئة.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleAddClass(e: React.FormEvent) {
    e.preventDefault();
    const clean = newClassName.trim();
    if (!clean) return onToast('error', 'اكتب اسم الصف أولاً.');
    if (classes.some((c) => c.name.trim() === clean)) {
      return onToast('error', 'يوجد صف بهذا الاسم بالفعل.');
    }
    setBusy(true);
    try {
      const maxOrder = classes.reduce((m, c) => Math.max(m, c.order || 0), 0);
      const id = await addClass(clean, newClassStage, maxOrder + 1);
      void logAuditEvent(staff, 'إضافة صف', `${clean} (${stageDisplayName(newClassStage)})`, id);
      setNewClassName('');
      setNewClassStage('primary');
      onSelectClass(id);
      setExpandedClassId(id);
      setDetailSection(null);
      onToast('success', `تمت إضافة "${clean}". اختر المواد أو الطلاب لعرض تفاصيله.`);
    } catch (err) {
      onToast('error', getReadableFirestoreMessage(err, 'تعذرت إضافة الصف.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveClassDetails(classId: string) {
    const clean = editingClassName.trim();
    if (!clean) return onToast('error', 'اسم الصف مطلوب.');
    if (classes.some((c) => c.id !== classId && c.name.trim() === clean)) {
      return onToast('error', 'يوجد صف آخر بنفس الاسم.');
    }
    setBusy(true);
    try {
      await updateClassDetails(classId, clean, editingClassStage);
      void logAuditEvent(staff, 'تعديل صف', `${clean} (${stageDisplayName(editingClassStage)})`, classId);
      setEditingClassId(null);
      onToast('success', 'تم تحديث بيانات الصف.');
    } catch (err) {
      onToast('error', getReadableFirestoreMessage(err, 'تعذر التعديل.'));
    } finally {
      setBusy(false);
    }
  }

  function requestDeleteClass(cls: SchoolClass) {
    onConfirm({
      title: `حذف ${cls.name}`,
      description: 'سيؤدي حذف الصف إلى إزالة جميع طلابه ومواده ودرجاته بشكل نهائي من السحابة.',
      confirmLabel: 'تأكيد الحذف',
      danger: true,
      onConfirm: async () => {
        await deleteClassCascade(cls.id);
        if (expandedClassId === cls.id) {
          setExpandedClassId(null);
          setDetailSection(null);
        }
        void logAuditEvent(staff, 'حذف صف', cls.name, cls.id);
        onToast('success', `تم حذف "${cls.name}" وجميع بياناته.`);
      },
    });
  }

  async function handleAddSubject(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedClass) return;
    const clean = newSubjName.trim();
    const mf = Number(newMaxFirst);
    const ml = Number(newMaxLast);
    if (!clean) return onToast('error', 'اكتب اسم المادة.');
    if (subjects.some((s) => s.name.trim() === clean)) {
      return onToast('error', 'هذه المادة مضافة بالفعل لهذا الصف.');
    }
    setBusy(true);
    try {
      const maxOrder = subjects.reduce((m, s) => Math.max(m, s.order || 0), 0);
      await addSubject(selectedClass.id, clean, mf, ml, maxOrder + 1);
      void logAuditEvent(staff, 'إضافة مادة', `${clean} — ${selectedClass.name}`, selectedClass.id);
      setNewSubjName('');
      onToast('success', `تمت إضافة مادة "${clean}".`);
    } catch (err) {
      onToast('error', getReadableFirestoreMessage(err, 'تعذرت إضافة المادة.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSubjectEdit(subj: Subject) {
    if (!selectedClass) return;
    const clean = editingSubjDraft.name.trim();
    const mf = Number(editingSubjDraft.maxFirst);
    const ml = Number(editingSubjDraft.maxLast);
    if (!clean) return onToast('error', 'اسم المادة مطلوب.');
    if (subjects.some((s) => s.id !== subj.id && s.name.trim() === clean)) {
      return onToast('error', 'توجد مادة أخرى بنفس الاسم في هذا الصف.');
    }

    // Check if any recorded score exceeds the new maxFirst/maxLast
    let conflictCount = 0;
    for (const sc of scores) {
      const v = sc.values?.[subj.id];
      if (typeof v !== 'number') continue;
      if (sc.term === 'first' && v > mf) conflictCount += 1;
      if (sc.term === 'last' && v > ml) conflictCount += 1;
    }

    const executeUpdate = async () => {
      setBusy(true);
      try {
        await updateSubject(selectedClass.id, subj.id, {
          name: clean,
          maxFirst: mf,
          maxLast: ml,
        });
        void logAuditEvent(staff, 'تعديل مادة', `${clean} (${mf}/${ml}) — ${selectedClass.name}`, selectedClass.id);
        setEditingSubjId(null);
        onToast('success', `تم تحديث مادة "${clean}".`);
      } catch (err) {
        onToast('error', getReadableFirestoreMessage(err, 'تعذر تحديث المادة.'));
      } finally {
        setBusy(false);
      }
    };

    if (conflictCount > 0) {
      onConfirm({
        title: 'تنبيه: درجات مرصودة تتجاوز الحد الجديد',
        description: `توجد ${conflictCount} درجة مرصودة مسبقاً في مادة "${subj.name}" أكبر من الدرجة الكاملة الجديدة. عند التعديل ستعتبر تلك الدرجات غير مكتملة حتى تُصحح. هل تريد المتابعة؟`,
        confirmLabel: 'متابعة التعديل',
        onConfirm: executeUpdate,
      });
    } else {
      await executeUpdate();
    }
  }

  function requestDeleteSubject(subj: Subject) {
    if (!selectedClass) return;
    onConfirm({
      title: `حذف مادة ${subj.name}`,
      description: 'سيتم حذف المادة وتنظيف درجاتها من سجلات طلاب هذا الصف.',
      confirmLabel: 'حذف المادة',
      danger: true,
      onConfirm: async () => {
        await deleteSubjectAndCleanScores(selectedClass.id, subj.id, scores, staff);
        void logAuditEvent(staff, 'حذف مادة', `${subj.name} — ${selectedClass.name}`, selectedClass.id);
        onToast('success', `تم حذف مادة "${subj.name}".`);
      },
    });
  }

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedClass) return;
    const clean = newStudentName.trim();
    if (!clean) return onToast('error', 'اكتب اسم الطالب.');
    if (students.some((s) => s.name.trim() === clean)) {
      return onToast('error', 'هذا الطالب موجود بالفعل في الصف.');
    }
    setBusy(true);
    try {
      const maxOrder = students.reduce((m, s) => Math.max(m, s.order || 0), 0);
      await addStudent(selectedClass.id, clean, maxOrder + 1);
      void logAuditEvent(staff, 'إضافة طالب', `${clean} — ${selectedClass.name}`, selectedClass.id);
      setNewStudentName('');
      onToast('success', `تمت إضافة الطالب "${clean}".`);
    } catch (err) {
      onToast('error', getReadableFirestoreMessage(err, 'تعذرت إضافة الطالب.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkAddStudents() {
    if (!selectedClass) return;
    const lines = bulkStudentsText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return onToast('error', 'أدخل اسماً واحداً على الأقل.');

    const existingNames = new Set(students.map((s) => s.name.trim()));
    const uniqueNew: string[] = [];
    for (const line of lines) {
      if (!existingNames.has(line) && !uniqueNew.includes(line)) {
        uniqueNew.push(line);
      }
    }
    if (uniqueNew.length === 0) {
      return onToast('info', 'جميع الأسماء المدخلة مسجلة بالفعل في هذا الصف.');
    }

    setBusy(true);
    try {
      let nextOrder = students.reduce((m, s) => Math.max(m, s.order || 0), 0);
      for (const name of uniqueNew) {
        nextOrder += 1;
        await addStudent(selectedClass.id, name, nextOrder);
      }
      void logAuditEvent(
        staff,
        'استيراد طلاب',
        `${uniqueNew.length} طالب — ${selectedClass.name}`,
        selectedClass.id,
      );
      setBulkStudentsText('');
      setShowBulkBox(false);
      onToast('success', `تمت إضافة ${uniqueNew.length} طالب بنجاح.`);
    } catch (err) {
      onToast('error', getReadableFirestoreMessage(err, 'حدث خطأ أثناء الإضافة الجماعية.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveStudentEdit(st: Student) {
    if (!selectedClass) return;
    const clean = editingStudentName.trim();
    if (!clean) return onToast('error', 'اسم الطالب مطلوب.');
    if (students.some((s) => s.id !== st.id && s.name.trim() === clean)) {
      return onToast('error', 'يوجد طالب آخر بنفس الاسم في الصف.');
    }
    setBusy(true);
    try {
      await updateStudentName(selectedClass.id, st.id, clean);
      void logAuditEvent(staff, 'تعديل اسم طالب', `${clean} — ${selectedClass.name}`, selectedClass.id);
      setEditingStudentId(null);
      onToast('success', 'تم تحديث اسم الطالب.');
    } catch (err) {
      onToast('error', getReadableFirestoreMessage(err, 'تعذر التعديل.'));
    } finally {
      setBusy(false);
    }
  }

  function requestDeleteStudent(st: Student) {
    if (!selectedClass) return;
    onConfirm({
      title: `حذف الطالب ${st.name}`,
      description: 'سيتم حذف الطالب وجميع درجاته في الفترتين الأولى والأخيرة.',
      confirmLabel: 'حذف الطالب',
      danger: true,
      onConfirm: async () => {
        await deleteStudentAndScores(selectedClass.id, st.id);
        void logAuditEvent(staff, 'حذف طالب', `${st.name} — ${selectedClass.name}`, selectedClass.id);
        onToast('success', `تم حذف الطالب "${st.name}".`);
      },
    });
  }

  function resetAccountForm(collapse = false) {
    setAccountEditId(null);
    setAccountUsername('');
    setAccountDisplayName('');
    setAccountRole('guide');
    setAccountPasscode(DEFAULT_STAFF_PASSCODE);
    setAccountClasses([]);
    setAccountSubjectMap({});
    setAccountActive(true);
    if (collapse) {
      setShowStaffForm(false);
    }
  }

  function toggleTeacherSubject(classId: string, subjectId: string, checked: boolean) {
    setAccountSubjectMap((prev) => {
      const current = prev[classId] || [];
      const nextList = checked
        ? Array.from(new Set([...current, subjectId]))
        : current.filter((id) => id !== subjectId);
      const next = { ...prev };
      if (nextList.length > 0) {
        next[classId] = nextList;
      } else {
        delete next[classId];
      }
      return next;
    });
  }

  async function handleSaveStaffAccount(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const existingAcc = accountEditId
        ? staffAccounts.find((a) => a.id === accountEditId) || null
        : null;
      await saveStaffAccount(
        {
          id: accountEditId ?? undefined,
          username: accountUsername,
          displayName: accountDisplayName,
          role: accountRole,
          assignedClassIds: accountClasses,
          assignedSubjectIdsByClass: accountRole === 'teacher' ? accountSubjectMap : undefined,
          passcode: accountPasscode,
          active: accountActive,
        },
        existingAcc,
        staffAccounts,
        staff.uid,
      );
      void logAuditEvent(
        staff,
        accountEditId ? 'تعديل حساب موظف' : 'إضافة حساب موظف',
        `${accountDisplayName || accountUsername} (${roleDisplayName(accountRole)})`,
      );
      resetAccountForm(true);
      onToast('success', 'تم حفظ بيانات الدخول والصلاحيات بنجاح.');
    } catch (err) {
      onToast('error', getReadableFirestoreMessage(err, 'تعذر حفظ بيانات الحساب.'));
    } finally {
      setBusy(false);
    }
  }

  function startEditStaffAccount(acc: StaffAccount) {
    setAccountEditId(acc.id);
    setAccountUsername(acc.username);
    setAccountDisplayName(acc.displayName);
    setAccountRole(acc.role);
    setAccountPasscode('');
    setAccountClasses(acc.assignedClassIds || []);
    setAccountSubjectMap(acc.assignedSubjectIdsByClass || {});
    setAccountActive(acc.active);
    setShowStaffForm(true);
  }

  function requestDeleteStaffAccount(acc: StaffAccount) {
    onConfirm({
      title: `حذف حساب ${acc.displayName}`,
      description: `سيتم إلغاء دخول الاسم "${acc.username}" وسحب صلاحياته فوراً.`,
      confirmLabel: 'تأكيد الحذف',
      danger: true,
      onConfirm: async () => {
        await deleteStaffAccount(acc);
        void logAuditEvent(staff, 'حذف حساب موظف', acc.displayName);
        if (accountEditId === acc.id) {
          resetAccountForm();
        }
        onToast('success', 'تم حذف الحساب بنجاح.');
      },
    });
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await saveSchoolSettings(settingsDraft, staff.uid);
      void logAuditEvent(staff, 'تحديث إعدادات المدرسة', settingsDraft.schoolName);
      setShowSchoolHeaderForm(false);
      onToast('success', 'تم حفظ إعدادات المدرسة والعام الدراسي.');
    } catch (err) {
      onToast('error', getReadableFirestoreMessage(err, 'تعذر حفظ الإعدادات.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleExportBackup() {
    setBusy(true);
    try {
      const payload = await buildFullSchoolBackup(settings, classes, staffAccounts);
      exportBackupJson(payload);
      onToast('success', 'تم تنزيل ملف النسخة الاحتياطية بنجاح.');
    } catch (err) {
      onToast('error', getReadableFirestoreMessage(err, 'تعذر إنشاء النسخة الاحتياطية.'));
    } finally {
      setBusy(false);
    }
  }

  function handleSelectBackupFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        const result = validateBackupPayload(parsed);
        if (!result.valid) {
          onToast('error', result.error);
          return;
        }
        const totalStudents = result.data.classes.reduce((acc, c) => acc + c.students.length, 0);
        onConfirm({
          title: 'استعادة نسخة احتياطية',
          description: `سيتم استيراد ${result.data.classes.length} صفوف و${totalStudents} طالب وتحديث الإعدادات. هل تريد المتابعة؟`,
          confirmLabel: 'استعادة البيانات',
          onConfirm: async () => {
            await restoreSchoolBackup(result.data, staff);
            void logAuditEvent(
              staff,
              'استعادة نسخة احتياطية',
              `${result.data.classes.length} صفوف · ${totalStudents} طالب`,
            );
            onToast('success', 'تمت استعادة النسخة الاحتياطية بنجاح.');
          },
        });
      } catch {
        onToast('error', 'تعذر قراءة ملف JSON؛ تأكد من سلامة الملف.');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  const activeTab: AdminTab = isAdmin ? tab : 'academic';
  const activeDetailClass =
    expandedClassId && selectedClass && selectedClass.id === expandedClassId
      ? selectedClass
      : classes.find((c) => c.id === expandedClassId) || null;

  function handleSelectClassRow(classId: string, nextSection: 'subjects' | 'students' | null = null) {
    onSelectClass(classId);
    setExpandedClassId(classId);
    setDetailSection(nextSection);
    setEditingSubjId(null);
    setEditingStudentId(null);
  }

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Admin Sub-navigation Tabs (Admin sees all 4; Deputy sees Academics only) */}
      {isAdmin && (
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit max-w-full">
          {(
            [
              ['academic', 'الصفوف والمواد والطلاب'],
              ['staff', 'الوكلاء والمرشدون والمعلمون'],
              ['settings', 'إعدادات المدرسة والنسخ الاحتياطي'],
              ['logs', 'سجل التعديلات'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* TAB 1: Classes first; Subjects/Grades or Students details appear only after selection */}
      {activeTab === 'academic' && (
        <div className="space-y-6">
          {classes.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">البدء السريع للمدرسة</h3>
                <p className="text-sm text-slate-600 mt-1">
                  لا توجد صفوف مسجلة بعد. يمكنك تهيئة الصف الأول الابتدائي بمواده الأساسية بنقرة واحدة أو إضافة الصفوف يدوياً أدناه.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleSeedStarter}
                className="px-4 py-2.5 rounded-lg bg-[#173f7b] text-white text-sm font-semibold hover:bg-[#133364] cursor-pointer whitespace-nowrap"
              >
                تهيئة الصف الأول والمواد الافتراضية
              </button>
            </div>
          )}

          {/* Classes Management */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">إدارة الصفوف الدراسية</h2>
              <form onSubmit={handleAddClass} className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  maxLength={MAX_LENGTHS.CLASS_NAME}
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  placeholder="مثال: الصف الثاني الابتدائي"
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25 w-52"
                />
                <select
                  value={newClassStage}
                  onChange={(e) => setNewClassStage(e.target.value as SchoolStage)}
                  aria-label="المرحلة الدراسية"
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25"
                >
                  <option value="primary">ابتدائي</option>
                  <option value="middle">متوسط</option>
                </select>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#173f7b] text-white text-sm font-semibold hover:bg-[#133364] cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة صف</span>
                </button>
              </form>
            </div>

            {classes.length > 0 && (
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <label
                    htmlFor="admin-class-select"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                  >
                    اختر الصف:
                  </label>
                  <select
                    id="admin-class-select"
                    value={activeDetailClass?.id || ''}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      if (!nextId) {
                        setExpandedClassId(null);
                        setDetailSection(null);
                        setEditingClassId(null);
                        return;
                      }
                      handleSelectClassRow(nextId, detailSection);
                    }}
                    className="flex-1 min-w-[200px] max-w-md px-3 py-2 text-sm font-semibold border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25 cursor-pointer"
                  >
                    <option value="">— اختر صفاً لعرض بياناته وإدارته —</option>
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name} ({stageDisplayName(cls.stage)})
                      </option>
                    ))}
                  </select>
                </div>

                {activeDetailClass && (() => {
                  const cls = activeDetailClass;
                  const isEditing = editingClassId === cls.id;
                  return (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                        {isEditing ? (
                          <>
                            <input
                              type="text"
                              maxLength={MAX_LENGTHS.CLASS_NAME}
                              value={editingClassName}
                              onChange={(e) => setEditingClassName(e.target.value)}
                              className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                            />
                            <select
                              value={editingClassStage}
                              onChange={(e) => setEditingClassStage(e.target.value as SchoolStage)}
                              aria-label="المرحلة الدراسية"
                              className="px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                            >
                              <option value="primary">ابتدائي</option>
                              <option value="middle">متوسط</option>
                            </select>
                          </>
                        ) : (
                          <>
                            <span className="text-sm font-bold text-[#173f7b]">{cls.name}</span>
                            <span className="text-xs text-slate-500">
                              ({stageDisplayName(cls.stage)})
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleSaveClassDetails(cls.id)}
                              className="p-1.5 rounded-md bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                              aria-label="حفظ"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingClassId(null)}
                              className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
                              aria-label="إلغاء"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleSelectClassRow(cls.id, 'subjects')}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-semibold cursor-pointer transition-colors ${
                                detailSection === 'subjects'
                                  ? 'bg-[#173f7b] text-white border-[#173f7b]'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              <span>المواد والدرجات</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSelectClassRow(cls.id, 'students')}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-semibold cursor-pointer transition-colors ${
                                detailSection === 'students'
                                  ? 'bg-[#173f7b] text-white border-[#173f7b]'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <Users className="w-3.5 h-3.5" />
                              <span>الطلاب</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingClassId(cls.id);
                                setEditingClassName(cls.name);
                                setEditingClassStage(cls.stage === 'middle' ? 'middle' : 'primary');
                              }}
                              className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                              aria-label="تعديل بيانات الصف"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => requestDeleteClass(cls)}
                                className="p-1.5 rounded-md border border-red-200 bg-white text-red-700 hover:bg-red-50 cursor-pointer"
                                aria-label="حذف الصف"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          {activeDetailClass && detailSection === null && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-semibold text-slate-800">
                تم اختيار <span className="text-[#173f7b]">{activeDetailClass.name}</span> — اختر القسم لعرض تفاصيله:
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDetailSection('subjects')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#173f7b] text-white text-xs font-semibold hover:bg-[#133364] cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>المواد والدرجات</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetailSection('students')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#173f7b] text-white text-xs font-semibold hover:bg-[#133364] cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>الطلاب</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExpandedClassId(null)}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  إخفاء
                </button>
              </div>
            </div>
          )}

          {activeDetailClass && detailSection !== null && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm font-bold text-slate-900">
                  تفاصيل: <span className="text-[#173f7b]">{activeDetailClass.name}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailSection('subjects')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      detailSection === 'subjects'
                        ? 'bg-[#173f7b] text-white'
                        : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>المواد والدرجات</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailSection('students')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      detailSection === 'students'
                        ? 'bg-[#173f7b] text-white'
                        : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>الطلاب</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDetailSection(null);
                      setExpandedClassId(null);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>إخفاء التفاصيل</span>
                  </button>
                </div>
              </div>

              {detailSection === 'subjects' && (
              /* Subjects Panel */
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h2 className="text-base font-bold text-slate-900 mb-1">
                  مواد {activeDetailClass.name}
                </h2>
                <p className="text-xs text-slate-500 mb-4">
                  حدد الدرجة الكاملة لكل فترة بصورة مستقلة.
                </p>

                <form onSubmit={handleAddSubject} className="grid grid-cols-12 gap-2 pb-4 border-b border-slate-100">
                  <input
                    type="text"
                    maxLength={MAX_LENGTHS.SUBJECT_NAME}
                    value={newSubjName}
                    onChange={(e) => setNewSubjName(e.target.value)}
                    placeholder="اسم المادة"
                    className="col-span-12 sm:col-span-6 px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={newMaxFirst}
                    onChange={(e) => setNewMaxFirst(e.target.value)}
                    title="الدرجة الكاملة للفترة الأولى"
                    placeholder="ف1"
                    className="col-span-4 sm:col-span-2 px-2.5 py-2 text-sm font-mono-num border border-slate-200 rounded-lg text-center"
                  />
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={newMaxLast}
                    onChange={(e) => setNewMaxLast(e.target.value)}
                    title="الدرجة الكاملة للفترة الأخيرة"
                    placeholder="ف2"
                    className="col-span-4 sm:col-span-2 px-2.5 py-2 text-sm font-mono-num border border-slate-200 rounded-lg text-center"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="col-span-4 sm:col-span-2 px-3 py-2 rounded-lg bg-[#173f7b] text-white text-xs font-semibold hover:bg-[#133364] cursor-pointer whitespace-nowrap"
                  >
                    إضافة
                  </button>
                </form>

                <div className="overflow-x-auto mt-3">
                  <table className="w-full text-sm border-collapse text-center">
                    <thead>
                      <tr className="text-xs text-slate-500 border-b border-slate-200">
                        <th className="py-2 text-right font-medium">المادة</th>
                        <th className="py-2 font-medium">ف1</th>
                        <th className="py-2 font-medium">ف2</th>
                        <th className="py-2 font-medium">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {subjects.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-slate-500 text-xs">
                            لا توجد مواد مضافة لهذا الصف.
                          </td>
                        </tr>
                      ) : (
                        subjects.map((subj) => {
                          const isEdit = editingSubjId === subj.id;
                          return (
                            <tr key={subj.id}>
                              <td className="py-2 text-right">
                                {isEdit ? (
                                  <input
                                    type="text"
                                    maxLength={MAX_LENGTHS.SUBJECT_NAME}
                                    value={editingSubjDraft.name}
                                    onChange={(e) =>
                                      setEditingSubjDraft((p) => ({ ...p, name: e.target.value }))
                                    }
                                    className="w-full px-2 py-1 text-sm border border-slate-300 rounded"
                                  />
                                ) : (
                                  <span className="font-medium text-slate-800">{subj.name}</span>
                                )}
                              </td>
                              <td className="py-2 font-mono-num">
                                {isEdit ? (
                                  <input
                                    type="number"
                                    min={1}
                                    max={1000}
                                    value={editingSubjDraft.maxFirst}
                                    onChange={(e) =>
                                      setEditingSubjDraft((p) => ({ ...p, maxFirst: e.target.value }))
                                    }
                                    className="w-16 px-1.5 py-1 text-sm border border-slate-300 rounded text-center"
                                  />
                                ) : (
                                  subj.maxFirst
                                )}
                              </td>
                              <td className="py-2 font-mono-num">
                                {isEdit ? (
                                  <input
                                    type="number"
                                    min={1}
                                    max={1000}
                                    value={editingSubjDraft.maxLast}
                                    onChange={(e) =>
                                      setEditingSubjDraft((p) => ({ ...p, maxLast: e.target.value }))
                                    }
                                    className="w-16 px-1.5 py-1 text-sm border border-slate-300 rounded text-center"
                                  />
                                ) : (
                                  subj.maxLast
                                )}
                              </td>
                              <td className="py-2">
                                <div className="inline-flex items-center gap-1.5">
                                  {isEdit ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleSaveSubjectEdit(subj)}
                                        className="p-1 rounded bg-emerald-600 text-white cursor-pointer"
                                        aria-label="حفظ المادة"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingSubjId(null)}
                                        className="p-1 rounded border border-slate-200 text-slate-600 cursor-pointer"
                                        aria-label="إلغاء"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingSubjId(subj.id);
                                          setEditingSubjDraft({
                                            name: subj.name,
                                            maxFirst: String(subj.maxFirst),
                                            maxLast: String(subj.maxLast),
                                          });
                                        }}
                                        className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                                        aria-label="تعديل المادة"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => requestDeleteSubject(subj)}
                                        className="p-1 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                                        aria-label="حذف المادة"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              )}

              {detailSection === 'students' && (
              /* Students Panel */
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h2 className="text-base font-bold text-slate-900">
                    طلاب {activeDetailClass.name}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowBulkBox((v) => !v)}
                    className="text-xs font-semibold text-[#173f7b] hover:underline cursor-pointer"
                  >
                    {showBulkBox ? 'إغلاق الإضافة الجماعية' : 'إضافة قائمة أسماء دفعة واحدة'}
                  </button>
                </div>
                <p className="text-xs text-slate-500 mb-4 font-mono-num">
                  العدد المسجل: {students.length} طالب
                </p>

                {showBulkBox ? (
                  <div className="pb-4 border-b border-slate-100 space-y-2">
                    <textarea
                      rows={4}
                      value={bulkStudentsText}
                      onChange={(e) => setBulkStudentsText(e.target.value)}
                      placeholder="الصق أسماء الطلاب هنا (اسم في كل سطر)..."
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleBulkAddStudents}
                      className="px-4 py-2 rounded-lg bg-[#173f7b] text-white text-xs font-semibold hover:bg-[#133364] cursor-pointer"
                    >
                      استيراد الأسماء للصف
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleAddStudent} className="flex gap-2 pb-4 border-b border-slate-100">
                    <input
                      type="text"
                      maxLength={MAX_LENGTHS.STUDENT_NAME}
                      value={newStudentName}
                      onChange={(e) => setNewStudentName(e.target.value)}
                      placeholder="الاسم الرباعي للطالب"
                      className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#173f7b] text-white text-xs font-semibold hover:bg-[#133364] cursor-pointer whitespace-nowrap"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>إضافة</span>
                    </button>
                  </form>
                )}

                <div className="overflow-x-auto max-h-[380px] overflow-y-auto mt-3">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="text-xs text-slate-500 border-b border-slate-200">
                        <th className="py-2 text-center w-12 font-medium">#</th>
                        <th className="py-2 text-right font-medium">اسم الطالب</th>
                        <th className="py-2 text-center w-24 font-medium">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {students.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="py-6 text-center text-slate-500 text-xs">
                            لا يوجد طلاب مسجلون في هذا الصف.
                          </td>
                        </tr>
                      ) : (
                        students.map((st, idx) => {
                          const isEdit = editingStudentId === st.id;
                          return (
                            <tr key={st.id}>
                              <td className="py-2 text-center font-mono-num text-xs text-slate-500">
                                {idx + 1}
                              </td>
                              <td className="py-2 text-right">
                                {isEdit ? (
                                  <input
                                    type="text"
                                    maxLength={MAX_LENGTHS.STUDENT_NAME}
                                    value={editingStudentName}
                                    onChange={(e) => setEditingStudentName(e.target.value)}
                                    className="w-full px-2 py-1 text-sm border border-slate-300 rounded"
                                  />
                                ) : (
                                  <span className="font-medium text-slate-800">{st.name}</span>
                                )}
                              </td>
                              <td className="py-2 text-center">
                                <div className="inline-flex items-center gap-1.5">
                                  {isEdit ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleSaveStudentEdit(st)}
                                        className="p-1 rounded bg-emerald-600 text-white cursor-pointer"
                                        aria-label="حفظ"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingStudentId(null)}
                                        className="p-1 rounded border border-slate-200 text-slate-600 cursor-pointer"
                                        aria-label="إلغاء"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingStudentId(st.id);
                                          setEditingStudentName(st.name);
                                        }}
                                        className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                                        aria-label="تعديل الطالب"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => requestDeleteStudent(st)}
                                        className="p-1 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                                        aria-label="حذف الطالب"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Deputies & Class Guides Management (Admin Only) */}
      {isAdmin && activeTab === 'staff' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowStaffForm((v) => !v)}
              aria-expanded={showStaffForm}
              className="w-full px-5 py-4 flex items-center justify-between gap-3 text-right hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <UserPlus className="w-4 h-4 text-[#173f7b] shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-900">
                    {accountEditId ? 'تعديل حساب موظف' : 'إضافة وكيل أو مرشد أو معلم مادة'}
                  </h2>
                  {!showStaffForm && (
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      انقر لفتح نموذج إضافة مستخدم جديد وتحديد دوره وصلاحياته
                    </p>
                  )}
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#173f7b] shrink-0">
                <span>{showStaffForm ? 'إخفاء' : 'إظهار'}</span>
                {showStaffForm ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </span>
            </button>

            {showStaffForm && (
              <form
                onSubmit={handleSaveStaffAccount}
                className="px-5 pb-5 pt-3 border-t border-slate-100 space-y-4 max-w-2xl"
              >
                <p className="text-xs text-slate-500 leading-relaxed">
                  حدّد الاسم الذي يدخل به الموظف وكلمة السر (الافتراضية <span className="font-mono-num font-semibold">1234</span> ويمكنك تغييرها في أي وقت).
                </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">الدور والصلاحية</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setAccountRole('deputy')}
                  className={`px-2.5 py-2 rounded-lg border text-xs font-semibold text-center cursor-pointer transition-colors ${
                    accountRole === 'deputy'
                      ? 'bg-[#173f7b] text-white border-[#173f7b]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  وكيل المدرسة
                </button>
                <button
                  type="button"
                  onClick={() => setAccountRole('guide')}
                  className={`px-2.5 py-2 rounded-lg border text-xs font-semibold text-center cursor-pointer transition-colors ${
                    accountRole === 'guide'
                      ? 'bg-[#173f7b] text-white border-[#173f7b]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  مرشد صف
                </button>
                <button
                  type="button"
                  onClick={() => setAccountRole('teacher')}
                  className={`px-2.5 py-2 rounded-lg border text-xs font-semibold text-center cursor-pointer transition-colors ${
                    accountRole === 'teacher'
                      ? 'bg-[#173f7b] text-white border-[#173f7b]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  معلم مادة
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">
                {accountRole === 'deputy'
                  ? 'صلاحيات الوكيل: إدارة الصفوف والمواد والطلاب ورصد الدرجات وطباعة وتصدير جميع الصفوف.'
                  : accountRole === 'teacher'
                    ? 'صلاحيات معلم المادة: واجهة مبسطة لاختيار الصف وإدخال درجات المواد المسندة إليه فقط.'
                    : 'صلاحيات المرشد: إضافة وتعديل أسماء الطلاب ورصد الدرجات والملاحظات واستعراض نتائج الصفوف المسندة إليه فقط.'}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                الاسم المحدد للدخول
              </label>
              <input
                type="text"
                maxLength={MAX_LENGTHS.USERNAME}
                value={accountUsername}
                onChange={(e) => setAccountUsername(e.target.value)}
                placeholder="مثال: أ. محمد أو معلم الرياضيات"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                الاسم الظاهر في النظام
              </label>
              <input
                type="text"
                maxLength={MAX_LENGTHS.DISPLAY_NAME}
                value={accountDisplayName}
                onChange={(e) => setAccountDisplayName(e.target.value)}
                placeholder="مثال: أ. محمد أحمد"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  {accountEditId ? 'تغيير كلمة السر (اختياري)' : 'كلمة السر'}
                </label>
                <button
                  type="button"
                  onClick={() => setAccountPasscode(DEFAULT_STAFF_PASSCODE)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#173f7b] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>ضبط على 1234</span>
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPasscode ? 'text' : 'password'}
                  maxLength={64}
                  value={accountPasscode}
                  onChange={(e) => setAccountPasscode(e.target.value)}
                  placeholder={
                    accountEditId
                      ? 'اتركه فارغاً للإبقاء على كلمة السر الحالية'
                      : 'الافتراضية: 1234'
                  }
                  className="w-full pl-9 pr-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((v) => !v)}
                  aria-label={showPasscode ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {accountRole === 'guide' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  الصفوف المسندة للمرشد
                </label>
                {classes.length === 0 ? (
                  <div className="text-xs text-slate-500">أضف صفوفاً أولاً لربط المرشدين بها.</div>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto border border-slate-200 rounded-lg p-3">
                    {classes.map((cls) => {
                      const checked = accountClasses.includes(cls.id);
                      return (
                        <label key={cls.id} className="flex items-center gap-2.5 text-sm cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setAccountClasses((prev) => [...prev, cls.id]);
                              } else {
                                setAccountClasses((prev) => prev.filter((id) => id !== cls.id));
                              }
                            }}
                            className="rounded border-slate-300 text-[#173f7b]"
                          />
                          <span>{cls.name}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {accountRole === 'teacher' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  الصفوف والمواد التي يدرّسها المعلم
                </label>
                {classes.length === 0 ? (
                  <div className="text-xs text-slate-500">أضف صفوفاً ومواداً أولاً لتحديد مواد المعلم.</div>
                ) : loadingClassSubjects ? (
                  <div className="text-xs text-slate-500 border border-slate-200 rounded-lg p-3">
                    جاري تحميل مواد الصفوف...
                  </div>
                ) : (
                  <div className="space-y-3 max-h-64 overflow-y-auto border border-slate-200 rounded-lg p-3">
                    {classes.map((cls) => {
                      const clsSubjects = classSubjectsMap[cls.id] || [];
                      const selectedForCls = accountSubjectMap[cls.id] || [];
                      return (
                        <div key={cls.id} className="pb-2.5 last:pb-0 border-b last:border-b-0 border-slate-100">
                          <div className="text-xs font-bold text-slate-900 mb-1.5">
                            {cls.name}{' '}
                            <span className="font-normal text-slate-500">({stageDisplayName(cls.stage)})</span>
                          </div>
                          {clsSubjects.length === 0 ? (
                            <div className="text-[11px] text-slate-400">لا توجد مواد مضافة في هذا الصف.</div>
                          ) : (
                            <div className="grid grid-cols-2 gap-1.5">
                              {clsSubjects.map((subj) => {
                                const isChecked = selectedForCls.includes(subj.id);
                                return (
                                  <label
                                    key={subj.id}
                                    className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={(e) =>
                                        toggleTeacherSubject(cls.id, subj.id, e.target.checked)
                                      }
                                      className="rounded border-slate-300 text-[#173f7b]"
                                    />
                                    <span className="truncate">{subj.name}</span>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={accountActive}
                onChange={(e) => setAccountActive(e.target.checked)}
              />
              <span>الحساب نشط ويسمح له بالدخول</span>
            </label>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2.5 rounded-lg bg-[#173f7b] text-white text-sm font-semibold hover:bg-[#133364] cursor-pointer"
                  >
                    {accountEditId ? 'حفظ التعديلات' : 'حفظ وإضافة الحساب'}
                  </button>
                  <button
                    type="button"
                    onClick={() => resetAccountForm(true)}
                    className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {accountEditId ? 'إلغاء' : 'إغلاق'}
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-base font-bold text-slate-900 mb-4">
              حسابات الكادر التدريسي والإداري ({staffAccounts.length})
            </h2>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-sm border-collapse text-right">
                <thead>
                  <tr className="bg-slate-50 text-xs text-[#173f7b] border-b border-slate-200">
                    <th className="py-2.5 px-3 font-semibold">الاسم</th>
                    <th className="py-2.5 px-3 font-semibold">الدور</th>
                    <th className="py-2.5 px-3 font-semibold">النطاق</th>
                    <th className="py-2.5 px-3 text-center font-semibold">الحالة</th>
                    <th className="py-2.5 px-3 text-center font-semibold">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staffAccounts.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                        لم يتم إضافة وكيل أو مرشد صف أو معلم مادة حتى الآن.
                      </td>
                    </tr>
                  ) : (
                    staffAccounts.map((acc) => {
                      let scopeText = '—';
                      if (acc.role === 'deputy') {
                        scopeText = 'جميع الصفوف (كامل صلاحيات المدير)';
                      } else if (acc.role === 'teacher') {
                        const subjMap = acc.assignedSubjectIdsByClass || {};
                        const parts = Object.entries(subjMap).map(([cid, subIds]) => {
                          const clsName = classes.find((c) => c.id === cid)?.name || cid;
                          const clsSubjs = classSubjectsMap[cid] || [];
                          const subjNames = subIds.map(
                            (sid) => clsSubjs.find((s) => s.id === sid)?.name || sid,
                          );
                          return `${clsName}: ${subjNames.join('، ')}`;
                        });
                        scopeText = parts.join(' | ') || '—';
                      } else {
                        scopeText =
                          acc.assignedClassIds
                            .map((id) => classes.find((c) => c.id === id)?.name || id)
                            .join(' · ') || '—';
                      }

                      return (
                        <tr key={acc.id}>
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-slate-900">{acc.displayName}</div>
                            <div className="text-xs text-slate-500">
                              اسم الدخول: <span className="font-semibold text-slate-700">{acc.username}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-xs font-semibold text-slate-800 whitespace-nowrap">
                            {roleDisplayName(acc.role)}
                          </td>
                          <td className="py-2.5 px-3 text-xs text-slate-700">{scopeText}</td>
                          <td className="py-2.5 px-3 text-center text-xs font-semibold">
                            <span className={acc.active ? 'text-emerald-700' : 'text-red-700'}>
                              {acc.active ? 'نشط' : 'موقوف'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEditStaffAccount(acc)}
                                className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                                aria-label="تعديل أو تغيير كلمة السر"
                                title="تعديل / تغيير كلمة السر"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => requestDeleteStaffAccount(acc)}
                                className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                                aria-label="حذف الحساب"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: School Settings & Backup (Admin Only) */}
      {isAdmin && activeTab === 'settings' && (
        <div className="grid lg:grid-cols-2 gap-6 items-start">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowSchoolHeaderForm((v) => !v)}
              aria-expanded={showSchoolHeaderForm}
              className="w-full px-5 py-4 flex items-center justify-between gap-3 text-right hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900">ترويسة المدرسة للمرحلتين والعام الدراسي</h2>
                {!showSchoolHeaderForm && (
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {settingsDraft.schoolName} · {settingsDraft.academicYear}
                  </p>
                )}
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#173f7b] shrink-0">
                <span>{showSchoolHeaderForm ? 'إخفاء' : 'تعديل'}</span>
                {showSchoolHeaderForm ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </span>
            </button>

            {showSchoolHeaderForm && (
              <form
                onSubmit={handleSaveSettings}
                className="px-5 pb-5 pt-4 border-t border-slate-100 space-y-4"
              >

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  اسم المدرسة (المرحلة الابتدائية)
                </label>
                <input
                  type="text"
                  maxLength={MAX_LENGTHS.SCHOOL_NAME}
                  value={settingsDraft.schoolName}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, schoolName: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  إدارة التعليم (المرحلة الابتدائية)
                </label>
                <input
                  type="text"
                  maxLength={MAX_LENGTHS.OFFICE_LINE}
                  value={settingsDraft.officeLine}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, officeLine: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  اسم المدرسة (المرحلة المتوسطة)
                </label>
                <input
                  type="text"
                  maxLength={MAX_LENGTHS.SCHOOL_NAME}
                  value={settingsDraft.middleSchoolName ?? DEFAULT_SCHOOL_SETTINGS.middleSchoolName ?? ''}
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, middleSchoolName: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  إدارة التعليم (المرحلة المتوسطة)
                </label>
                <input
                  type="text"
                  maxLength={MAX_LENGTHS.OFFICE_LINE}
                  value={settingsDraft.middleOfficeLine ?? DEFAULT_SCHOOL_SETTINGS.middleOfficeLine ?? ''}
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, middleOfficeLine: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">العام الدراسي</label>
              <input
                type="text"
                maxLength={MAX_LENGTHS.ACADEMIC_YEAR}
                value={settingsDraft.academicYear}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, academicYear: e.target.value }))}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">الوزارة</label>
                <input
                  type="text"
                  maxLength={MAX_LENGTHS.MINISTRY_LINE}
                  value={settingsDraft.ministryLine}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, ministryLine: e.target.value }))}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">المحلية</label>
                <input
                  type="text"
                  maxLength={MAX_LENGTHS.LOCALITY_LINE}
                  value={settingsDraft.localityLine}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, localityLine: e.target.value }))}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2.5 rounded-lg bg-[#173f7b] text-white text-sm font-semibold hover:bg-[#133364] cursor-pointer"
                  >
                    حفظ الإعدادات
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSchoolHeaderForm(false)}
                    className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900">النسخ الاحتياطي والاستعادة</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              احتفظ بنسخة احتياطية كاملة لجميع الصفوف ومراحلها والطلاب والمواد والدرجات وحالات اعتماد الفترات وحسابات الوكلاء والمرشدين بصيغة JSON، أو استعد البيانات من ملف محفوظ مسبقاً.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleExportBackup}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#173f7b] text-white text-sm font-semibold hover:bg-[#133364] cursor-pointer"
              >
                <DatabaseBackup className="w-4 h-4" />
                <span>تصدير نسخة احتياطية JSON</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 text-slate-800 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>استعادة من ملف JSON</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleSelectBackupFile}
                className="hidden"
              />
            </div>

            {onOpenWorkspace && (
              <details className="pt-3 border-t border-slate-100">
                <summary className="text-xs font-semibold text-slate-500 hover:text-[#173f7b] cursor-pointer select-none">
                  خيارات سحابية إضافية (Google Drive و Google Classroom)
                </summary>
                <div className="mt-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-600 leading-relaxed max-w-md">
                    يمكنك عند الحاجة حفظ النسخ الاحتياطية وكشوف الدرجات في Google Drive أو استيراد الطلاب من Google Classroom.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenWorkspace}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#173f7b] hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                  >
                    فتح أدوات Drive و Classroom
                  </button>
                </div>
              </details>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Audit Logs (Admin Only) */}
      {isAdmin && activeTab === 'logs' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#173f7b]" />
              <h2 className="text-base font-bold text-slate-900">
                سجل العمليات والتعديلات ({auditLogs.length})
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              يعرض أحدث ٤٠ عملية مسجلة في النظام تلقائياً
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-sm border-collapse text-right">
              <thead>
                <tr className="bg-slate-50 text-xs text-[#173f7b] border-b border-slate-200">
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">التاريخ والوقت</th>
                  <th className="py-2.5 px-3 font-semibold">المنفّذ</th>
                  <th className="py-2.5 px-3 font-semibold">الصلاحية</th>
                  <th className="py-2.5 px-3 font-semibold">العملية</th>
                  <th className="py-2.5 px-3 font-semibold">التفاصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                      لا توجد عمليات مسجلة في السجل حتى الآن.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 text-xs font-mono-num text-slate-600 whitespace-nowrap">
                        {formatAuditTimestamp(log.createdAt)}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                        {log.actorName}
                      </td>
                      <td className="py-2.5 px-3 text-xs font-semibold text-slate-700 whitespace-nowrap">
                        {roleDisplayName(log.actorRole)}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#173f7b] whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-700">{log.details}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
