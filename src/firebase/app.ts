/**
 * app.ts - Lazily initialized Firebase app, Auth and Firestore instances.
 *
 * Lazy on purpose: nothing here runs at import time, so modules that import this file (state.ts,
 * the data layer) stay importable from the Node test suite, where Firebase is never initialized
 * and the app keeps using IndexedDB.
 */
import { initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, connectAuthEmulator, type Auth } from "firebase/auth";
import { initializeFirestore, connectFirestoreEmulator, memoryLocalCache, type Firestore } from "firebase/firestore";
import { firebaseConfig, firebaseEmulatorsEnabled } from "./config.ts";

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

function getFirebaseApp(): FirebaseApp {
  if (!app) app = initializeApp(firebaseConfig);
  return app;
}

export function getFirebaseAuth(): Auth {
  if (!auth) {
    auth = getAuth(getFirebaseApp());
    if (firebaseEmulatorsEnabled) connectAuthEmulator(auth, "http://127.0.0.1:9098", { disableWarnings: true });
  }
  return auth;
}

export function getFirestoreDb(): Firestore {
  if (!db) {
    db = initializeFirestore(getFirebaseApp(), {
      // Shared-device privacy: cached team data is discarded on page/session reload.
      // Shared writes require server confirmation and reject conflicts/offline saves.
      localCache: memoryLocalCache(),
      // Activities carry plenty of optional fields left `undefined`; Firestore rejects those by
      // default instead of simply omitting them.
      ignoreUndefinedProperties: true
    });
    if (firebaseEmulatorsEnabled) connectFirestoreEmulator(db, "127.0.0.1", 8088);
  }
  return db;
}
