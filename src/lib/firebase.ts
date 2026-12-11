import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  disableNetwork,
  doc,
  enableNetwork,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  setLogLevel,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

if (typeof window !== 'undefined') {
  setLogLevel('silent');
}

function createFirestoreClient(): Firestore {
  if (typeof window !== 'undefined') {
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
  return getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = createFirestoreClient();

let networkDisabledByOfflineEvent = false;

export async function syncFirestoreNetworkState(online: boolean): Promise<void> {
  try {
    if (!online) {
      networkDisabledByOfflineEvent = true;
      await disableNetwork(db);
    } else if (networkDisabledByOfflineEvent) {
      networkDisabledByOfflineEvent = false;
      await enableNetwork(db);
    }
  } catch {
    // Ignore transient network state toggle errors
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
