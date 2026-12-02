import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createSeedState } from './seedDefaults.js';

function getFirebaseCredentials() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    const parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    return {
      projectId: parsed.project_id,
      clientEmail: parsed.client_email,
      privateKey: String(parsed.private_key || '').replace(/\\n/g, '\n'),
    };
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY
    ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
    : '';

  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey };
  }
  return null;
}

export function isFirebaseConfigured() {
  return Boolean(getFirebaseCredentials());
}

function getFirestoreDb() {
  const creds = getFirebaseCredentials();
  if (!creds) {
    const err = new Error('Firebase credentials are not configured.');
    err.code = 'DB_NOT_CONFIGURED';
    throw err;
  }

  const app =
    getApps().length > 0
      ? getApps()[0]
      : initializeApp({
          credential: cert({
            projectId: creds.projectId,
            clientEmail: creds.clientEmail,
            privateKey: creds.privateKey,
          }),
        });

  return getFirestore(app);
}

const COLLECTIONS = [
  'admin_users',
  'customers',
  'vehicles',
  'service_categories',
  'services',
  'invoices',
  'invoice_items',
  'audit_logs',
  'backup_logs',
];

export class FirestoreStore {
  constructor() {
    this.seeded = false;
  }

  async _ensureSeeded(db) {
    if (this.seeded) return;
    const settingsRef = db.collection('workshop_settings').doc('1');
    const settingsSnap = await settingsRef.get();
    if (!settingsSnap.exists) {
      const seed = createSeedState();
      const batch = db.batch();
      batch.set(settingsRef, seed.workshop_settings);
      batch.set(db.collection('_meta').doc('counters'), seed.counters);
      for (const cat of seed.service_categories) {
        batch.set(db.collection('service_categories').doc(String(cat.id)), cat);
      }
      for (const svc of seed.services) {
        batch.set(db.collection('services').doc(String(svc.id)), svc);
      }
      await batch.commit();
    }
    this.seeded = true;
  }

  async readState() {
    const db = getFirestoreDb();
    await this._ensureSeeded(db);

    const [settingsSnap, countersSnap, ...colSnaps] = await Promise.all([
      db.collection('workshop_settings').doc('1').get(),
      db.collection('_meta').doc('counters').get(),
      ...COLLECTIONS.map((col) => db.collection(col).get()),
    ]);

    const state = createSeedState();
    if (settingsSnap.exists) {
      state.workshop_settings = settingsSnap.data();
    }
    if (countersSnap.exists) {
      state.counters = { ...state.counters, ...countersSnap.data() };
    }

    COLLECTIONS.forEach((col, idx) => {
      state[col] = colSnaps[idx].docs.map((doc) => doc.data());
    });

    return state;
  }

  async mutate(fn) {
    const db = getFirestoreDb();
    await this._ensureSeeded(db);

    return db.runTransaction(async (tx) => {
      const [settingsSnap, countersSnap, ...colSnaps] = await Promise.all([
        tx.get(db.collection('workshop_settings').doc('1')),
        tx.get(db.collection('_meta').doc('counters')),
        ...COLLECTIONS.map((col) => tx.get(db.collection(col))),
      ]);

      const state = createSeedState();
      if (settingsSnap.exists) state.workshop_settings = settingsSnap.data();
      if (countersSnap.exists) state.counters = { ...state.counters, ...countersSnap.data() };

      const existingIds = {};
      COLLECTIONS.forEach((col, idx) => {
        const docs = colSnaps[idx].docs.map((d) => d.data());
        state[col] = docs;
        existingIds[col] = new Set(docs.map((d) => String(d.id)));
      });

      const beforeSerialized = {};
      COLLECTIONS.forEach((col) => {
        const map = new Map();
        for (const doc of state[col]) {
          map.set(String(doc.id), JSON.stringify(doc));
        }
        beforeSerialized[col] = map;
      });
      const beforeSettings = JSON.stringify(state.workshop_settings);
      const beforeCounters = JSON.stringify(state.counters);

      const result = await fn(state);

      if (JSON.stringify(state.workshop_settings) !== beforeSettings) {
        tx.set(db.collection('workshop_settings').doc('1'), state.workshop_settings);
      }
      if (JSON.stringify(state.counters) !== beforeCounters) {
        tx.set(db.collection('_meta').doc('counters'), state.counters);
      }

      for (const col of COLLECTIONS) {
        const newIds = new Set();
        for (const item of state[col]) {
          const docId = String(item.id);
          newIds.add(docId);
          const prevStr = beforeSerialized[col].get(docId);
          if (prevStr !== JSON.stringify(item)) {
            tx.set(db.collection(col).doc(docId), item);
          }
        }
        for (const oldId of existingIds[col]) {
          if (!newIds.has(oldId)) {
            tx.delete(db.collection(col).doc(oldId));
          }
        }
      }

      return result;
    });
  }

  nextId(state, collection) {
    state.counters = state.counters || {};
    const current = Number(state.counters[collection] || 0);
    const maxExisting = (state[collection] || []).reduce(
      (max, item) => Math.max(max, Number(item.id) || 0),
      0
    );
    const next = Math.max(current, maxExisting) + 1;
    state.counters[collection] = next;
    return next;
  }

  async saveBackupChunks(backupId, snapshotJson) {
    const db = getFirestoreDb();
    const CHUNK_SIZE = 650_000;
    const totalChunks = Math.ceil(snapshotJson.length / CHUNK_SIZE);
    const batch = db.batch();
    for (let i = 0; i < totalChunks; i += 1) {
      const chunk = snapshotJson.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      const ref = db
        .collection('backup_logs')
        .doc(String(backupId))
        .collection('chunks')
        .doc(String(i));
      batch.set(ref, { index: i, data: chunk });
    }
    await batch.commit();
  }

  async loadBackupChunks(backupId) {
    const db = getFirestoreDb();
    const snap = await db
      .collection('backup_logs')
      .doc(String(backupId))
      .collection('chunks')
      .orderBy('index', 'asc')
      .get();
    if (snap.empty) return null;
    return snap.docs.map((d) => d.data().data).join('');
  }
}
