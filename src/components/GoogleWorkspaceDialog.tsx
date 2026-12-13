import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CloudUpload,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  GraduationCap,
  HardDrive,
  Megaphone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { buildClassResultsExcelBlob, validateBackupPayload } from '../lib/exporters';
import { normalizeArabicText, termDisplayName } from '../lib/grading';
import {
  connectGoogleWorkspace,
  getWorkspaceAccessToken,
  initWorkspaceAuth,
} from '../lib/workspaceAuth';
import {
  addStudent,
  buildFullSchoolBackup,
  logAuditEvent,
  restoreSchoolBackup,
} from '../services/firestoreService';
import {
  createClassroomCourse,
  createCourseAnnouncement,
  createCourseWorkItem,
  downloadDriveFileText,
  findOrCreateSchoolDriveFolder,
  listClassroomCourses,
  listCourseStudents,
  listCourseWork,
  listDriveFiles,
  SCHOOL_DRIVE_FOLDER_NAME,
  trashDriveFile,
  updateDriveFileContent,
  uploadFileToDrive,
  WorkspaceAuthExpiredError,
  type ClassroomCourse,
  type ClassroomCourseWork,
  type ClassroomStudent,
  type DriveFileItem,
} from '../services/googleWorkspaceService';
import type {
  ClassTermSummary,
  SchoolClass,
  SchoolSettings,
  StaffAccount,
  StaffMember,
  Student,
  Subject,
  TermKey,
} from '../types/school';
import type { ConfirmState } from './ConfirmDialog';
import { GoogleSignInButton } from './GoogleSignInButton';

type WorkspaceTab = 'drive' | 'classroom';

function safeExternalUrl(url?: string): string | null {
  if (!url || typeof url !== 'string') return null;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}

