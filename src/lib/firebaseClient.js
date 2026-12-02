'use client';

import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

export const FIREBASE_WEB_CONFIG = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyAfn54AzRGeCRV4h-7UGUnDPHNE-AfsPV4',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'billing-software-c543c.firebaseapp.com',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'billing-software-c543c',
  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'billing-software-c543c.firebasestorage.app',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '477009834774',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '1:477009834774:web:393d0a1f53d845c3aad637',
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || 'G-B7MD7MMDKF',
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
