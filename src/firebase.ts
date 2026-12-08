import { initializeApp } from 'firebase/app';
import {
  getAuth, initializeAuth, GoogleAuthProvider, connectAuthEmulator,
  indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence, type Auth,
} from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, getFirestore, connectFirestoreEmulator, memoryLocalCache, type Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyAEKcmkaxsxXn7TjY4vzGmRo3da7UORj7o",
  authDomain: "yemekgym-48c92.firebaseapp.com",
  projectId: "yemekgym-48c92",
  storageBucket: "yemekgym-48c92.firebasestorage.app",
  messagingSenderId: "548968871003",
  appId: "1:548968871003:web:9f7433d3e8c6a7f10c3b7e",
  measurementId: "G-7Q58CC5RM3"
};

// Yerel test: yalnızca geliştirme sunucusunda (npm run dev) VITE_USE_EMULATORS=1 ise Firebase'in
// bilgisayarda çalışan kopyasına bağlanır (giriş 9099, veritabanı 8085). Yayın derlemesinde
// import.meta.env.DEV false olduğundan bu kod hiç çalışmaz; canlı veriye dokunulmaz.
const USE_EMULATORS = import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === '1';

// Initialize firebase services
const app = initializeApp(firebaseConfig);
// Çevrimdışı önbellek: internet yokken okunan veriler cihazdan gelir, yazmalar sıraya alınır.
let firestore: Firestore;
try {
  firestore = initializeFirestore(app, { localCache: USE_EMULATORS ? memoryLocalCache() : persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
} catch {
  firestore = getFirestore(app);
}
if (USE_EMULATORS) connectFirestoreEmulator(firestore, 'localhost', 8085);
export const db = firestore;
// Telefonda Google girişi yerel yöntemle yapılır (nativeGoogleSignIn); açılır pencere çözümleyicisi gereksiz.
// getAuth() onu yükler ve açılışta internetten Google iframe'i (api.js) çeker; initializeAuth bunu atlar.
// Kalıcılık sırası getAuth'un varsayılanıyla aynı: mevcut oturumlar korunur.
let authInstance: Auth;
try {
  authInstance = Capacitor.isNativePlatform()
    ? initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] })
    : getAuth(app);
} catch {
  authInstance = getAuth(app);
}
if (USE_EMULATORS) connectAuthEmulator(authInstance, 'http://localhost:9099', { disableWarnings: true });
export const auth = authInstance;
export const googleProvider = new GoogleAuthProvider();

// Error logger structure mandated by task lifecycle guidelines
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

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
