'use client';

import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

export const FIREBASE_WEB_CONFIG = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyCtH255O96-7wmrjYfnqnJOlVa27DTfzMU',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'hondatech-billing-4613.firebaseapp.com',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'hondatech-billing-4613',
  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'hondatech-billing-4613.firebasestorage.app',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '665226207045',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '1:665226207045:web:e8b63204ab399b4785682c',
};

export function isFirebaseClientConfigured() {
  return Boolean(FIREBASE_WEB_CONFIG.apiKey && FIREBASE_WEB_CONFIG.projectId);
}

let cached = null;

export function getFirebaseClients() {
  if (typeof window === 'undefined' || !isFirebaseClientConfigured()) {
    return null;
  }
  if (!cached) {
    const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_WEB_CONFIG);
    const auth = getAuth(app);
    const db = getFirestore(app);
    cached = { app, auth, db };
  }
  return cached;
}
