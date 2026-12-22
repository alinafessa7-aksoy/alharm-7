import { CheckCircle2, CloudUpload, RefreshCw } from 'lucide-react';
import { flushPendingWritesToServer } from '../lib/firebase';
import { useOfflineSyncStatus } from '../lib/offlineSyncState';

export function OfflineIndicator() {
  const { isOnline, pendingCount, hasServerPendingWrites, status } = useOfflineSyncStatus();
  const hasPending = pendingCount > 0 || hasServerPendingWrites;

  if (!isOnline || status === 'offline') {
    return null;
  }

  if (status === 'syncing') {
    return (
      <div className="no-print fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#173f7b] px-3.5 py-2.5 text-xs font-semibold text-white shadow-lg">
        <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
        <span>جاري المزامنة التلقائية مع السحابة...</span>
      </div>
    );
  }

  if (status === 'synced') {
    return (
      <div className="no-print fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-lg">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>تمت المزامنة التلقائية بنجاح</span>
      </div>
    );
  }

  if (hasPending) {
    return (
      <button
        type="button"
        onClick={() => void flushPendingWritesToServer()}
        className="no-print fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#173f7b] hover:bg-[#133364] px-3.5 py-2.5 text-xs font-semibold text-white shadow-lg cursor-pointer transition-colors"
      >
        <CloudUpload className="w-4 h-4 shrink-0" />
        <span>
          {pendingCount > 0
            ? `تعديلات بانتظار المزامنة (${pendingCount}) — مزامنة الآن`
            : 'تعديلات بانتظار المزامنة — مزامنة الآن'}
        </span>
      </button>
    );
  }

  return null;
}
