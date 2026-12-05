/**
 * cloud-store.ts - Firestore persistence for the shared (multi-user) version of the app.
 *
 * Replaces the "serialize the whole appState into one IndexedDB key" model with one Firestore
 * document per record, so two people editing two different activities at the same time never
 * overwrite each other:
 *
 *   activities/{activityId}   one document per activity
 *   config/settings           one field per settings collection (rooms, salaries, services...)
 *   user_prefs/{uid}          per-person UI preferences (favorites, selected fiscal period)
 *   allowed_users/{email}     team allow-list + role, managed from the Firebase console only
 *
 * state.ts keeps calling saveDatabase() after every mutation exactly as before; saveCloudState()
 * then diffs appState against what was last synced and writes only the documents (or settings
 * fields) that actually changed. Remote changes made by colleagues arrive through onSnapshot
 * listeners and are handed back to state.ts, which applies them to appState and re-renders.
 *
 * Nothing here touches appState directly (state.ts owns that), and nothing initializes Firebase
 * at import time, so the Node test suite keeps importing state.ts with IndexedDB as before.
 */
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
  type WriteBatch
} from "firebase/firestore";
import { getFirestoreDb } from "../firebase/app.ts";

const ACTIVITIES_COLLECTION = "activities";
const CONFIG_COLLECTION = "config";
const SETTINGS_DOC_ID = "settings";
const USER_PREFS_COLLECTION = "user_prefs";
const RECON_DECISIONS_COLLECTION = "recon_decisions";
const ACTIVITY_VERSIONS_COLLECTION = "activity_versions";
// Bookkeeping fields written next to the data (who changed it, when). Stripped on read so they
// never leak into appState or into the change detection below.
const META_FIELD = "_meta";
const SCHEMA_VERSION_FIELD = "_schema_version";
// Firestore caps a batch at 500 operations; stay under it.
const MAX_BATCH_OPS = 450;
// How long saveCloudState() waits for the server to acknowledge a write before treating it as
// "queued offline". Firestore keeps the write in its local cache and sends it on reconnect, so
// waiting longer would only freeze the UI (callers await saveDatabase()) for no benefit.
const SERVER_ACK_TIMEOUT_MS = 8000;

export interface CloudUser {
  uid: string;
  email: string;
}

export interface CloudPrefs {
  favorites: string[];
  selected_year: string;
  selected_quarters: number[];
}

export interface CloudStateSnapshot {
  schema_version: number;
  settings: Record<string, any>;
  activities: any[];
  favorites: string[];
  selected_year: string;
  selected_quarters: number[];
}

export interface SaveResult {
  ok: boolean;
  // True when the write is safely in Firestore's local cache but the server hasn't confirmed it
  // yet (offline / slow network): it will sync by itself, nothing was lost.
  pending: boolean;
}

let cloudUser: CloudUser | null = null;

// What was last read from / written to Firestore, as stable JSON strings, so a save can tell
// which records changed and a snapshot can tell whether a remote document differs from what
// this browser already has (including echoes of its own writes).
const syncedActivities = new Map<string, string>();
const syncedSettings = new Map<string, string>();
let syncedPrefs = "";
let settingsDocExists = false;
let syncedSchemaVersion: number | null = null;

export function enableCloudMode(user: CloudUser): void {
  cloudUser = user;
}

export function isCloudMode(): boolean {
  return cloudUser !== null;
}

export function getCloudUser(): CloudUser | null {
  return cloudUser;
}

// ---------------------------------------------------------------------------------------------
// Encoding helpers
// ---------------------------------------------------------------------------------------------

/** JSON.stringify with object keys sorted, since Firestore doesn't preserve key order. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, v) => {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      return Object.keys(v)
        .sort()
        .reduce<Record<string, unknown>>((acc, k) => {
          acc[k] = v[k];
          return acc;
        }, {});
    }
    return v;
  });
}

function hasNestedArray(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(item => Array.isArray(item) || hasNestedArray(item));
  if (value && typeof value === "object") return Object.values(value).some(hasNestedArray);
  return false;
}

/**
 * Turns an in-memory value into something Firestore accepts: a JSON round-trip drops
 * `undefined`/functions and turns Dates into strings, like the IndexedDB/JSON backups always
 * did. Firestore also rejects arrays of arrays; none exist in today's data model, but rather
 * than let a future field make every save fail, such a value is stored as a JSON string.
 */
export function encodeForFirestore(value: unknown): unknown {
  if (value === undefined) return null;
  const plain = JSON.parse(JSON.stringify(value));
  if (hasNestedArray(plain)) return { _json: JSON.stringify(plain) };
  return plain;
}

