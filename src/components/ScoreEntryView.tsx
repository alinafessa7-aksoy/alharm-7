import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  Pencil,
  RotateCcw,
  Save,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { getReadableFirestoreMessage } from '../lib/firebase';
import {
  normalizeArabicText,
  subjectMaxForTerm,
  subjectPassMark,
  termDisplayName,
} from '../lib/grading';
import {
  MAX_LENGTHS,
  type ClassTermSummary,
  type SchoolClass,
  type ScoreRecord,
  type StaffMember,
  type Student,
  type Subject,
  type TermKey,
} from '../types/school';
import {
  addStudent,
  logAuditEvent,
  saveStudentTermScore,
  updateStudentName,
} from '../services/firestoreService';

export function ScoreEntryView({
  schoolClass,
  subjects,
  students,
  scores,
  summary,
  term,
  isTermLocked,
  staff,
  onToast,
  onGoAdmin,
}: {
  schoolClass: SchoolClass | null;
  subjects: Subject[];
  students: Student[];
  scores: ScoreRecord[];
  summary: ClassTermSummary;
  term: TermKey;
  isTermLocked: boolean;
  staff: StaffMember;
  onToast: (kind: 'success' | 'error' | 'info', text: string) => void;
  onGoAdmin: (() => void) | null;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [draftNotes, setDraftNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Add / edit student inline states (available to Guide, Deputy, and Admin)
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [newStudentName, setNewStudentName] = useState('');
  const [studentBusy, setStudentBusy] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [editStudentName, setEditStudentName] = useState('');

  const isLockedForUser = isTermLocked && staff.role !== 'admin' && staff.role !== 'deputy';

  // Reset selected student cleanly when class changes
  useEffect(() => {
    setSearchQuery('');
    setShowAddStudent(false);
    setNewStudentName('');
    setEditingName(false);
    setEditStudentName('');
    setSelectedStudentId(students[0]?.id || '');
  }, [schoolClass?.id]);

  // Keep selectedStudentId valid if students list updates
  useEffect(() => {
    if (students.length === 0) {
      setSelectedStudentId('');
      setEditingName(false);
      return;
    }
    if (!students.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(students[0].id);
      setEditingName(false);
    }
  }, [students, selectedStudentId]);

  const filteredStudents = useMemo(() => {
    const q = normalizeArabicText(searchQuery);
    if (!q) return students;
    return students.filter((s) => normalizeArabicText(s.name).includes(q));
  }, [students, searchQuery]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || null,
    [students, selectedStudentId],
  );

  const selectedIndex = useMemo(
    () => students.findIndex((s) => s.id === selectedStudentId),
    [students, selectedStudentId],
  );

  const existingRecord = useMemo(
    () => scores.find((sc) => sc.studentId === selectedStudentId && sc.term === term),
    [scores, selectedStudentId, term],
  );

  const selectedComputed = useMemo(
    () => summary.results.find((r) => r.student.id === selectedStudentId) || null,
    [summary.results, selectedStudentId],
  );

  // Populate draft inputs when student, term, subjects, or stored record changes
  useEffect(() => {
    const next: Record<string, string> = {};
    for (const subj of subjects) {
      const val = existingRecord?.values?.[subj.id];
      next[subj.id] = typeof val === 'number' && Number.isFinite(val) ? String(val) : '';
    }
    setDraftValues(next);
    setDraftNotes(existingRecord?.notes ?? '');
  }, [selectedStudentId, term, existingRecord, subjects]);

  const isDirty = useMemo(() => {
    if (!selectedStudent) return false;
    const savedNotes = existingRecord?.notes ?? '';
    if (draftNotes !== savedNotes) return true;
    for (const subj of subjects) {
      const savedVal = existingRecord?.values?.[subj.id];
      const savedStr = typeof savedVal === 'number' && Number.isFinite(savedVal) ? String(savedVal) : '';
      if ((draftValues[subj.id] ?? '') !== savedStr) return true;
    }
    return false;
  }, [selectedStudent, existingRecord, draftNotes, draftValues, subjects]);

  const validationErrors = useMemo(() => {
    const errs: Record<string, string> = {};
    for (const subj of subjects) {
      const raw = (draftValues[subj.id] ?? '').trim();
      const max = subjectMaxForTerm(subj, term);
      if (raw === '') {
        continue;
      }
      const num = Number(raw);
      if (!Number.isFinite(num) || num < 0 || num > max) {
        errs[subj.id] = `بين 0 و ${max}`;
      }
    }
    return errs;
  }, [subjects, draftValues, term]);

  const canManageAcademics = staff.role === 'admin' || staff.role === 'deputy';

  if (!schoolClass) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <h2 className="text-lg font-bold text-slate-900">لا توجد صفوف متاحة</h2>
        <p className="text-sm text-slate-600 mt-2">
          {canManageAcademics
            ? 'ابدأ بإضافة صفوف المدرسة والمواد الدراسية من لوحة الإدارة.'
            : 'لم يتم ربط أي صف بحسابك حالياً. يرجى مراجعة إدارة المدرسة.'}
        </p>
        {canManageAcademics && onGoAdmin && (
          <button
            type="button"
            onClick={onGoAdmin}
            className="mt-5 px-5 py-2.5 rounded-lg bg-[#173f7b] text-white text-sm font-semibold hover:bg-[#133364] transition-colors cursor-pointer"
          >
            الانتقال إلى إدارة الصفوف
          </button>
        )}
      </div>
    );
  }

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!schoolClass) return;
    const clean = newStudentName.trim();
    if (!clean) {
      onToast('error', 'اكتب اسم الطالب أولاً.');
      return;
    }
    if (students.some((s) => s.name.trim() === clean)) {
      onToast('error', 'هذا الطالب مسجل بالفعل في هذا الصف.');
      return;
    }

    setStudentBusy(true);
    try {
      const maxOrder = students.reduce((m, s) => Math.max(m, s.order || 0), 0);
      const newId = await addStudent(schoolClass.id, clean, maxOrder + 1);
      void logAuditEvent(staff, 'إضافة طالب', `${clean} — ${schoolClass.name}`, schoolClass.id);
      setNewStudentName('');
      setShowAddStudent(false);
      setSelectedStudentId(newId);
      onToast('success', `تمت إضافة الطالب "${clean}" بنجاح.`);
    } catch (err) {
      onToast('error', getReadableFirestoreMessage(err, 'تعذرت إضافة الطالب.'));
    } finally {
      setStudentBusy(false);
    }
  }

  async function handleSaveStudentName() {
    if (!schoolClass || !selectedStudent) return;
    const clean = editStudentName.trim();
    if (!clean) {
      onToast('error', 'اسم الطالب مطلوب.');
      return;
    }
    if (students.some((s) => s.id !== selectedStudent.id && s.name.trim() === clean)) {
      onToast('error', 'يوجد طالب آخر بنفس الاسم في هذا الصف.');
      return;
    }
    if (clean === selectedStudent.name.trim()) {
      setEditingName(false);
      return;
    }

    setStudentBusy(true);
    try {
      await updateStudentName(schoolClass.id, selectedStudent.id, clean);
      void logAuditEvent(
        staff,
        'تعديل اسم طالب',
        `${selectedStudent.name} -> ${clean} — ${schoolClass.name}`,
        schoolClass.id,
      );
      setEditingName(false);
      onToast('success', 'تم تحديث اسم الطالب بنجاح.');
    } catch (err) {
      onToast('error', getReadableFirestoreMessage(err, 'تعذر تعديل اسم الطالب.'));
    } finally {
      setStudentBusy(false);
    }
  }

  if (students.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-xl mx-auto text-center space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">لا يوجد طلاب في {schoolClass.name}</h2>
          <p className="text-sm text-slate-600 mt-2">
            يمكنك إضافة أول طالب لهذا الصف مباشرة أدناه للبدء في رصد الدرجات.
          </p>
        </div>

        <form onSubmit={handleAddStudent} className="flex flex-wrap items-center gap-2 text-right">
          <input
            type="text"
            maxLength={MAX_LENGTHS.STUDENT_NAME}
            value={newStudentName}
            onChange={(e) => setNewStudentName(e.target.value)}
            placeholder="الاسم الرباعي للطالب..."
            className="flex-1 min-w-[200px] px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25"
          />
          <button
            type="submit"
            disabled={studentBusy}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#173f7b] text-white text-sm font-semibold hover:bg-[#133364] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            <span>{studentBusy ? 'جاري الإضافة...' : 'إضافة طالب'}</span>
          </button>
        </form>

        {canManageAcademics && onGoAdmin && (
          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onGoAdmin}
              className="text-xs font-semibold text-[#173f7b] hover:underline cursor-pointer"
            >
              أو استيراد قائمة أسماء دفعة واحدة من إدارة الصفوف
            </button>
          </div>
        )}
      </div>
    );
  }

  if (subjects.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <h2 className="text-lg font-bold text-slate-900">لا توجد مواد دراسية في {schoolClass.name}</h2>
        <p className="text-sm text-slate-600 mt-2">
          {canManageAcademics
            ? 'أضف مواد الصف ودرجاتها الكاملة من إدارة الصفوف أولاً.'
            : 'لم تضف الإدارة مواداً دراسية لهذا الصف بعد.'}
        </p>
        {canManageAcademics && onGoAdmin && (
          <button
            type="button"
            onClick={onGoAdmin}
            className="mt-5 px-5 py-2.5 rounded-lg bg-[#173f7b] text-white text-sm font-semibold hover:bg-[#133364] transition-colors cursor-pointer"
          >
            إضافة مواد
          </button>
        )}
      </div>
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!schoolClass || !selectedStudent) return;
    if (isLockedForUser) {
      onToast('error', 'هذه الفترة معتمدة ومقفلة؛ لا يمكن تعديل الدرجات إلا من الإدارة.');
      return;
    }

    const firstInvalid = subjects.find((s) => validationErrors[s.id]);
    if (firstInvalid) {
      const max = subjectMaxForTerm(firstInvalid, term);
      onToast('error', `راجع درجة مادة "${firstInvalid.name}"؛ يجب أن تكون رقماً بين 0 و ${max}.`);
      return;
    }

    const numericValues: Record<string, number> = {};
    for (const s of subjects) {
      const raw = (draftValues[s.id] ?? '').trim();
      if (raw !== '') {
        numericValues[s.id] = Number(raw);
      }
    }

    setSaving(true);
    try {
      const result = await saveStudentTermScore(
        schoolClass.id,
        selectedStudent.id,
        term,
        numericValues,
        draftNotes,
        staff,
        existingRecord,
      );
      void logAuditEvent(
        staff,
        'حفظ درجات',
        `${schoolClass.name} — ${selectedStudent.name} (${termDisplayName(term)}): ${Object.keys(numericValues).length} مادة`,
        schoolClass.id,
      );
      onToast(
        result.queuedOffline ? 'info' : 'success',
        result.queuedOffline
          ? `تم حفظ درجات "${selectedStudent.name}" محلياً — ستتم المزامنة تلقائياً عند عودة الشبكة.`
          : `تم حفظ درجات "${selectedStudent.name}" في ${termDisplayName(term)} بنجاح.`,
      );
    } catch (err) {
      onToast('error', getReadableFirestoreMessage(err, 'تعذر حفظ الدرجات.'));
    } finally {
      setSaving(false);
    }
  }

  function handleSelectStudent(id: string) {
    setEditingName(false);
    setSelectedStudentId(id);
  }

  function handleStep(delta: number) {
    if (students.length === 0) return;
    const nextIdx = Math.max(0, Math.min(students.length - 1, selectedIndex + delta));
    setEditingName(false);
    setSelectedStudentId(students[nextIdx].id);
  }

  function handleResetDraft() {
    const next: Record<string, string> = {};
    for (const subj of subjects) {
      const val = existingRecord?.values?.[subj.id];
      next[subj.id] = typeof val === 'number' && Number.isFinite(val) ? String(val) : '';
    }
    setDraftValues(next);
    setDraftNotes(existingRecord?.notes ?? '');
  }

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start w-full min-w-0">
      {/* Right column: Smart Student Selector + Inline Add Student */}
      <div className="lg:col-span-4 min-w-0 bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">قائمة الطلاب</h2>
            <span className="text-xs text-slate-500 font-mono-num">
              {summary.completeCount} / {summary.totalStudents} مكتمل
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowAddStudent((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              showAddStudent
                ? 'bg-slate-100 text-slate-700 border-slate-300'
                : 'bg-[#173f7b]/5 text-[#173f7b] border-[#173f7b]/20 hover:bg-[#173f7b]/10'
            }`}
          >
            {showAddStudent ? <X className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
            <span>{showAddStudent ? 'إلغاء' : 'إضافة طالب'}</span>
          </button>
        </div>

        {showAddStudent && (
          <form
            onSubmit={handleAddStudent}
            className="mb-3 p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2"
          >
            <label htmlFor="quick_add_student" className="block text-xs font-semibold text-slate-700">
              إضافة طالب جديد إلى {schoolClass.name}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="quick_add_student"
                type="text"
                maxLength={MAX_LENGTHS.STUDENT_NAME}
                value={newStudentName}
                onChange={(e) => setNewStudentName(e.target.value)}
                placeholder="الاسم الرباعي للطالب..."
                className="flex-1 min-w-0 px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25"
              />
              <button
                type="submit"
                disabled={studentBusy}
                className="px-3 py-1.5 rounded-lg bg-[#173f7b] text-white text-xs font-semibold hover:bg-[#133364] cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {studentBusy ? 'حفظ...' : 'إضافة'}
              </button>
            </div>
          </form>
        )}

        <div className="relative mb-3">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث باسم الطالب..."
            className="w-full pr-9 pl-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25 focus:border-[#173f7b]"
          />
        </div>

        <div className="divide-y divide-slate-100 max-h-[440px] overflow-y-auto border border-slate-100 rounded-lg">
          {filteredStudents.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">لا يوجد طلاب مطابقون للبحث.</div>
          ) : (
            filteredStudents.map((st) => {
              const comp = summary.results.find((r) => r.student.id === st.id);
              const isSelected = st.id === selectedStudentId;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleSelectStudent(st.id)}
                  className={`w-full text-right px-3 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#173f7b] text-white' : 'hover:bg-slate-50 text-slate-800'
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span
                      className={`text-xs font-mono-num w-6 shrink-0 ${
                        isSelected ? 'text-slate-200' : 'text-slate-400'
                      }`}
                    >
                      {(comp?.listIndex ?? 0) + 1}.
                    </span>
                    <span className="text-sm font-medium truncate">{st.name}</span>
                  </div>
                  <span
                    className={`text-xs shrink-0 ${
                      isSelected
                        ? 'text-slate-100'
                        : comp?.complete
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {comp?.complete ? `${comp.ratio.toFixed(0)}%` : 'ناقص'}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Left column: Score Entry Form */}
      <div className="lg:col-span-8 min-w-0 bg-white border border-slate-200 rounded-xl p-6">
        {selectedStudent && (
          <form onSubmit={handleSave}>
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>{schoolClass.name}</span>
                  <span aria-hidden="true">·</span>
                  <span>{termDisplayName(term)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">قيد رقم {selectedIndex + 1}</span>
                  {selectedComputed?.rank !== null && selectedComputed?.rank !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">الترتيب الأكاديمي: {selectedComputed.rank}</span>
                    </>
                  )}
                </div>
                {editingName ? (
                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                    <input
                      type="text"
                      maxLength={MAX_LENGTHS.STUDENT_NAME}
                      value={editStudentName}
                      onChange={(e) => setEditStudentName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                          void handleSaveStudentName();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setEditingName(false);
                        }
                      }}
                      aria-label="تعديل اسم الطالب"
                      className="px-3 py-1.5 text-base font-bold text-slate-900 border border-[#173f7b]/40 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25 w-full sm:w-auto sm:min-w-[220px] max-w-full"
                    />
                    <button
                      type="button"
                      disabled={studentBusy}
                      onClick={() => void handleSaveStudentName()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>حفظ الاسم</span>
                    </button>
                    <button
                      type="button"
                      disabled={studentBusy}
                      onClick={() => setEditingName(false)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>إلغاء</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 mt-1">
                    <h2 className="text-xl font-bold text-slate-900">{selectedStudent.name}</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setEditStudentName(selectedStudent.name);
                        setEditingName(true);
                      }}
                      aria-label="تعديل اسم الطالب"
                      title="تعديل اسم الطالب"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 text-xs font-medium text-slate-600 hover:text-[#173f7b] hover:bg-slate-50 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>تعديل الاسم</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={selectedIndex <= 0}
                  onClick={() => handleStep(-1)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <ChevronRight className="w-4 h-4" />
                  <span>السابق</span>
                </button>
                <button
                  type="button"
                  disabled={selectedIndex >= students.length - 1}
                  onClick={() => handleStep(1)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <span>التالي</span>
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>

            {isLockedForUser ? (
              <div className="mt-4 flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
                <Lock className="w-4 h-4 shrink-0" />
                <span>هذه الفترة معتمدة ومقفلة ولا يمكن تعديل درجاتها إلا بعد فتحها من المدير.</span>
              </div>
            ) : isTermLocked ? (
              <div className="mt-4 flex items-center gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800">
                <Lock className="w-4 h-4 shrink-0" />
                <span>تنبيه: هذه الفترة معتمدة (مقفلة للوكلاء والمرشدين)، ويمكنك التعديل بصفتك المدير.</span>
              </div>
            ) : null}

            <div className="grid sm:grid-cols-2 gap-4 py-6">
              {subjects.map((subj) => {
                const max = subjectMaxForTerm(subj, term);
                const pass = subjectPassMark(max);
                const rawVal = draftValues[subj.id] ?? '';
                const numVal = rawVal.trim() === '' ? null : Number(rawVal);
                const invalid =
                  rawVal.trim() !== '' && (!Number.isFinite(numVal) || numVal! < 0 || numVal! > max);

                return (
                  <div key={subj.id}>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor={`score_${subj.id}`}
                        className="text-sm font-semibold text-slate-800"
                      >
                        {subj.name}
                      </label>
                      <span className="text-xs text-slate-500 font-mono-num">
                        الكاملة: {max} · النجاح: {pass}
                      </span>
                    </div>
                    <input
                      id={`score_${subj.id}`}
                      type="number"
                      step="0.5"
                      min={0}
                      max={max}
                      disabled={isLockedForUser}
                      value={rawVal}
                      onChange={(e) =>
                        setDraftValues((prev) => ({ ...prev, [subj.id]: e.target.value }))
                      }
                      placeholder={`أدخل درجة من 0 إلى ${max} (اختياري)`}
                      className={`w-full px-3.5 py-2.5 text-sm font-mono-num border rounded-lg focus:outline-none focus:ring-2 disabled:bg-slate-100 disabled:text-slate-500 ${
                        invalid
                          ? 'border-red-400 focus:ring-red-200 bg-red-50/40'
                          : 'border-slate-200 focus:ring-[#173f7b]/25 focus:border-[#173f7b]'
                      }`}
                    />
                    {invalid && (
                      <p className="text-xs text-red-700 mt-1">
                        الدرجة يجب أن تكون بين 0 و {max}.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="pb-5">
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="guide_notes" className="text-sm font-semibold text-slate-800">
                  ملاحظات مرشد الصف (تظهر في الشهادة)
                </label>
                <span className="text-xs text-slate-400 font-mono-num">
                  {draftNotes.length} / {MAX_LENGTHS.NOTES}
                </span>
              </div>
              <textarea
                id="guide_notes"
                rows={2}
                disabled={isLockedForUser}
                maxLength={MAX_LENGTHS.NOTES}
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                placeholder="ملاحظة اختيارية حول مستوى الطالب أو انضباطه..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25 focus:border-[#173f7b] disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
              <div className="text-xs text-slate-500">
                {isDirty ? (
                  <span className="text-amber-700 font-medium">توجد تعديلات غير محفوظة</span>
                ) : existingRecord?.updatedByName ? (
                  <span>آخر حفظ بواسطة: {existingRecord.updatedByName}</span>
                ) : (
                  <span>يمكن حفظ بعض المواد وترك الباقي فارغاً؛ ترك الخانة فارغة يحذف درجتها.</span>
                )}
              </div>

              <div className="flex items-center gap-3">
                {isDirty && !isLockedForUser && (
                  <button
                    type="button"
                    onClick={handleResetDraft}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>تراجع</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving || isLockedForUser}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#173f7b] text-white text-sm font-semibold hover:bg-[#133364] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'جاري الحفظ...' : `حفظ درجات ${termDisplayName(term)}`}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
