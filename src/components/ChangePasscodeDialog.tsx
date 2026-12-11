import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { getReadableFirestoreMessage } from '../lib/firebase';
import { changeOwnStaffPasscode } from '../services/firestoreService';
import type { StaffMember } from '../types/school';

export function ChangePasscodeDialog({
  open,
  staff,
  onClose,
  onSuccess,
}: {
  open: boolean;
  staff: StaffMember;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCurrentPasscode('');
      setNewPasscode('');
      setConfirmPasscode('');
      setShowCurrent(false);
      setShowNew(false);
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!currentPasscode.trim()) {
      setError('يرجى إدخال كلمة السر الحالية.');
      return;
    }
    const nextTrimmed = newPasscode.trim();
    if (nextTrimmed.length < 4 || nextTrimmed.length > 64) {
      setError('كلمة السر الجديدة يجب أن تكون بين 4 و 64 حرفاً أو رقماً.');
      return;
    }
    if (nextTrimmed !== confirmPasscode.trim()) {
      setError('كلمة السر الجديدة وتأكيدها غير متطابقين.');
      return;
    }

    setBusy(true);
    try {
      await changeOwnStaffPasscode(staff, currentPasscode, nextTrimmed);
      onSuccess();
      onClose();
    } catch (err) {
      setError(getReadableFirestoreMessage(err, 'تعذر تغيير كلمة السر. يرجى المحاولة مرة أخرى.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change_passcode_title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#173f7b]/10 text-[#173f7b] flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 id="change_passcode_title" className="text-base font-bold text-slate-900">
                تغيير كلمة السر الشخصية
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {staff.displayName} · <span className="font-semibold">{staff.username}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            يمكنك استبدال كلمة السر الافتراضية (<span className="font-mono-num font-semibold">1234</span>) أو الحالية بكلمة سر خاصة بك لا يقل طولها عن 4 رموز.
          </p>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="cur_passcode" className="block text-xs font-semibold text-slate-700 mb-1">
              كلمة السر الحالية
            </label>
            <div className="relative">
              <input
                id="cur_passcode"
                type={showCurrent ? 'text' : 'password'}
                autoComplete="current-password"
                maxLength={64}
                value={currentPasscode}
                onChange={(e) => setCurrentPasscode(e.target.value)}
                placeholder="أدخل كلمة السر الحالية (مثلاً 1234)"
                className="w-full pl-9 pr-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                aria-label={showCurrent ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="new_passcode" className="block text-xs font-semibold text-slate-700 mb-1">
              كلمة السر الجديدة
            </label>
            <div className="relative">
              <input
                id="new_passcode"
                type={showNew ? 'text' : 'password'}
                autoComplete="new-password"
                maxLength={64}
                value={newPasscode}
                onChange={(e) => setNewPasscode(e.target.value)}
                placeholder="4 أحرف أو أرقام على الأقل"
                className="w-full pl-9 pr-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                aria-label={showNew ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="confirm_passcode" className="block text-xs font-semibold text-slate-700 mb-1">
              تأكيد كلمة السر الجديدة
            </label>
            <input
              id="confirm_passcode"
              type={showNew ? 'text' : 'password'}
              autoComplete="new-password"
              maxLength={64}
              value={confirmPasscode}
              onChange={(e) => setConfirmPasscode(e.target.value)}
              placeholder="أعد كتابة كلمة السر الجديدة"
              className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173f7b]/25"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#173f7b] text-white text-xs font-semibold hover:bg-[#133364] cursor-pointer disabled:opacity-60"
            >
              {busy ? 'جاري الحفظ...' : 'حفظ كلمة السر الجديدة'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
