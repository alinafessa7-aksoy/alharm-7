import { useEffect, useState } from 'react';

export type AutoSyncStatus = 'idle' | 'offline' | 'syncing' | 'synced' | 'error';

export interface OfflineSyncSnapshot {
  isOnline: boolean;
  pendingCount: number;
  hasServerPendingWrites: boolean;
  status: AutoSyncStatus;
  lastSyncedAt: number | null;
}

const STORAGE_PENDING_KEY = 'alharam_offline_pending_count_v1';
const STORAGE_LAST_SYNC_KEY = 'alharam_last_auto_sync_v1';

function readStoredNumber(key: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(key);
    const num = raw ? Number(raw) : 0;
    return Number.isFinite(num) && num >= 0 ? num : 0;
  } catch {
    return 0;
  }
}

function writeStoredNumber(key: string, value: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, String(Math.max(0, Math.floor(value))));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

const listeners = new Set<(snap: OfflineSyncSnapshot) => void>();
let syncedResetTimer: number | null = null;

const initialOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
const initialPending = readStoredNumber(STORAGE_PENDING_KEY);
const initialLastSync = readStoredNumber(STORAGE_LAST_SYNC_KEY) || null;

let state: OfflineSyncSnapshot = {
  isOnline: initialOnline,
  pendingCount: initialPending,
  hasServerPendingWrites: initialPending > 0,
  status: initialOnline ? 'idle' : 'offline',
  lastSyncedAt: initialLastSync,
};

function emit() {
  const snapshot = { ...state };
  listeners.forEach((fn) => fn(snapshot));
}

function clearSyncedTimer() {
  if (syncedResetTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(syncedResetTimer);
    syncedResetTimer = null;
  }
}

export function getOfflineSyncSnapshot(): OfflineSyncSnapshot {
  return { ...state };
}

export function subscribeOfflineSync(listener: (snap: OfflineSyncSnapshot) => void): () => void {
  listeners.add(listener);
  listener({ ...state });
  return () => {
    listeners.delete(listener);
  };
}

export function useOfflineSyncStatus(): OfflineSyncSnapshot {
  const [snap, setSnap] = useState<OfflineSyncSnapshot>(() => getOfflineSyncSnapshot());
  useEffect(() => {
    const unsub = subscribeOfflineSync(setSnap);
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_PENDING_KEY || e.key === STORAGE_LAST_SYNC_KEY) {
        const nextPending = readStoredNumber(STORAGE_PENDING_KEY);
        const nextLastSync = readStoredNumber(STORAGE_LAST_SYNC_KEY) || null;
        if (nextPending !== state.pendingCount || nextLastSync !== state.lastSyncedAt) {
          state.pendingCount = nextPending;
          state.hasServerPendingWrites = nextPending > 0 || state.hasServerPendingWrites;
          state.lastSyncedAt = nextLastSync;
          if (nextPending === 0 && state.status === 'syncing') {
            state.status = state.isOnline ? 'synced' : 'offline';
          }
          emit();
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      unsub();
      window.removeEventListener('storage', handleStorage);
    };
  }, []);
  return snap;
}

export function setOnlineStatus(online: boolean): void {
  clearSyncedTimer();
  state.isOnline = online;
  if (!online) {
    state.status = 'offline';
  } else if (state.status === 'offline') {
    state.status = state.pendingCount > 0 || state.hasServerPendingWrites ? 'syncing' : 'idle';
  }
  emit();
}

export function setSyncStatus(status: AutoSyncStatus): void {
  clearSyncedTimer();
  state.status = status;
  if (status === 'synced' && typeof window !== 'undefined') {
    syncedResetTimer = window.setTimeout(() => {
      if (state.status === 'synced') {
        state.status = state.isOnline ? 'idle' : 'offline';
        emit();
      }
    }, 4500);
  }
  emit();
}

export function markPendingWrite(delta = 1): void {
  state.pendingCount = Math.max(0, state.pendingCount + delta);
  state.hasServerPendingWrites = state.pendingCount > 0 || state.hasServerPendingWrites;
  writeStoredNumber(STORAGE_PENDING_KEY, state.pendingCount);
  if (!state.isOnline) {
    state.status = 'offline';
  }
  emit();
}

export function setServerPendingWrites(hasPending: boolean): void {
  if (state.hasServerPendingWrites === hasPending) return;
  state.hasServerPendingWrites = hasPending;
  if (!hasPending && state.pendingCount > 0 && state.isOnline) {
    // Firestore confirmed all queued writes are now in sync with the server
    markAllSynced();
    return;
  }
  emit();
}

export function markAllSynced(): void {
  const hadPending = state.pendingCount > 0 || state.hasServerPendingWrites || state.status === 'syncing';
  state.pendingCount = 0;
  state.hasServerPendingWrites = false;
  writeStoredNumber(STORAGE_PENDING_KEY, 0);
  if (hadPending) {
    const now = Date.now();
    state.lastSyncedAt = now;
    writeStoredNumber(STORAGE_LAST_SYNC_KEY, now);
    setSyncStatus('synced');
  } else {
    state.status = state.isOnline ? 'idle' : 'offline';
    emit();
  }
}

export function hasPendingOfflineWrites(): boolean {
  return state.pendingCount > 0 || state.hasServerPendingWrites;
}