export function decodeFromFirestore(value: any): any {
  if (value && typeof value === "object" && !Array.isArray(value) && typeof value._json === "string") {
    return JSON.parse(value._json);
  }
  return value;
}

function decodeActivityDoc(data: Record<string, any>): any {
  const { [META_FIELD]: _meta, ...rest } = data;
  return decodeFromFirestore(rest);
}

function decodeSettingsDoc(data: Record<string, any>): Record<string, any> {
  const settings: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    if (key === META_FIELD || key === SCHEMA_VERSION_FIELD) continue;
    settings[key] = decodeFromFirestore(value);
  }
  return settings;
}

function meta() {
  return { updated_at: serverTimestamp(), updated_by: cloudUser?.email || "" };
}

function prefsOf(state: { favorites?: string[]; selected_year?: string; selected_quarters?: number[] }): CloudPrefs {
  return {
    favorites: state.favorites || [],
    selected_year: state.selected_year || "",
    selected_quarters: state.selected_quarters || [1, 2, 3, 4]
  };
}

// ---------------------------------------------------------------------------------------------
// Load
// ---------------------------------------------------------------------------------------------

/**
 * Reads everything this user needs at startup. Returns null when the shared database is still
 * empty (first use), so state.ts can decide between migrating this browser's local data and
 * seeding defaults. Throws on network/permission errors: the caller must NOT treat a failed
 * read as "empty database", or it would push default data over the team's real data.
 */
export async function loadCloudState(): Promise<CloudStateSnapshot | null> {
  if (!cloudUser) throw new Error("loadCloudState() appelé hors du mode nuage");
  const db = getFirestoreDb();

  const [settingsSnap, activitiesSnap, prefsSnap] = await Promise.all([
    getDoc(doc(db, CONFIG_COLLECTION, SETTINGS_DOC_ID)),
    getDocs(collection(db, ACTIVITIES_COLLECTION)),
    getDoc(doc(db, USER_PREFS_COLLECTION, cloudUser.uid))
  ]);

  syncedActivities.clear();
  syncedSettings.clear();

  settingsDocExists = settingsSnap.exists();
  if (!settingsDocExists && activitiesSnap.empty) return null;

  const settingsData = settingsSnap.data() || {};
  const settings = decodeSettingsDoc(settingsData);
  for (const [key, value] of Object.entries(settings)) syncedSettings.set(key, stableStringify(value));
  syncedSchemaVersion = typeof settingsData[SCHEMA_VERSION_FIELD] === "number" ? settingsData[SCHEMA_VERSION_FIELD] : null;

  const activities = activitiesSnap.docs.map(d => {
    const act = decodeActivityDoc(d.data());
    syncedActivities.set(d.id, stableStringify(act));
    return act;
  });

  const prefs = prefsOf(prefsSnap.data() || {});
  syncedPrefs = prefsSnap.exists() ? stableStringify(prefs) : "";

  return {
    schema_version: syncedSchemaVersion || 1,
    settings,
    activities,
    favorites: prefs.favorites,
    selected_year: prefs.selected_year,
    selected_quarters: prefs.selected_quarters
  };
}

