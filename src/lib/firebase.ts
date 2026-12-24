import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  disableNetwork,
  doc,
  enableNetwork,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  persistentSingleTabManager,
  setLogLevel,
  waitForPendingWrites,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  hasPendingOfflineWrites,
  markAllSynced,
  markPendingWrite,
  setOnlineStatus,
  setSyncStatus,
} from './offlineSyncState';

const app = initializeApp(firebaseConfig);

if (typeof window !== 'undefined') {
  setLogLevel('silent');
}

function createFirestoreClient(): Firestore {
  if (typeof window !== 'undefined') {
    try {
      return initializeFirestore(
        app,
        {
          experimentalAutoDetectLongPolling: true,
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        },
        firebaseConfig.firestoreDatabaseId,
      );
    } catch {
      try {
        return initializeFirestore(
          app,
          {
            experimentalAutoDetectLongPolling: true,
            localCache: persistentLocalCache({
              tabManager: persistentSingleTabManager({ forceOwnership: true }),
            }),
          },
          firebaseConfig.firestoreDatabaseId,
        );
      } catch {
        try {
          return initializeFirestore(
            app,
            { experimentalAutoDetectLongPolling: true },
            firebaseConfig.firestoreDatabaseId,
          );
        } catch {
          return getFirestore(app, firebaseConfig.firestoreDatabaseId);
        }
      }
    }
  }
  return getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = createFirestoreClient();

let networkDisabledByOfflineEvent = false;
let syncInFlight: Promise<boolean> | null = null;
let retryTimerId: number | null = null;
let retryAttempt = 0;

export function cancelPendingSyncRetry(): void {
  if (retryTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(retryTimerId);
    retryTimerId = null;
  }
  retryAttempt = 0;
}

export function schedulePendingSyncRetry(): void {
  if (typeof window === 'undefined') return;
  if (isDeviceOffline() || !hasPendingOfflineWrites()) return;
  if (retryTimerId !== null || syncInFlight) return;

  const delayMs = Math.min(30_000, 3_000 * Math.pow(2, retryAttempt));
  retryAttempt = Math.min(retryAttempt + 1, 4);
  retryTimerId = window.setTimeout(() => {
    retryTimerId = null;
    if (!isDeviceOffline() && hasPendingOfflineWrites()) {
      void flushPendingWritesToServer();
    }
  }, delayMs);
}

export function isDeviceOffline(): boolean {
  return (
    networkDisabledByOfflineEvent ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  );
}

export async function syncFirestoreNetworkState(online: boolean): Promise<void> {
  setOnlineStatus(online);
  try {
    if (!online) {
      cancelPendingSyncRetry();
      networkDisabledByOfflineEvent = true;
      await disableNetwork(db);
    } else {
      const wasDisabled = networkDisabledByOfflineEvent;
      networkDisabledByOfflineEvent = false;
      if (wasDisabled) {
        await enableNetwork(db);
      }
    }
  } catch {
    // Ignore transient network state toggle errors
  }
}

/**
 * Waits for all queued offline Firestore mutations to finish uploading to the server.
 * Safe to invoke repeatedly; deduplicates concurrent sync calls.
 */
export async function flushPendingWritesToServer(timeoutMs = 20_000): Promise<boolean> {
  if (isDeviceOffline()) {
    cancelPendingSyncRetry();
    setOnlineStatus(false);
    return false;
  }
  if (syncInFlight) return syncInFlight;

  if (retryTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(retryTimerId);
    retryTimerId = null;
  }

  syncInFlight = (async () => {
    const hadPending = hasPendingOfflineWrites();
    if (hadPending) {
      setSyncStatus('syncing');
    }
    try {
      await syncFirestoreNetworkState(true);
      await Promise.race([
        waitForPendingWrites(db),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('sync-timeout')), timeoutMs),
        ),
      ]);
      cancelPendingSyncRetry();
      markAllSynced();
      return true;
    } catch {
      if (isDeviceOffline()) {
        cancelPendingSyncRetry();
        setOnlineStatus(false);
      } else if (hadPending || hasPendingOfflineWrites()) {
        setSyncStatus('idle');
        schedulePendingSyncRetry();
      }
      return false;
    } finally {
      syncInFlight = null;
      if (!isDeviceOffline() && hasPendingOfflineWrites() && retryTimerId === null) {
        schedulePendingSyncRetry();
      }
    }
  })();

  return syncInFlight;
}

