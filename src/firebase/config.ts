/**
 * config.ts - Firebase web configuration for the shared (multi-user) version of the app.
 *
 * These values are NOT secrets: Firebase web config is meant to ship in the client bundle.
 * What actually protects the data is Firebase Authentication + the Firestore security rules
 * (firestore.rules at the repository root), which only let signed-in, allow-listed team members
 * read or write anything.
 *
 * Get them from the Firebase console: Project settings > General > Your apps > Web app >
 * "SDK setup and configuration" > Config.
 *
 * While apiKey is left empty the app falls back to its original local-only mode (IndexedDB on
 * this computer, no login), so the project still runs before Firebase is wired up.
 */
export const firebaseEmulatorsEnabled = (import.meta as any).env?.DEV === true && (import.meta as any).env?.VITE_FIREBASE_EMULATORS === "1";

export const firebaseConfig = {
  apiKey: "AIzaSyDdqwxnMvc1J-18LGX-QJZeZKE81USKMgs",
  authDomain: "outil-marie-examen.firebaseapp.com",
  projectId: firebaseEmulatorsEnabled ? "demo-outil-marie" : "outil-marie-examen",
  storageBucket: "outil-marie-examen.firebasestorage.app",
  messagingSenderId: "598644670237",
  appId: "1:598644670237:web:daf98a7e4cc75f72cf6bf4"
};

export function isFirebaseConfigured(): boolean {
  // Development escape hatch: `VITE_LOCAL_ONLY=1 npm run dev` runs the app in local-only mode
  // (IndexedDB, no login), to try changes without touching the team's shared data.
  if ((import.meta as any).env?.DEV && !firebaseEmulatorsEnabled && (import.meta as any).env?.VITE_LOCAL_ONLY === "1") return false;
  return firebaseConfig.apiKey.trim() !== "" && firebaseConfig.projectId.trim() !== "";
}
