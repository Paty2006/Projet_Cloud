/**
 * app.ts - Lazily initialized Firebase app, Auth and Firestore instances.
 *
 * Lazy on purpose: nothing here runs at import time, so modules that import this file (state.ts,
 * the data layer) stay importable from the Node test suite, where Firebase is never initialized
 * and the app keeps using IndexedDB.
 */
import { initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore } from "firebase/firestore";
import { firebaseConfig } from "./config.ts";

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

function getFirebaseApp(): FirebaseApp {
  if (!app) app = initializeApp(firebaseConfig);
  return app;
}

export function getFirebaseAuth(): Auth {
  if (!auth) auth = getAuth(getFirebaseApp());
  return auth;
}

export function getFirestoreDb(): Firestore {
  if (!db) {
    db = initializeFirestore(getFirebaseApp(), {
      // Offline cache shared between tabs: the app opens instantly from the local copy, keeps
      // working through a short network drop, and Firestore syncs the queued writes afterwards.
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      // Activities carry plenty of optional fields left `undefined`; Firestore rejects those by
      // default instead of simply omitting them.
      ignoreUndefinedProperties: true
    });
  }
  return db;
}
