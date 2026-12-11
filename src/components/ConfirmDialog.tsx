import { AlertTriangle } from 'lucide-react';

export interface ConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
}

export function ConfirmDialog({
  state,
  busy,
  onConfirm,
  onCancel,
}: {
  state: ConfirmState | null;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!state) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-lg">
        <div className="flex items-start gap-3 mb-4">
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
              state.danger ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">{state.title}</h3>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">{state.description}</p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap ${
              state.danger ? 'bg-red-600 hover:bg-red-700' : 'bg-[#173f7b] hover:bg-[#133364]'
            } disabled:opacity-60`}
          >
            {busy ? 'جاري التنفيذ...' : state.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