// ---------------------------------------------------------------------------------------------
// Save
// ---------------------------------------------------------------------------------------------

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | "timeout"> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve("timeout"), ms);
    promise.then(
      v => {
        clearTimeout(timer);
        resolve(v);
      },
      e => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

/**
 * Writes whatever changed in `state` since the last sync. Change tracking is updated
 * optimistically (before the server answers) so back-to-back saves don't resend the same
 * documents; if the server rejects the write, those entries are forgotten again so the next
 * save retries them.
 */
export async function saveCloudState(state: {
  schema_version?: number;
  settings: Record<string, any>;
  activities: any[];
  favorites?: string[];
  selected_year?: string;
  selected_quarters?: number[];
}): Promise<SaveResult> {
  if (!cloudUser) throw new Error("saveCloudState() appelé hors du mode nuage");
  const db = getFirestoreDb();

  const batches: WriteBatch[] = [writeBatch(db)];
  let opsInBatch = 0;
  const nextBatch = () => {
    if (opsInBatch >= MAX_BATCH_OPS) {
      batches.push(writeBatch(db));
      opsInBatch = 0;
    }
    opsInBatch++;
    return batches[batches.length - 1];
  };

  // Previous values of every tracking entry touched below, to undo them if the write fails.
  const undo: Array<() => void> = [];

  // Activities: upsert changed ones, delete the ones no longer in the list.
  const currentIds = new Set<string>();
  for (const act of state.activities) {
    if (!act?.id) continue;
    currentIds.add(act.id);
    const json = stableStringify(JSON.parse(JSON.stringify(act)));
    const previous = syncedActivities.get(act.id);
    if (previous === json) continue;
    nextBatch().set(doc(db, ACTIVITIES_COLLECTION, act.id), {
      ...(encodeForFirestore(act) as object),
      [META_FIELD]: meta()
    });
    syncedActivities.set(act.id, json);
    undo.push(() => (previous === undefined ? syncedActivities.delete(act.id) : syncedActivities.set(act.id, previous)));
  }
  for (const [id, previous] of [...syncedActivities.entries()]) {
    if (currentIds.has(id)) continue;
    nextBatch().delete(doc(db, ACTIVITIES_COLLECTION, id));
    syncedActivities.delete(id);
    undo.push(() => syncedActivities.set(id, previous));
  }

  // Settings: one field per top-level key, so a colleague editing the rooms while you edit the
  // services doesn't clobber either change.
  const settingsRef = doc(db, CONFIG_COLLECTION, SETTINGS_DOC_ID);
  const changedSettings: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(state.settings || {})) {
    const json = stableStringify(JSON.parse(JSON.stringify(value ?? null)));
    const previous = syncedSettings.get(key);
    if (previous === json) continue;
    changedSettings[key] = encodeForFirestore(value);
    syncedSettings.set(key, json);
    undo.push(() => (previous === undefined ? syncedSettings.delete(key) : syncedSettings.set(key, previous)));
  }
  const schemaVersion = state.schema_version ?? null;
  const schemaChanged = schemaVersion !== null && schemaVersion !== syncedSchemaVersion;
  let settingsWrite: Promise<void> | null = null;
  if (Object.keys(changedSettings).length > 0 || schemaChanged) {
    const payload: Record<string, unknown> = { ...changedSettings, [META_FIELD]: meta() };
    if (schemaVersion !== null) payload[SCHEMA_VERSION_FIELD] = schemaVersion;
    const previousSchema = syncedSchemaVersion;
    syncedSchemaVersion = schemaVersion;
    undo.push(() => (syncedSchemaVersion = previousSchema));
    if (settingsDocExists) {
      // updateDoc replaces each named field wholesale (unlike setDoc+merge, which would deep-merge
      // maps and silently keep entries the user just deleted).
      settingsWrite = updateDoc(settingsRef, payload);
    } else {
      settingsWrite = setDoc(settingsRef, payload);
      settingsDocExists = true;
      undo.push(() => (settingsDocExists = false));
    }
  }

  // Per-user preferences.
  const prefs = prefsOf(state);
  const prefsJson = stableStringify(prefs);
  let prefsWrite: Promise<void> | null = null;
  if (prefsJson !== syncedPrefs) {
    const previousPrefs = syncedPrefs;
    syncedPrefs = prefsJson;
    undo.push(() => (syncedPrefs = previousPrefs));
    prefsWrite = setDoc(doc(db, USER_PREFS_COLLECTION, cloudUser.uid), { ...prefs, [META_FIELD]: meta() });
  }

  const writes: Promise<void>[] = [];
  if (opsInBatch > 0) writes.push(...batches.map(b => b.commit()));
  if (settingsWrite) writes.push(settingsWrite);
  if (prefsWrite) writes.push(prefsWrite);
  if (writes.length === 0) return { ok: true, pending: false };

  try {
    const result = await withTimeout(Promise.all(writes), SERVER_ACK_TIMEOUT_MS);
    return { ok: true, pending: result === "timeout" };
  } catch (e) {
    undo.reverse().forEach(fn => fn());
    throw e;
  }
}

// ---------------------------------------------------------------------------------------------
// Real-time listeners
// ---------------------------------------------------------------------------------------------

export interface RemoteChangeHandlers {
  /** An activity was created/changed (data) or deleted (null) by someone else. */
  onActivity: (id: string, data: any | null) => void;
  /** Some settings keys were changed by someone else. */
  onSettings: (changed: Record<string, any>) => void;
  /** Called once after each snapshot that applied at least one remote change. */
  onBatchApplied: (changedActivityIds: string[]) => void;
  onError: (error: unknown) => void;
}

/**
 * Subscribes to the shared collections. Local writes echo back through these listeners too;
 * they're filtered out by comparing against the sync tracking (and hasPendingWrites), so only
 * changes made by someone else reach the handlers.
 */
