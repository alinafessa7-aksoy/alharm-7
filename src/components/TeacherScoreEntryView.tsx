import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, CheckCircle2, Lock, RefreshCw, RotateCcw, Save, Search } from 'lucide-react';
import { flushPendingWritesToServer, getReadableFirestoreMessage } from '../lib/firebase';
import {
  normalizeArabicText,
  subjectMaxForTerm,
  subjectPassMark,
  termDisplayName,
} from '../lib/grading';
import { useOfflineSyncStatus } from '../lib/offlineSyncState';
import { logAuditEvent, saveTeacherSubjectScores } from '../services/firestoreService';
import type {
  SchoolClass,
  ScoreRecord,
  StaffMember,
  Student,
  Subject,
  TermKey,
} from '../types/school';

export function TeacherScoreEntryView({
  schoolClass,
  assignedSubjects,
  students,
  scores,
  term,
  isTermLocked,
  staff,
  onToast,
}: {
  schoolClass: SchoolClass | null;
  assignedSubjects: Subject[];
  students: Student[];
  scores: ScoreRecord[];
  term: TermKey;
  isTermLocked: boolean;
  staff: StaffMember;
  onToast: (kind: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const [dirtyCells, setDirtyCells] = useState<Set<string>>(() => new Set());
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncConfirmed, setSyncConfirmed] = useState(false);
  const syncConfirmedTimerRef = useRef<number | null>(null);
  const { pendingCount, hasServerPendingWrites, lastSyncedAt } = useOfflineSyncStatus();
  const hasQueuedServerWrites = pendingCount > 0 || hasServerPendingWrites;

  useEffect(() => {
    return () => {
      if (syncConfirmedTimerRef.current !== null) {
        window.clearTimeout(syncConfirmedTimerRef.current);
      }
    };
  }, []);

  const scoresMap = useMemo(() => {
    const map = new Map<string, ScoreRecord>();
    for (const sc of scores) {
      map.set(sc.id, sc);
    }
    return map;
  }, [scores]);

  // Reset search and dirty tracking when switching class or term
  useEffect(() => {
    setSearchQuery('');
    setDirtyCells(new Set());
  }, [schoolClass?.id, term]);

  // Populate / refresh non-dirty cells from live Firestore scores
  useEffect(() => {
    setDrafts((prev) => {
      const next: Record<string, Record<string, string>> = {};
      for (const st of students) {
        const scoreRec = scoresMap.get(`${st.id}_${term}`);
        const row: Record<string, string> = {};
        for (const subj of assignedSubjects) {
          const cellKey = `${st.id}::${subj.id}`;
          if (dirtyCells.has(cellKey) && prev[st.id]?.[subj.id] !== undefined) {
            row[subj.id] = prev[st.id][subj.id];
          } else {
            const val = scoreRec?.values?.[subj.id];
            row[subj.id] = typeof val === 'number' && Number.isFinite(val) ? String(val) : '';
          }
        }
        next[st.id] = row;
      }
      return next;
    });
  }, [students, assignedSubjects, scoresMap, term, dirtyCells]);

  const filteredStudents = useMemo(() => {
    const q = normalizeArabicText(searchQuery);
    if (!q) return students;
    return students.filter((s) => normalizeArabicText(s.name).includes(q));
  }, [students, searchQuery]);

  const validationErrors = useMemo(() => {
    const errs = new Map<string, string>();
    for (const st of students) {
      for (const subj of assignedSubjects) {
        const raw = (drafts[st.id]?.[subj.id] ?? '').trim();
        if (raw === '') continue;
        const max = subjectMaxForTerm(subj, term);
        const num = Number(raw);
        if (!Number.isFinite(num) || num < 0 || num > max) {
          errs.set(`${st.id}::${subj.id}`, `0 - ${max}`);
        }
      }
    }
    return errs;
  }, [students, assignedSubjects, drafts, term]);

  const hasUnsavedChanges = useMemo(() => {
    for (const st of students) {
      const scoreRec = scoresMap.get(`${st.id}_${term}`);
      for (const subj of assignedSubjects) {
        const savedVal = scoreRec?.values?.[subj.id];
        const savedStr = typeof savedVal === 'number' && Number.isFinite(savedVal) ? String(savedVal) : '';
        const draftStr = (drafts[st.id]?.[subj.id] ?? '').trim();
        if (draftStr !== savedStr) return true;
      }
    }
    return false;
  }, [students, assignedSubjects, scoresMap, drafts, term]);

  const completionStats = useMemo(() => {
    const totalCells = students.length * assignedSubjects.length;
    let filledCells = 0;
    for (const st of students) {
      const scoreRec = scoresMap.get(`${st.id}_${term}`);
      for (const subj of assignedSubjects) {
        if (typeof scoreRec?.values?.[subj.id] === 'number') {
          filledCells += 1;
        }
      }
    }
    return { filledCells, totalCells };
  }, [students, assignedSubjects, scoresMap, term]);

  if (!schoolClass) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <h2 className="text-lg font-bold text-slate-900">لا توجد صفوف مسندة لحسابك</h2>
        <p className="text-sm text-slate-600 mt-2">
          يرجى مراجعة إدارة المدرسة لتحديد الصفوف والمواد التي تدرّسها.
        </p>
      </div>
    );
  }

  if (assignedSubjects.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <h2 className="text-lg font-bold text-slate-900">لا توجد مواد مسندة لك في {schoolClass.name}</h2>
        <p className="text-sm text-slate-600 mt-2">
          تأكد من اختيار صف آخر من القائمة أعلاه أو مراجعة إدارة المدرسة لتعيين موادك لهذا الصف.
        </p>
      </div>
    );
  }

  if (students.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <h2 className="text-lg font-bold text-slate-900">لا يوجد طلاب في {schoolClass.name}</h2>
        <p className="text-sm text-slate-600 mt-2">
          لم تقم إدارة المدرسة بإضافة طلاب إلى هذا الصف حتى الآن.
        </p>
      </div>
    );
  }

  function handleCellChange(studentId: string, subjId: string, value: string) {
    setDrafts((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        [subjId]: value,
      },
    }));

    const scoreRec = scoresMap.get(`${studentId}_${term}`);
    const savedVal = scoreRec?.values?.[subjId];
    const savedStr = typeof savedVal === 'number' && Number.isFinite(savedVal) ? String(savedVal) : '';
    const key = `${studentId}::${subjId}`;

    setDirtyCells((prev) => {
      const next = new Set(prev);
      if (value.trim() === savedStr) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  function handleResetChanges() {
    setDirtyCells(new Set());
    const fresh: Record<string, Record<string, string>> = {};
    for (const st of students) {
      const scoreRec = scoresMap.get(`${st.id}_${term}`);
      const row: Record<string, string> = {};
      for (const subj of assignedSubjects) {
        const val = scoreRec?.values?.[subj.id];
        row[subj.id] = typeof val === 'number' && Number.isFinite(val) ? String(val) : '';
      }
      fresh[st.id] = row;
    }
    setDrafts(fresh);
  }

  function collectUpdates(): Array<{ studentId: string; subjectValues: Record<string, number | null> }> {
    const updates: Array<{ studentId: string; subjectValues: Record<string, number | null> }> = [];
    for (const st of students) {
      const scoreRec = scoresMap.get(`${st.id}_${term}`);
      const subjectValues: Record<string, number | null> = {};
      let studentChanged = false;

      for (const subj of assignedSubjects) {
        const raw = (drafts[st.id]?.[subj.id] ?? '').trim();
        const prevVal = scoreRec?.values?.[subj.id];
        const nextNum = raw === '' ? null : Number(raw);
        const prevNum = typeof prevVal === 'number' && Number.isFinite(prevVal) ? prevVal : null;

        if (nextNum !== prevNum) {
          subjectValues[subj.id] = nextNum;
          studentChanged = true;
        }
      }

      if (studentChanged) {
        updates.push({ studentId: st.id, subjectValues });
      }
    }
    return updates;
  }

  async function persistUpdates(
    updates: Array<{ studentId: string; subjectValues: Record<string, number | null> }>,
  ): Promise<{ queuedOffline: boolean }> {
    if (!schoolClass) return { queuedOffline: false };
    const allowedIds = assignedSubjects.map((s) => s.id);
    const result = await saveTeacherSubjectScores(
      schoolClass.id,
      term,
      updates,
      allowedIds,
      staff,
      scoresMap,
    );
    setDirtyCells(new Set());
    const subjNames = assignedSubjects.map((s) => s.name).join('، ');
    void logAuditEvent(
      staff,
      'رصد درجات مادة',
      `${schoolClass.name} (${termDisplayName(term)}) — ${subjNames} (${updates.length} طالب)`,
      schoolClass.id,
    );
    return result;
  }

  function showConfirmedBadge() {
    if (syncConfirmedTimerRef.current !== null) {
      window.clearTimeout(syncConfirmedTimerRef.current);
    }
    setSyncConfirmed(true);
    syncConfirmedTimerRef.current = window.setTimeout(() => {
      setSyncConfirmed(false);
    }, 3500);
  }

  async function handleSaveAll(e: React.FormEvent) {
    e.preventDefault();
    if (!schoolClass) return;
    if (isTermLocked) {
      onToast('error', 'هذه الفترة معتمدة ومقفلة؛ لا يمكن تعديل الدرجات إلا بعد فتحها من المدير.');
      return;
    }
    if (validationErrors.size > 0) {
      onToast('error', 'توجد درجات غير صالحة أو تتجاوز الدرجة الكاملة للمادة؛ راجع الخانات المظللة بالأحمر.');
      return;
    }

    const updates = collectUpdates();
    if (updates.length === 0) {
      onToast('info', 'لا توجد تعديلات جديدة لحفظها.');
      return;
    }

    setSaving(true);
    try {
      const result = await persistUpdates(updates);
      onToast(
        result.queuedOffline ? 'info' : 'success',
        result.queuedOffline
          ? `تم حفظ درجات ${updates.length} طالب محلياً — ستتم المزامنة تلقائياً عند عودة الشبكة.`
          : `تم حفظ درجات ${updates.length} طالب في ${schoolClass.name} بنجاح.`,
      );
      if (!result.queuedOffline) {
        showConfirmedBadge();
      }
    } catch (err) {
      onToast('error', getReadableFirestoreMessage(err, 'تعذر حفظ الدرجات.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncVerify() {
    if (!schoolClass || syncing || saving) return;

    const updates = !isTermLocked ? collectUpdates() : [];
    if (updates.length > 0 && validationErrors.size > 0) {
      onToast(
        'error',
        'توجد درجات غير صالحة أو تتجاوز الدرجة الكاملة للمادة؛ راجع الخانات المظللة بالأحمر قبل المزامنة.',
      );
      return;
    }

    setSyncing(true);
    setSyncConfirmed(false);
    let savedLocallyOnly = false;
    let savedCount = 0;

    try {
      if (updates.length > 0) {
        const result = await persistUpdates(updates);
        savedCount = updates.length;
        savedLocallyOnly = result.queuedOffline;
      }

      const synced = await flushPendingWritesToServer(15_000);
      if (synced) {
        showConfirmedBadge();
        onToast(
          'success',
          savedCount > 0
            ? `تم حفظ ومزامنة درجات ${savedCount} طالب والتأكد من اكتمال الحفظ على السحابة.`
            : 'اكتملت المزامنة وتم التأكد من حفظ جميع الدرجات على السحابة.',
        );
      } else {
        onToast(
          'info',
          savedLocallyOnly || savedCount > 0
            ? 'تم حفظ التعديلات محلياً، وتعذر تأكيد رفعها الآن — تحقق من الاتصال وأعد الضغط على «مزامنة».'
            : 'تعذر التأكد من اكتمال المزامنة حالياً — تحقق من اتصال الإنترنت ثم أعد المحاولة.',
        );
      }
    } catch (err) {
      onToast('error', getReadableFirestoreMessage(err, 'تعذر إتمام عملية المزامنة.'));
    } finally {
      setSyncing(false);
    }
  }

  const lastSyncedLabel = useMemo(() => {
    if (!lastSyncedAt) return null;
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(lastSyncedAt));
    } catch {
      return null;
    }
  }, [lastSyncedAt]);

  return (
    <form onSubmit={handleSaveAll} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      {/* Simple Header Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#173f7b]" />
            <h2 className="text-base font-bold text-slate-900">
              رصد درجات {schoolClass.name} — {termDisplayName(term)}
            </h2>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            المواد المخولة لك:{' '}
            <span className="font-semibold text-[#173f7b]">
              {assignedSubjects.map((s) => s.name).join(' · ')}
            </span>
            <span className="text-slate-400 mx-1.5">|</span>
            <span className="font-mono-num text-slate-500">
              المرصود: {completionStats.filledCells} / {completionStats.totalCells}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث باسم الطالب..."
              className="w-56 pr-9 pl-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25 focus:border-[#173f7b]"
            />
          </div>

          {hasUnsavedChanges && !isTermLocked && (
            <button
              type="button"
              disabled={saving}
              onClick={handleResetChanges}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>تراجع</span>
            </button>
          )}

          <button
            type="button"
            disabled={syncing || saving}
            onClick={() => void handleSyncVerify()}
            title="التأكد من رفع وحفظ جميع الدرجات على السحابة"
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${
              syncConfirmed && !hasUnsavedChanges && !hasQueuedServerWrites
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : hasQueuedServerWrites
                  ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'border-slate-200 bg-white text-[#173f7b] hover:bg-slate-50'
            }`}
          >
            {syncing ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : syncConfirmed && !hasUnsavedChanges && !hasQueuedServerWrites ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            <span>
              {syncing
                ? 'جاري المزامنة...'
                : syncConfirmed && !hasUnsavedChanges && !hasQueuedServerWrites
                  ? 'تمت المزامنة'
                  : hasQueuedServerWrites && pendingCount > 0
                    ? `مزامنة (${pendingCount})`
                    : 'مزامنة'}
            </span>
          </button>

          <button
            type="submit"
            disabled={saving || syncing || isTermLocked || !hasUnsavedChanges}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#173f7b] text-white text-sm font-semibold hover:bg-[#133364] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'جاري الحفظ...' : 'حفظ الدرجات'}</span>
          </button>
        </div>
      </div>

      {isTermLocked && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
          <Lock className="w-4 h-4 shrink-0" />
          <span>هذه الفترة معتمدة ومقفلة ولا يمكن تعديل درجاتها إلا بعد فتحها من مدير المدرسة.</span>
        </div>
      )}

      {/* Clean Students × Teacher's Subjects Table */}
      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full text-sm border-collapse text-right">
          <thead>
            <tr className="bg-slate-50 text-xs text-[#173f7b] border-b border-slate-200">
              <th className="py-2.5 px-3 font-semibold text-center w-12">#</th>
              <th className="py-2.5 px-3 font-semibold min-w-[200px]">اسم الطالب</th>
              {assignedSubjects.map((subj) => {
                const max = subjectMaxForTerm(subj, term);
                const pass = subjectPassMark(max);
                return (
                  <th key={subj.id} className="py-2.5 px-3 font-semibold text-center min-w-[140px]">
                    <div>{subj.name}</div>
                    <div className="text-[11px] font-normal text-slate-500 font-mono-num mt-0.5">
                      الكاملة: {max} · النجاح: {pass}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredStudents.length === 0 ? (
              <tr>
                <td
                  colSpan={2 + assignedSubjects.length}
                  className="py-8 text-center text-sm text-slate-500"
                >
                  لا يوجد طلاب مطابقون للبحث.
                </td>
              </tr>
            ) : (
              filteredStudents.map((st) => {
                const originalIndex = students.findIndex((item) => item.id === st.id);
                return (
                  <tr key={st.id} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 text-center text-xs font-mono-num text-slate-400">
                      {originalIndex + 1}
                    </td>
                    <td className="py-2 px-3 font-medium text-slate-900">{st.name}</td>
                    {assignedSubjects.map((subj) => {
                      const max = subjectMaxForTerm(subj, term);
                      const pass = subjectPassMark(max);
                      const cellKey = `${st.id}::${subj.id}`;
                      const valStr = drafts[st.id]?.[subj.id] ?? '';
                      const err = validationErrors.get(cellKey);
                      const isDirtyCell = dirtyCells.has(cellKey);
                      const trimmed = valStr.trim();
                      const num = trimmed === '' ? null : Number(trimmed);
                      const isFail = !err && num !== null && num < pass;

                      return (
                        <td key={subj.id} className="py-2 px-3 text-center">
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={max}
                            disabled={isTermLocked || saving || syncing}
                            value={valStr}
                            onChange={(e) => handleCellChange(st.id, subj.id, e.target.value)}
                            aria-label={`${subj.name} — ${st.name}`}
                            placeholder="—"
                            className={`w-24 px-2.5 py-1.5 text-sm font-mono-num text-center border rounded-lg focus:outline-none focus:ring-2 disabled:bg-slate-100 disabled:text-slate-500 ${
                              err
                                ? 'border-red-400 bg-red-50/50 text-red-800 focus:ring-red-200'
                                : isDirtyCell
                                  ? 'border-amber-400 bg-amber-50/40 focus:ring-amber-200'
                                  : isFail
                                    ? 'border-rose-300 text-rose-700 focus:ring-[#173f7b]/25 focus:border-[#173f7b]'
                                    : 'border-slate-200 focus:ring-[#173f7b]/25 focus:border-[#173f7b]'
                            }`}
                          />
                          {err && (
                            <div className="text-[11px] text-red-700 font-mono-num mt-0.5">
                              {err}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Footer Save Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-500">
        <div>
          {hasUnsavedChanges ? (
            <span className="text-amber-700 font-semibold">
              توجد تعديلات غير محفوظة — اضغط «حفظ الدرجات» أو «مزامنة» لتثبيتها والتأكد من رفعها.
            </span>
          ) : hasQueuedServerWrites ? (
            <span className="text-amber-700 font-semibold">
              توجد درجات بانتظار تأكيد الرفع — اضغط «مزامنة» للتأكد من اكتمال الحفظ.
            </span>
          ) : (
            <span>
              يمكنك إدخال درجات طلاب مادتك وترك أي خانة فارغة لحذف درجتها.
              {lastSyncedLabel && (
                <span className="text-emerald-700 font-semibold mr-2">
                  · آخر مزامنة مؤكدة: <span className="font-mono-num">{lastSyncedLabel}</span>
                </span>
              )}
            </span>
          )}
        </div>
        {hasUnsavedChanges && !isTermLocked && (
          <button
            type="submit"
            disabled={saving || syncing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#173f7b] text-white text-xs font-semibold hover:bg-[#133364] cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'جاري الحفظ...' : 'حفظ التعديلات'}</span>
          </button>
        )}
      </div>
    </form>
  );
}
