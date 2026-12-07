/**
 * scripts/seed-demo-data.ts - Adds the fictional demo data (activities marked "[Fictif]", rooms,
 * staff, accounts...) to the SHARED Firestore database, through the app's own save code, so the
 * online version has something to show in demos. Existing records are kept (merge, not replace).
 *
 * Usage (full_access account required):
 *   SEED_EMAIL=... SEED_PASSWORD=... npx tsx scripts/seed-demo-data.ts
 */
import "../test/indexeddb-mock.ts";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { getFirebaseAuth } from "../src/firebase/app.ts";
import { enableCloudMode, loadCloudState, saveCloudState } from "../src/state/cloud-store.ts";
import { mergeSampleData } from "../src/dev/sample-data.ts";
import { createDemoState } from "../demo/fixtures.ts";

const email = process.env.SEED_EMAIL || "";
const password = process.env.SEED_PASSWORD || "";
if (!email || !password) {
  console.error("Définir SEED_EMAIL et SEED_PASSWORD (compte full_access).");
  process.exit(1);
}

const auth = getFirebaseAuth();
const { user } = await signInWithEmailAndPassword(auth, email, password);
enableCloudMode({ uid: user.uid, email: user.email || email, role: "full_access" });

const current = (await loadCloudState()) || { ...createDemoState("empty"), activities: [] };
const before = current.activities.length;
const merged = mergeSampleData(current as any);
const result = await saveCloudState(merged as any);
console.log(`Activités : ${before} -> ${merged.activities.length}`, result);

await signOut(auth);
process.exit(0);
