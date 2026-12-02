import { FirestoreStore, isFirebaseConfigured } from './firestoreStore.js';
import { LocalFileStore } from './localStore.js';

const globalForStore = globalThis;

export function setTestStore(storeInstance) {
  globalForStore.__htTestStore = storeInstance;
}

export function getStorageMode() {
  if (globalForStore.__htTestStore) return 'test';
  if (isFirebaseConfigured()) return 'firebase';
  if (process.env.VERCEL === '1') return 'unconfigured';
  return 'local';
}

export function isDatabaseConfigured() {
  return getStorageMode() !== 'unconfigured';
}

export function getStore() {
  if (globalForStore.__htTestStore) {
    return globalForStore.__htTestStore;
  }

  if (isFirebaseConfigured()) {
    if (!globalForStore.__htFirestoreStore) {
      globalForStore.__htFirestoreStore = new FirestoreStore();
    }
    return globalForStore.__htFirestoreStore;
  }

  if (process.env.VERCEL === '1') {
    const err = new Error(
      'Firebase Firestore credentials are not configured in Vercel Environment Variables.'
    );
    err.code = 'DB_NOT_CONFIGURED';
    throw err;
  }

  if (!globalForStore.__htLocalStore) {
    globalForStore.__htLocalStore = new LocalFileStore();
  }
  return globalForStore.__htLocalStore;
}