export function startCloudListeners(handlers: RemoteChangeHandlers): Unsubscribe {
  const db = getFirestoreDb();

  const stopActivities = onSnapshot(
    collection(db, ACTIVITIES_COLLECTION),
    snap => {
      const changedIds: string[] = [];
      for (const change of snap.docChanges()) {
        if (change.doc.metadata.hasPendingWrites) continue;
        const id = change.doc.id;
        if (change.type === "removed") {
          if (!syncedActivities.has(id)) continue;
          syncedActivities.delete(id);
          handlers.onActivity(id, null);
          changedIds.push(id);
          continue;
        }
        const act = decodeActivityDoc(change.doc.data());
        const json = stableStringify(act);
        if (syncedActivities.get(id) === json) continue;
        syncedActivities.set(id, json);
        handlers.onActivity(id, act);
        changedIds.push(id);
      }
      if (changedIds.length > 0) handlers.onBatchApplied(changedIds);
    },
    handlers.onError
  );

  const stopSettings = onSnapshot(
    doc(db, CONFIG_COLLECTION, SETTINGS_DOC_ID),
    snap => {
      if (snap.metadata.hasPendingWrites || !snap.exists()) return;
      settingsDocExists = true;
      const remote = decodeSettingsDoc(snap.data());
      const changed: Record<string, any> = {};
      for (const [key, value] of Object.entries(remote)) {
        const json = stableStringify(value);
        if (syncedSettings.get(key) === json) continue;
        syncedSettings.set(key, json);
        changed[key] = value;
      }
      if (Object.keys(changed).length > 0) {
        handlers.onSettings(changed);
        handlers.onBatchApplied([]);
      }
    },
    handlers.onError
  );

  return () => {
    stopActivities();
    stopSettings();
  };
}

// ---------------------------------------------------------------------------------------------
// Side collections: reconciliation decisions and activity version history
// ---------------------------------------------------------------------------------------------
// In local mode these live in their own IndexedDB stores (see db.ts); in cloud mode db.ts routes
// them here so the whole team shares the same reconciliation review and the same history.

/**
 * Firestore document ids cannot contain "/" (reconciliation keys embed free-text references),
 * so ids are percent-encoded. The original key is kept inside the document itself.
 */
export function toCloudDocId(key: string): string {
  return encodeURIComponent(String(key));
}

// A write that the server hasn't acknowledged within the delay is queued by the offline cache
// and will be sent later: report it as done rather than leaving the caller waiting.
async function writeWithAck(write: Promise<void>): Promise<void> {
  await withTimeout(write, SERVER_ACK_TIMEOUT_MS);
}

function decodeRecordDoc(data: Record<string, any>): any {
  const { [META_FIELD]: _meta, ...rest } = data;
  return decodeFromFirestore(rest);
}

export async function getCloudReconDecisions(): Promise<any[]> {
  const snap = await getDocs(collection(getFirestoreDb(), RECON_DECISIONS_COLLECTION));
  return snap.docs.map(d => decodeRecordDoc(d.data()));
}

export async function saveCloudReconDecision(decision: { key: string }): Promise<void> {
  const ref = doc(getFirestoreDb(), RECON_DECISIONS_COLLECTION, toCloudDocId(decision.key));
  await writeWithAck(setDoc(ref, { ...(encodeForFirestore(decision) as object), [META_FIELD]: meta() }));
}

export async function deleteCloudReconDecision(key: string): Promise<void> {
  await writeWithAck(deleteDoc(doc(getFirestoreDb(), RECON_DECISIONS_COLLECTION, toCloudDocId(key))));
}

export async function addCloudActivityVersion(versionRecord: { versionId: string }): Promise<void> {
  const ref = doc(getFirestoreDb(), ACTIVITY_VERSIONS_COLLECTION, toCloudDocId(versionRecord.versionId));
  await writeWithAck(setDoc(ref, { ...(encodeForFirestore(versionRecord) as object), [META_FIELD]: meta() }));
}

export async function getCloudActivityVersions(activityId: string): Promise<any[]> {
  const q = query(collection(getFirestoreDb(), ACTIVITY_VERSIONS_COLLECTION), where("activityId", "==", activityId));
  const snap = await getDocs(q);
  return snap.docs.map(d => decodeRecordDoc(d.data()));
}

/** Deletes the given version records (by versionId), in batches. */
export async function deleteCloudActivityVersions(versionIds: string[]): Promise<void> {
  if (versionIds.length === 0) return;
  const db = getFirestoreDb();
  const commits: Promise<void>[] = [];
  for (let i = 0; i < versionIds.length; i += MAX_BATCH_OPS) {
    const batch = writeBatch(db);
    versionIds.slice(i, i + MAX_BATCH_OPS).forEach(id => batch.delete(doc(db, ACTIVITY_VERSIONS_COLLECTION, toCloudDocId(id))));
    commits.push(batch.commit());
  }
  await writeWithAck(Promise.all(commits).then(() => undefined));
}

export async function clearCloudActivityVersions(): Promise<void> {
  const snap = await getDocs(collection(getFirestoreDb(), ACTIVITY_VERSIONS_COLLECTION));
  await deleteCloudActivityVersions(snap.docs.map(d => String(d.data().versionId ?? decodeURIComponent(d.id))));
}
