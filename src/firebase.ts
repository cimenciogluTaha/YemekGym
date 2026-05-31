import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyBMp4ev2aHt_0yAob6G7B8EGhZneCwb_fE",
  authDomain: "exalted-guild-tmvz5.firebaseapp.com",
  projectId: "exalted-guild-tmvz5",
  storageBucket: "exalted-guild-tmvz5.firebasestorage.app",
  messagingSenderId: "1066712982361",
  appId: "1:1066712982361:web:d8b78e2482940b29bce248"
};

// Initialize firebase services
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, "ai-studio-ed8b0c48-843a-4bd1-9912-4473591ab42d");
export const auth = getAuth(app);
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