function formatFileSize(bytesStr?: string): string {
  const bytes = Number(bytesStr || 0);
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function GoogleWorkspaceDialog({
  open,
  onClose,
  settings,
  classes,
  selectedClass,
  subjects,
  students,
  summary,
  term,
  staffAccounts,
  staff,
  onToast,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  settings: SchoolSettings;
  classes: SchoolClass[];
  selectedClass: SchoolClass | null;
  subjects: Subject[];
  students: Student[];
  summary: ClassTermSummary;
  term: TermKey;
  staffAccounts: StaffAccount[];
  staff: StaffMember;
  onToast: (kind: 'success' | 'error' | 'info', text: string) => void;
  onConfirm: (state: ConfirmState) => void;
}) {
  const [tab, setTab] = useState<WorkspaceTab>('drive');
  const [accessToken, setAccessToken] = useState<string | null>(() => getWorkspaceAccessToken());
  const [needsAuth, setNeedsAuth] = useState<boolean>(() => !getWorkspaceAccessToken());
  const [connecting, setConnecting] = useState(false);

  // Google Drive state
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveSearch, setDriveSearch] = useState('');
  const [onlySchoolFolder, setOnlySchoolFolder] = useState(true);
  const [driveBusy, setDriveBusy] = useState(false);

  // Google Classroom state
  const [courses, setCourses] = useState<ClassroomCourse[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [courseStudents, setCourseStudents] = useState<ClassroomStudent[]>([]);
  const [courseWork, setCourseWork] = useState<ClassroomCourseWork[]>([]);
  const [courseDetailLoading, setCourseDetailLoading] = useState(false);
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseSection, setNewCourseSection] = useState('');
  const [announcementText, setAnnouncementText] = useState('');
  const [newWorkTitle, setNewWorkTitle] = useState('');
  const [newWorkPoints, setNewWorkPoints] = useState('50');
  const [classroomBusy, setClassroomBusy] = useState(false);

  useEffect(() => {
    const unsub = initWorkspaceAuth(
      (_user, token) => {
        setAccessToken(token);
        setNeedsAuth(false);
      },
      () => {
        setAccessToken(null);
        setNeedsAuth(true);
      },
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (open) {
      const current = getWorkspaceAccessToken();
      setAccessToken(current);
      setNeedsAuth(!current);
    }
  }, [open]);

  const handleWorkspaceError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof WorkspaceAuthExpiredError) {
        setAccessToken(null);
        setNeedsAuth(true);
      }
      onToast('error', err instanceof Error ? err.message : fallback);
    },
    [onToast],
  );

  const loadDrive = useCallback(
    async (token: string, query = driveSearch, folderOnly = onlySchoolFolder) => {
      setDriveLoading(true);
      try {
        const res = await listDriveFiles(token, query, folderOnly);
        setDriveFiles(res.files);
      } catch (err) {
        handleWorkspaceError(err, 'تعذر تحميل ملفات Google Drive.');
      } finally {
        setDriveLoading(false);
      }
    },
    [driveSearch, onlySchoolFolder, handleWorkspaceError],
  );

  const loadCourses = useCallback(
    async (token: string) => {
      setCoursesLoading(true);
      try {
        const list = await listClassroomCourses(token);
        setCourses(list);
        if (list.length > 0 && !list.some((c) => c.id === selectedCourseId)) {
          setSelectedCourseId(list[0].id);
        }
      } catch (err) {
        handleWorkspaceError(err, 'تعذر تحميل صفوف Google Classroom.');
      } finally {
        setCoursesLoading(false);
      }
    },
    [handleWorkspaceError, selectedCourseId],
  );

  const loadCourseDetails = useCallback(
    async (token: string, courseId: string) => {
      if (!courseId) {
        setCourseStudents([]);
        setCourseWork([]);
        return;
      }
      setCourseDetailLoading(true);
      try {
        const [stList, cwList] = await Promise.all([
          listCourseStudents(token, courseId),
          listCourseWork(token, courseId),
        ]);
        setCourseStudents(stList);
        setCourseWork(cwList);
      } catch (err) {
        handleWorkspaceError(err, 'تعذر تحميل بيانات طلاب وتقييمات Classroom.');
      } finally {
        setCourseDetailLoading(false);
      }
    },
    [handleWorkspaceError],
  );

  useEffect(() => {
    if (!open || !accessToken) return;
    if (tab === 'drive') {
      void loadDrive(accessToken);
    } else {
      void loadCourses(accessToken);
    }
  }, [open, accessToken, tab, loadDrive, loadCourses]);

  useEffect(() => {
    if (!open || !accessToken || tab !== 'classroom' || !selectedCourseId) return;
    void loadCourseDetails(accessToken, selectedCourseId);
  }, [open, accessToken, tab, selectedCourseId, loadCourseDetails]);

  useEffect(() => {
    if (selectedClass && !newCourseName) {
      setNewCourseName(selectedClass.name);
      setNewCourseSection(settings.academicYear);
    }
  }, [selectedClass, settings.academicYear, newCourseName]);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) || null,
    [courses, selectedCourseId],
  );

  const existingStudentNames = useMemo(
    () => new Set(students.map((s) => normalizeArabicText(s.name))),
    [students],
  );

  const newStudentsFromCourse = useMemo(() => {
    return courseStudents
      .map((cs) => (cs.profile?.name?.fullName || cs.profile?.emailAddress || '').trim())
      .filter((name) => name.length > 0 && !existingStudentNames.has(normalizeArabicText(name)));
  }, [courseStudents, existingStudentNames]);

  if (!open) return null;

  async function handleConnectWorkspace() {
    setConnecting(true);
    try {
      const res = await connectGoogleWorkspace();
      setAccessToken(res.accessToken);
      setNeedsAuth(false);
      onToast('success', 'تم ربط حساب Google Drive و Google Classroom بنجاح.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذر ربط حساب Google.');
    } finally {
      setConnecting(false);
    }
  }

  async function handleUploadFullBackupToDrive() {
    if (!accessToken) return;
    setDriveBusy(true);
    try {
      const [folderId, backup] = await Promise.all([
        findOrCreateSchoolDriveFolder(accessToken),
        buildFullSchoolBackup(settings, classes, staffAccounts),
      ]);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const filename = `haram_school_backup_${dateStamp}.json`;
      await uploadFileToDrive(accessToken, {
        name: filename,
        content: JSON.stringify(backup, null, 2),
        mimeType: 'application/json',
        folderId,
      });
      void logAuditEvent(staff, 'نسخ احتياطي إلى Google Drive', filename);
      onToast('success', `تم رفع النسخة الاحتياطية (${filename}) إلى مجلد "${SCHOOL_DRIVE_FOLDER_NAME}".`);
      await loadDrive(accessToken);
    } catch (err) {
      handleWorkspaceError(err, 'تعذر رفع النسخة الاحتياطية إلى Drive.');
    } finally {
      setDriveBusy(false);
    }
  }

  async function handleUploadClassExcelToDrive() {
    if (!accessToken || !selectedClass) return;
    setDriveBusy(true);
    try {
      const folderId = await findOrCreateSchoolDriveFolder(accessToken);
      const { blob, filename } = buildClassResultsExcelBlob(
        selectedClass,
        subjects,
        summary,
        term,
        settings,
      );
      await uploadFileToDrive(accessToken, {
        name: filename,
        content: blob,
        mimeType: 'application/vnd.ms-excel',
        folderId,
      });
      void logAuditEvent(
        staff,
        'رفع كشف النتائج إلى Google Drive',
        `${filename} — ${selectedClass.name}`,
        selectedClass.id,
      );
      onToast('success', `تم رفع كشف الدرجات (${filename}) إلى Google Drive.`);
      await loadDrive(accessToken);
    } catch (err) {
      handleWorkspaceError(err, 'تعذر رفع كشف الدرجات إلى Drive.');
    } finally {
      setDriveBusy(false);
    }
  }

  function requestOverwriteDriveFile(file: DriveFileItem) {
    if (!accessToken) return;
    onConfirm({
      title: `تحديث الملف "${file.name}" في Google Drive`,
      description:
        'سيتم استبدال محتوى هذا الملف في Google Drive بالنسخة الاحتياطية الكاملة الحالية للمدرسة. هل تريد المتابعة؟',
      confirmLabel: 'تحديث الملف',
      onConfirm: async () => {
        const backup = await buildFullSchoolBackup(settings, classes, staffAccounts);
        await updateDriveFileContent(accessToken, file.id, {
          content: JSON.stringify(backup, null, 2),
          mimeType: 'application/json',
        });
        void logAuditEvent(staff, 'تحديث نسخة Drive', file.name);
        onToast('success', `تم تحديث "${file.name}" في Google Drive.`);
        await loadDrive(accessToken);
      },
    });
  }

  async function handlePrepareRestoreFromDrive(file: DriveFileItem) {
    if (!accessToken) return;
    setDriveBusy(true);
    try {
      const rawText = await downloadDriveFileText(accessToken, file.id);
      const rawJson = JSON.parse(rawText);
      const validated = validateBackupPayload(rawJson);
      if (validated.valid === false) {
        onToast('error', validated.error);
        return;
      }
      const payload = validated.data;
      const totalStudents = payload.classes.reduce((sum, c) => sum + c.students.length, 0);

      onConfirm({
        title: `استعادة النسخة من "${file.name}"`,
        description: `سيتم استيراد ${payload.classes.length} صفوف و${totalStudents} طالب وتحديث قاعدة بيانات المدرسة الحالية. هل تريد تأكيد الاستعادة؟`,
        confirmLabel: 'تأكيد الاستعادة',
        danger: true,
        onConfirm: async () => {
          await restoreSchoolBackup(payload, staff);
          void logAuditEvent(staff, 'استعادة نسخة من Google Drive', file.name);
          onToast('success', 'تمت استعادة البيانات من Google Drive بنجاح.');
        },
      });
    } catch (err) {
      handleWorkspaceError(err, 'تعذر قراءة أو تحليل ملف النسخة الاحتياطية من Drive.');
    } finally {
      setDriveBusy(false);
    }
  }

  function requestTrashDriveFile(file: DriveFileItem) {
    if (!accessToken) return;
    onConfirm({
      title: `نقل "${file.name}" إلى المهملات`,
      description: `هل أنت متأكد من نقل الملف "${file.name}" إلى سلة مهملات Google Drive؟`,
      confirmLabel: 'نقل إلى المهملات',
      danger: true,
      onConfirm: async () => {
        await trashDriveFile(accessToken, file.id);
        void logAuditEvent(staff, 'نقل ملف Drive إلى المهملات', file.name);
        onToast('success', `تم نقل "${file.name}" إلى مهملات Google Drive.`);
        await loadDrive(accessToken);
      },
    });
  }

  function requestCreateClassroomCourse() {
    if (!accessToken) return;
    const cleanName = newCourseName.trim();
    if (!cleanName) {
      onToast('error', 'اكتب اسم الصف المطلوب إنشاؤه في Google Classroom.');
      return;
    }
    onConfirm({
      title: `إنشاء صف جديد في Google Classroom`,
      description: `سيتم إنشاء صف باسم "${cleanName}" في حساب Google Classroom الخاص بك. هل تريد المتابعة؟`,
      confirmLabel: 'إنشاء الصف',
      onConfirm: async () => {
        setClassroomBusy(true);
        try {
          const created = await createClassroomCourse(accessToken, {
            name: cleanName,
            section: newCourseSection.trim() || settings.academicYear,
            descriptionHeading: settings.schoolName,
          });
          void logAuditEvent(staff, 'إنشاء صف في Google Classroom', created.name);
          onToast('success', `تم إنشاء الصف "${created.name}" في Google Classroom.`);
          await loadCourses(accessToken);
          setSelectedCourseId(created.id);
        } finally {
          setClassroomBusy(false);
        }
      },
    });
  }

  function requestImportStudentsFromClassroom() {
    if (!selectedClass || !selectedCourse) return;
    if (newStudentsFromCourse.length === 0) {
      onToast('info', 'جميع طلاب هذا الصف في Classroom مضافون بالفعل في الصف المحدد.');
      return;
    }
    const preview = newStudentsFromCourse.slice(0, 5).join('، ');
    const more = newStudentsFromCourse.length > 5 ? ` وغيرهم (${newStudentsFromCourse.length - 5})` : '';

    onConfirm({
      title: `استيراد ${newStudentsFromCourse.length} طالب إلى "${selectedClass.name}"`,
      description: `سيتم إضافة الطلاب الجدد من صف Classroom "${selectedCourse.name}": ${preview}${more}. هل تريد المتابعة؟`,
      confirmLabel: 'تأكيد الاستيراد',
      onConfirm: async () => {
        let nextOrder = students.reduce((m, s) => Math.max(m, s.order || 0), 0);
        for (const name of newStudentsFromCourse) {
          nextOrder += 1;
          await addStudent(selectedClass.id, name, nextOrder);
        }
        void logAuditEvent(
          staff,
          'استيراد طلاب من Google Classroom',
          `${newStudentsFromCourse.length} طالب إلى ${selectedClass.name}`,
          selectedClass.id,
        );
        onToast('success', `تم استيراد ${newStudentsFromCourse.length} طالب بنجاح.`);
      },
    });
  }

  function handleFillSummaryAnnouncement() {
    if (!selectedClass) return;
    const termName = termDisplayName(term);
    const rate =
      summary.completeCount > 0
        ? Math.round((summary.passedCount / summary.completeCount) * 100)
        : 0;
    const text = [
      `${settings.schoolName} — إعلان نتائج ${termName} (${settings.academicYear})`,
      `الصف: ${selectedClass.name}`,
      `إجمالي الطلاب: ${summary.totalStudents} | المرصود مكتمل: ${summary.completeCount}`,
      `الناجحون: ${summary.passedCount} (نسبة النجاح: ${rate}%)`,
      `للاطلاع على الشهادات التفصيلية يرجى مراجعة إدارة المدرسة.`,
    ].join('\n');
    setAnnouncementText(text);
  }

  function requestPostAnnouncement() {
    if (!accessToken || !selectedCourse) return;
    const clean = announcementText.trim();
    if (!clean) {
      onToast('error', 'اكتب نص الإعلان أولاً.');
      return;
    }
    onConfirm({
      title: `نشر إعلان في صف "${selectedCourse.name}"`,
      description: `سيتم نشر الإعلان التالي للطلاب في Google Classroom:\n"${clean.slice(0, 140)}${clean.length > 140 ? '...' : ''}"`,
      confirmLabel: 'نشر الإعلان',
      onConfirm: async () => {
        setClassroomBusy(true);
        try {
          await createCourseAnnouncement(accessToken, selectedCourse.id, clean);
          void logAuditEvent(staff, 'نشر إعلان في Google Classroom', selectedCourse.name);
          setAnnouncementText('');
          onToast('success', `تم نشر الإعلان في "${selectedCourse.name}".`);
        } finally {
          setClassroomBusy(false);
        }
      },
    });
  }

  function requestCreateCourseWork() {
    if (!accessToken || !selectedCourse) return;
    const title = newWorkTitle.trim();
    const pts = Number(newWorkPoints);
    if (!title) {
      onToast('error', 'أدخل عنوان التقييم أو الواجب.');
      return;
    }
    onConfirm({
      title: `إضافة تقييم "${title}" في Classroom`,
      description: `سيتم إنشاء تقييم باسم "${title}" (${Number.isFinite(pts) && pts > 0 ? pts : 50} درجة) داخل صف "${selectedCourse.name}". هل تريد المتابعة؟`,
      confirmLabel: 'إنشاء التقييم',
      onConfirm: async () => {
        setClassroomBusy(true);
        try {
          await createCourseWorkItem(accessToken, selectedCourse.id, {
            title,
            maxPoints: Number.isFinite(pts) && pts > 0 ? pts : 50,
            description: `${settings.schoolName} — ${termDisplayName(term)}`,
          });
          void logAuditEvent(staff, 'إنشاء تقييم في Google Classroom', `${title} (${selectedCourse.name})`);
          setNewWorkTitle('');
          onToast('success', `تمت إضافة التقييم "${title}" إلى Google Classroom.`);
          await loadCourseDetails(accessToken, selectedCourse.id);
        } finally {
          setClassroomBusy(false);
        }
      },
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full p-5 sm:p-6 shadow-xl space-y-5 my-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#173f7b]/10 text-[#173f7b] flex items-center justify-center shrink-0">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                تكامل Google Drive و Google Classroom
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                حفظ واستعادة النسخ الاحتياطية وكشوف الدرجات على Drive، واستيراد الطلاب ونشر الملخصات عبر Classroom.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auth Gate for Google Workspace OAuth access token */}
        {needsAuth || !accessToken ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-white border border-slate-200 flex items-center justify-center mx-auto text-[#173f7b]">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div className="max-w-md mx-auto space-y-1.5">
              <h3 className="text-sm font-bold text-slate-900">
                تأكيد صلاحية الوصول إلى Google Drive و Google Classroom
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                للمتابعة بأمان، اضغط أدناه للموافقة على ربط حساب Google الخاص بالإدارة واسترجاع ملفاتك وصفوفك في هذه الجلسة.
              </p>
            </div>
            <div className="flex justify-center">
              <GoogleSignInButton
                onClick={() => void handleConnectWorkspace()}
                disabled={connecting}
                label={connecting ? 'جاري الربط...' : 'Sign in with Google'}
                sublabel="ربط Drive و Classroom"
              />
            </div>
          </div>
        ) : (
          <>
            {/* Tab Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setTab('drive')}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    tab === 'drive'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <HardDrive className="w-4 h-4 text-[#173f7b]" />
                  <span>Google Drive (النسخ والملفات)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('classroom')}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    tab === 'classroom'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <GraduationCap className="w-4 h-4 text-[#8a6816]" />
                  <span>Google Classroom (الصفوف والطلاب)</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleConnectWorkspace()}
                disabled={connecting}
                className="text-xs font-semibold text-[#173f7b] hover:underline cursor-pointer"
              >
                {connecting ? 'جاري التحديث...' : 'تحديث ربط Google'}
              </button>
            </div>

            {tab === 'drive' ? (
              <div className="space-y-4">
                {/* Drive Quick Upload Actions */}
                <div className="grid sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={driveBusy}
                    onClick={() => void handleUploadFullBackupToDrive()}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[#173f7b]/25 bg-[#173f7b]/5 hover:bg-[#173f7b]/10 transition-colors text-right cursor-pointer disabled:opacity-60"
                  >
                    <div className="flex items-center gap-2.5">
                      <CloudUpload className="w-5 h-5 text-[#173f7b] shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          رفع نسخة احتياطية كاملة إلى Drive
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          حفظ جميع الصفوف والطلاب والدرجات داخل مجلد "{SCHOOL_DRIVE_FOLDER_NAME}"
                        </div>
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={driveBusy || !selectedClass}
                    onClick={() => void handleUploadClassExcelToDrive()}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[#b38b24]/30 bg-amber-50/70 hover:bg-amber-50 transition-colors text-right cursor-pointer disabled:opacity-60"
                  >
                    <div className="flex items-center gap-2.5">
                      <FileSpreadsheet className="w-5 h-5 text-[#8a6816] shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          رفع كشف درجات الصف الحالي (Excel)
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {selectedClass
                            ? `${selectedClass.name} — ${termDisplayName(term)}`
                            : 'اختر صفاً دراسياً أولاً'}
                        </div>
                      </div>
                    </div>
                  </button>
                </div>

                {/* Drive Filter & Search */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={driveSearch}
                      onChange={(e) => setDriveSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void loadDrive(accessToken, driveSearch, onlySchoolFolder);
                      }}
                      placeholder="ابحث في ملفات Google Drive..."
                      className="w-full pr-9 pl-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlySchoolFolder}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setOnlySchoolFolder(checked);
                        void loadDrive(accessToken, driveSearch, checked);
                      }}
                      className="rounded border-slate-300 text-[#173f7b]"
                    />
                    <span>مجلد المدرسة فقط</span>
                  </label>
                  <button
                    type="button"
                    disabled={driveLoading}
                    onClick={() => void loadDrive(accessToken, driveSearch, onlySchoolFolder)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${driveLoading ? 'animate-spin' : ''}`} />
                    <span>تحديث</span>
                  </button>
                </div>

                {/* Drive File List */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  {driveLoading ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      جاري قراءة ملفات Google Drive...
                    </div>
                  ) : driveFiles.length === 0 ? (
                    <div className="p-8 text-center space-y-1.5">
                      <FolderOpen className="w-8 h-8 text-slate-300 mx-auto" />
                      <div className="text-xs font-semibold text-slate-700">
                        لا توجد ملفات مطابقة في {onlySchoolFolder ? `مجلد "${SCHOOL_DRIVE_FOLDER_NAME}"` : 'Google Drive'}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        استخدم أزرار الرفع أعلاه لحفظ أول نسخة احتياطية أو كشف درجات في حسابك.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-[320px] overflow-y-auto">
                      {driveFiles.map((file) => {
                        const isJson =
                          file.name.toLowerCase().endsWith('.json') ||
                          file.mimeType === 'application/json';
                        return (
                          <div
                            key={file.id}
                            className="p-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-900 truncate" dir="auto">
                                  {file.name}
                                </span>
                                {(() => {
                                  const safeLink = safeExternalUrl(file.webViewLink);
                                  return safeLink ? (
                                    <a
                                      href={safeLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-[#173f7b] hover:underline inline-flex items-center gap-0.5 text-[11px]"
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                      <span>فتح</span>
                                    </a>
                                  ) : null;
                                })()}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
                                آخر تعديل: {formatDate(file.modifiedTime)}
                                {file.size ? ` · ${formatFileSize(file.size)}` : ''}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {isJson && (
                                <>
                                  <button
                                    type="button"
                                    disabled={driveBusy}
                                    onClick={() => void handlePrepareRestoreFromDrive(file)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-[11px] font-semibold hover:bg-emerald-100 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>استعادة</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={driveBusy}
                                    onClick={() => requestOverwriteDriveFile(file)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-[11px] font-semibold hover:bg-slate-100 cursor-pointer"
                                  >
                                    <RefreshCw className="w-3 h-3" />
                                    <span>تحديث المحتوى</span>
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                disabled={driveBusy}
                                onClick={() => requestTrashDriveFile(file)}
                                aria-label={`حذف ${file.name}`}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-red-200 text-red-700 text-[11px] font-semibold hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Classroom Courses Selector & Create New Course */}
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/70 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        صفوف Google Classroom المتاحة
                      </span>
                      <button
                        type="button"
                        disabled={coursesLoading}
                        onClick={() => void loadCourses(accessToken)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#173f7b] hover:underline cursor-pointer"
                      >
                        <RefreshCw className={`w-3 h-3 ${coursesLoading ? 'animate-spin' : ''}`} />
                        <span>تحديث</span>
                      </button>
                    </div>
                    {coursesLoading ? (
                      <div className="text-xs text-slate-500 py-2">جاري جلب الصفوف...</div>
                    ) : courses.length === 0 ? (
                      <div className="text-xs text-slate-500 py-2">
                        لا توجد صفوف في Google Classroom لهذا الحساب بعد.
                      </div>
                    ) : (
                      <select
                        value={selectedCourseId}
                        onChange={(e) => setSelectedCourseId(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25"
                      >
                        {courses.map((course) => (
                          <option key={course.id} value={course.id}>
                            {course.name}
                            {course.section ? ` — ${course.section}` : ''}
                          </option>
                        ))}
                      </select>
                    )}
                    {(() => {
                      const safeCourseLink = safeExternalUrl(selectedCourse?.alternateLink);
                      return safeCourseLink ? (
                        <a
                          href={safeCourseLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#173f7b] hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>فتح الصف في Google Classroom</span>
                        </a>
                      ) : null;
                    })()}
                  </div>

                  {/* Create Classroom Course */}
                  <div className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-2.5">
                    <div className="text-xs font-bold text-slate-900">
                      إنشاء صف جديد في Google Classroom
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newCourseName}
                        onChange={(e) => setNewCourseName(e.target.value)}
                        placeholder="اسم الصف"
                        className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                      />
                      <input
                        type="text"
                        value={newCourseSection}
                        onChange={(e) => setNewCourseSection(e.target.value)}
                        placeholder="الشعبة / العام"
                        className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={classroomBusy}
                      onClick={requestCreateClassroomCourse}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#173f7b] text-white text-xs font-semibold hover:bg-[#133364] cursor-pointer disabled:opacity-60"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إنشاء صف في Classroom</span>
                    </button>
                  </div>
                </div>

                {/* Selected Course Roster + Announcements + CourseWork */}
                {selectedCourse && (
                  <div className="grid md:grid-cols-2 gap-4">
                    {/* Roster Sync Card */}
                    <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <UserPlus className="w-4 h-4 text-[#173f7b]" />
                          <span>طلاب Classroom ({courseStudents.length})</span>
                        </div>
                        {selectedClass && (
                          <button
                            type="button"
                            disabled={courseDetailLoading || newStudentsFromCourse.length === 0}
                            onClick={requestImportStudentsFromClassroom}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                          >
                            استيراد ({newStudentsFromCourse.length}) إلى {selectedClass.name}
                          </button>
                        )}
                      </div>

                      {courseDetailLoading ? (
                        <div className="text-xs text-slate-500 py-4 text-center">
                          جاري تحميل قائمة الطلاب...
                        </div>
                      ) : courseStudents.length === 0 ? (
                        <div className="text-xs text-slate-500 py-4 text-center">
                          لا يوجد طلاب مسجلون في هذا الصف حالياً.
                        </div>
                      ) : (
                        <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-lg">
                          {courseStudents.map((st) => {
                            const fullName =
                              st.profile?.name?.fullName || st.profile?.emailAddress || st.userId;
                            const exists = existingStudentNames.has(normalizeArabicText(fullName));
                            return (
                              <div
                                key={st.userId}
                                className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-800 truncate">
                                    {fullName}
                                  </div>
                                  {st.profile?.emailAddress && (
                                    <div className="text-[11px] text-slate-400 truncate" dir="ltr">
                                      {st.profile.emailAddress}
                                    </div>
                                  )}
                                </div>
                                <span
                                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-md shrink-0 ${
                                    exists
                                      ? 'bg-slate-100 text-slate-600'
                                      : 'bg-emerald-50 text-emerald-700'
                                  }`}
                                >
                                  {exists ? 'موجود بالصف' : 'جديد'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Announcements & CourseWork Card */}
                    <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <Megaphone className="w-4 h-4 text-[#8a6816]" />
                          <span>نشر إعلان أو إضافة تقييم</span>
                        </div>
                        {selectedClass && (
                          <button
                            type="button"
                            onClick={handleFillSummaryAnnouncement}
                            className="text-[11px] font-semibold text-[#173f7b] hover:underline cursor-pointer"
                          >
                            تعبئة ملخص {selectedClass.name}
                          </button>
                        )}
                      </div>

                      <textarea
                        rows={3}
                        value={announcementText}
                        onChange={(e) => setAnnouncementText(e.target.value)}
                        placeholder="اكتب إعلاناً لصف Classroom (مثل ملخص نسبة النجاح وموعد استلام الشهادات)..."
                        className="w-full p-2.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25"
                      />
                      <button
                        type="button"
                        disabled={classroomBusy || !announcementText.trim()}
                        onClick={requestPostAnnouncement}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#b38b24] text-white text-xs font-semibold hover:brightness-95 cursor-pointer disabled:opacity-50"
                      >
                        <Megaphone className="w-3.5 h-3.5" />
                        <span>نشر الإعلان في Classroom</span>
                      </button>

                      <div className="pt-2 border-t border-slate-100 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                          <BookOpen className="w-3.5 h-3.5 text-[#173f7b]" />
                          <span>التقييمات والواجبات ({courseWork.length})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={newWorkTitle}
                            onChange={(e) => setNewWorkTitle(e.target.value)}
                            placeholder="عنوان تقييم جديد..."
                            className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                          />
                          <input
                            type="number"
                            min={1}
                            max={1000}
                            value={newWorkPoints}
                            onChange={(e) => setNewWorkPoints(e.target.value)}
                            className="w-16 px-2 py-1.5 text-xs font-mono-num border border-slate-200 rounded-lg text-center"
                          />
                          <button
                            type="button"
                            disabled={classroomBusy}
                            onClick={requestCreateCourseWork}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                          >
                            إضافة
                          </button>
                        </div>
                        {courseWork.length > 0 && (
                          <div className="max-h-24 overflow-y-auto space-y-1 text-[11px] text-slate-600">
                            {courseWork.map((cw) => (
                              <div
                                key={cw.id}
                                className="flex items-center justify-between gap-2 bg-slate-50 px-2.5 py-1 rounded"
                              >
                                <span className="truncate font-medium">{cw.title}</span>
                                <span className="font-mono-num text-slate-500 shrink-0">
                                  {cw.maxPoints ? `${cw.maxPoints} درجة` : ''}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
