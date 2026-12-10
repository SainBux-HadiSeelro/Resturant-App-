"use client";
import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  getFirestore,
  connectFirestoreEmulator,
  type Firestore,
} from "firebase/firestore";

export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Local testing: NEXT_PUBLIC_USE_EMULATOR=1 ho to Firebase emulators se judta hai
const useEmulator = process.env.NEXT_PUBLIC_USE_EMULATOR === "1";

export const firebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

let _app: FirebaseApp | null = null;
let _db: Firestore | null = null;
let _auth: Auth | null = null;

export function app(): FirebaseApp {
  if (!_app) _app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  return _app;
}

/** Firestore with persistent IndexedDB cache: offline writes laptop par save, internet aate hi sync. */
export function db(): Firestore {
  if (!_db) {
    try {
      _db = initializeFirestore(app(), {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      });
    } catch {
      _db = getFirestore(app());
    }
    if (useEmulator) connectFirestoreEmulator(_db, "127.0.0.1", 8080);
  }
  return _db;
}

/** Firebase Auth: login session khud IndexedDB me rehta hai, is liye ek dafa login ke baad offline bhi khulta hai. */
export function auth(): Auth {
  if (!_auth) {
    _auth = getAuth(app());
    if (useEmulator) connectAuthEmulator(_auth, "http://127.0.0.1:9099", { disableWarnings: true });
  }
  return _auth;
}