/**
 * Executes a Firestore write mutation so the UI never hangs when offline or on a dead link.
 * Firestore persists the mutation in IndexedDB immediately and auto-syncs once back online.
 */
export async function runFirestoreWrite(
  writePromise: Promise<void>,
  fallbackTimeoutMs = 4500,
): Promise<{ queuedOffline: boolean }> {
  if (isDeviceOffline()) {
    markPendingWrite(1);
    writePromise
      .then(() => {
        void flushPendingWritesToServer();
      })
      .catch(() => {
        // Error will be surfaced on next online sync if rejected by rules
      });
    // Allow IndexedDB queuing and local snapshot updates to flush cleanly
    await new Promise((resolve) => setTimeout(resolve, 60));
    return { queuedOffline: true };
  }

  let settled = false;
  let timerId: number | null = null;

  try {
    const outcome = await Promise.race<'done' | 'timeout'>([
      writePromise.then(() => {
        settled = true;
        return 'done';
      }),
      new Promise<'timeout'>((resolve) => {
        timerId = window.setTimeout(() => resolve('timeout'), fallbackTimeoutMs);
      }),
    ]);

    if (outcome === 'timeout' && !settled) {
      markPendingWrite(1);
      schedulePendingSyncRetry();
      writePromise
        .then(() => {
          void flushPendingWritesToServer();
        })
        .catch(() => {
          // Handled later during reconnect
        });
      return { queuedOffline: true };
    }

    return { queuedOffline: false };
  } finally {
    if (timerId !== null) {
      window.clearTimeout(timerId);
    }
  }
}

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getReadableFirestoreMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  let inner = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed && typeof parsed.error === 'string') {
      inner = parsed.error;
    }
  } catch {
    // plain error message
  }

  if (
    inner.includes('admin-restricted-operation') ||
    inner.includes('ADMIN_ONLY_OPERATION') ||
    inner.includes('operation-not-allowed')
  ) {
    return 'يجب تفعيل خيار الدخول المجهول (Anonymous) في لوحة تحكم Firebase (Authentication -> Sign-in method) ليتمكن الوكلاء والمرشدون من الدخول بالاسم وكلمة السر.';
  }
  if (
    inner.includes('the client is offline') ||
    inner.includes('unavailable') ||
    inner.includes('Could not reach Cloud Firestore')
  ) {
    return 'تعذر الاتصال بخادم قاعدة البيانات السحابية. تأكد من اتصال الإنترنت ثم أعد المحاولة.';
  }
  if (inner.includes('Missing or insufficient permissions')) {
    return 'ليست لديك صلاحية لتنفيذ هذه العملية. يرجى التحقق من تفعيل حسابك لدى الإدارة.';
  }
  if (inner.includes('Quota exceeded')) {
    return 'تم تجاوز الحد اليومي المسموح به للعمليات على قاعدة البيانات.';
  }
  return inner || fallback;
}

let connectionTested = false;

export async function testConnection(force = false): Promise<boolean> {
  if (connectionTested && !force) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  connectionTested = true;

  await syncFirestoreNetworkState(true);

  const probe = async () => {
    await getDocFromServer(doc(db, 'test', 'connection'));
  };

  try {
    await probe();
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline') || msg.includes('unavailable')) {
      // Retry once after short delay in case of transient startup handshake
      await new Promise((resolve) => setTimeout(resolve, 1200));
      try {
        await probe();
        return true;
      } catch (retryError) {
        const retryMsg = retryError instanceof Error ? retryError.message : String(retryError);
        if (retryMsg.includes('the client is offline')) {
          console.error('Please check your Firebase configuration (client is offline).');
        }
        return false;
      }
    }
    // permission-denied or not-found means backend responded cleanly
    return true;
  }
}
