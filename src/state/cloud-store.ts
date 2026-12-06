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
  doc,
  getDocFromServer,
  runTransaction,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  type Unsubscribe,
  type DocumentReference
} from "firebase/firestore";
import { getFirestoreDb } from "../firebase/app.ts";
import { generateUid } from "../utils/format.ts";

const ACTIVITIES_COLLECTION = "activities";
const CONFIG_COLLECTION = "config";
const SETTINGS_DOC_ID = "settings";
const USER_PREFS_COLLECTION = "user_prefs";
const RECON_DECISIONS_COLLECTION = "recon_decisions";
const ACTIVITY_VERSIONS_COLLECTION = "activity_versions";
// Bookkeeping fields written next to the data (who changed it, when). Stripped on read so they
// never leak into appState or into the change detection below.
const META_FIELD = "_meta";
// A tab identifier, not a credential. LAN previews may lack secure-context UUID support.
const SESSION_ID = globalThis.crypto?.randomUUID?.() ?? generateUid("cloud-session");
const SCHEMA_VERSION_FIELD = "_schema_version";
// Firestore caps a batch at 500 operations; stay under it.
const MAX_BATCH_OPS = 450;

export interface CloudUser {
  uid: string;
  email: string;
  role?: "full_access" | "dashboard_only";
}

export interface CloudPrefs {
  favorites: string[];
  selected_year: string;
  selected_quarters: number[];
  personal_settings?: Record<string, unknown>;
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
  // Shared writes succeed only after server confirmation; retained for caller compatibility.
  pending: boolean;
}

let cloudUser: CloudUser | null = null;

// What was last read from / written to Firestore, as stable JSON strings, so a save can tell
// which records changed and a snapshot can tell whether a remote document differs from what
// this browser already has (including echoes of its own writes).
const syncedActivities = new Map<string, string>();
const confirmedActivities = new Map<string, string>();
const confirmedSettings = new Map<string, string>();
const syncedSettings = new Map<string, string>();
let syncedPrefs = "";
let settingsDocExists = false;
let syncedSchemaVersion: number | null = null;

export function enableCloudMode(user: CloudUser): void {
  cloudUser = user;
  syncedActivities.clear();
  confirmedActivities.clear();
  confirmedSettings.clear();
  syncedSettings.clear();
  syncedPrefs = "";
  syncedSchemaVersion = null;
  settingsDocExists = false;
  reloadRequired = false;
}

export function disableCloudMode(): void {
  cloudUser = null;
  syncedActivities.clear();
  confirmedActivities.clear();
  confirmedSettings.clear();
  syncedSettings.clear();
  syncedPrefs = "";
}

export class CloudConflictError extends Error {
  constructor() {
    super("Une autre personne a modifié ces données. Votre enregistrement a été bloqué pour préserver sa version. Rechargez la page avant de reprendre.");
    this.name = "CloudConflictError";
  }
}
let saveQueue: Promise<unknown> = Promise.resolve();
let pendingSaves = 0;
let reloadRequired = false;
const deferredSnapshots: Array<() => void> = [];
const PERSONAL_SETTINGS = new Set(["theme", "last_backup_date", "backup_reminder_days"]);
function receiveSnapshot(apply: () => void) {
  if (pendingSaves) deferredSnapshots.push(apply);
  else apply();
}

export function isCloudMode(): boolean {
  return cloudUser !== null;
}

export function isCloudActivitySynced(activity: any): boolean {
  return !!activity && syncedActivities.get(activity.id) === stableStringify(activity);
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
    if (key === META_FIELD || key === SCHEMA_VERSION_FIELD || PERSONAL_SETTINGS.has(key)) continue;
    settings[key] = decodeFromFirestore(value);
  }
  return settings;
}

function meta() {
  return { updated_at: serverTimestamp(), updated_by: cloudUser?.email || "", session_id: SESSION_ID };
}

function prefsOf(state: { favorites?: string[]; selected_year?: string; selected_quarters?: number[]; settings?: Record<string, any>; personal_settings?: Record<string, unknown> }): CloudPrefs {
  return {
    favorites: state.favorites || [],
    selected_year: state.selected_year || "",
    selected_quarters: state.selected_quarters || [1, 2, 3, 4],
    personal_settings: state.personal_settings || Object.fromEntries(Object.entries(state.settings || {}).filter(([key]) => PERSONAL_SETTINGS.has(key)))
  };
}

// ---------------------------------------------------------------------------------------------
// Load
// ---------------------------------------------------------------------------------------------

/**
 * Reads everything this user needs at startup. Returns null when the shared database is still
 * empty (first use), so state.ts can display empty defaults without importing local data.
 * Throws on network/permission errors: the caller must NOT treat a failed
 * read as "empty database", or it would push default data over the team's real data.
 */
export async function loadCloudState(): Promise<CloudStateSnapshot | null> {
  if (!cloudUser) throw new Error("loadCloudState() appelé hors du mode nuage");
  const db = getFirestoreDb();

  const [settingsSnap, activitiesSnap, prefsSnap] = await Promise.all([
    getDocFromServer(doc(db, CONFIG_COLLECTION, SETTINGS_DOC_ID)),
    getDocs(collection(db, ACTIVITIES_COLLECTION)),
    getDocFromServer(doc(db, USER_PREFS_COLLECTION, cloudUser.uid))
  ]);

  syncedActivities.clear();
  confirmedActivities.clear();
  confirmedSettings.clear();
  syncedSettings.clear();

  settingsDocExists = settingsSnap.exists();
  if (!settingsDocExists && activitiesSnap.empty && !prefsSnap.exists()) return null;

  const settingsData = settingsSnap.data() || {};
  const settings = decodeSettingsDoc(settingsData);
  for (const [key, value] of Object.entries(settings)) { syncedSettings.set(key, stableStringify(value)); confirmedSettings.set(key, stableStringify(value)); }
  syncedSchemaVersion = typeof settingsData[SCHEMA_VERSION_FIELD] === "number" ? settingsData[SCHEMA_VERSION_FIELD] : null;

  const activities = activitiesSnap.docs.map(d => {
    const act = decodeActivityDoc(d.data());
    syncedActivities.set(d.id, stableStringify(act));
    confirmedActivities.set(d.id, stableStringify(act));
    return act;
  });

  const prefs = prefsOf(prefsSnap.data() || {});
  syncedPrefs = prefsSnap.exists() ? stableStringify(prefs) : "";

  return {
    schema_version: syncedSchemaVersion || 1,
    settings: { ...settings, ...prefs.personal_settings },
    activities,
    favorites: prefs.favorites,
    selected_year: prefs.selected_year,
    selected_quarters: prefs.selected_quarters
  };
}

// ---------------------------------------------------------------------------------------------
// Save
// ---------------------------------------------------------------------------------------------

/**
 * Writes whatever changed in `state` since the last sync. Change tracking is updated
 * optimistically (before the server answers) so back-to-back saves don't resend the same
 * documents. A rejected write requires a reload before another edit, preserving remote data.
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

  if (reloadRequired) throw new CloudConflictError();
  const user = cloudUser;
  const canEdit = user.role !== "dashboard_only";
  const operations: Array<{ ref: DocumentReference; expected: string | undefined; value: any | null }> = [];

  // Previous values of every tracking entry touched below, to undo them if the write fails.
  const undo: Array<() => void> = [];

  // Activities: upsert changed ones, delete the ones no longer in the list.
  const currentIds = new Set<string>();
  for (const act of canEdit ? state.activities : []) {
    if (!act?.id) continue;
    currentIds.add(act.id);
    const json = stableStringify(JSON.parse(JSON.stringify(act)));
    const previous = syncedActivities.get(act.id);
    if (previous === json) continue;
    operations.push({ ref: doc(db, ACTIVITIES_COLLECTION, act.id), expected: previous, value: JSON.parse(JSON.stringify(act)) });
    syncedActivities.set(act.id, json);
    undo.push(() => (previous === undefined ? syncedActivities.delete(act.id) : syncedActivities.set(act.id, previous)));
  }
  for (const [id, previous] of canEdit ? [...syncedActivities.entries()] : []) {
    if (currentIds.has(id)) continue;
    operations.push({ ref: doc(db, ACTIVITIES_COLLECTION, id), expected: previous, value: null });
    syncedActivities.delete(id);
    undo.push(() => syncedActivities.set(id, previous));
  }

  // Settings: one field per top-level key, so a colleague editing the rooms while you edit the
  // services doesn't clobber either change.
  const settingsRef = doc(db, CONFIG_COLLECTION, SETTINGS_DOC_ID);
  const changedSettings: Record<string, unknown> = {};
  const expectedSettings = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(canEdit ? state.settings || {} : {})) {
    if (PERSONAL_SETTINGS.has(key)) continue;
    const json = stableStringify(JSON.parse(JSON.stringify(value ?? null)));
    const previous = syncedSettings.get(key);
    if (previous === json) continue;
    expectedSettings.set(key, previous);
    changedSettings[key] = encodeForFirestore(value);
    syncedSettings.set(key, json);
    undo.push(() => (previous === undefined ? syncedSettings.delete(key) : syncedSettings.set(key, previous)));
  }
  const schemaVersion = state.schema_version ?? null;
  const schemaChanged = canEdit && schemaVersion !== null && schemaVersion !== syncedSchemaVersion;
  const settingsChanged = Object.keys(changedSettings).length > 0 || schemaChanged;
  const previousSchema = syncedSchemaVersion;
  if (settingsChanged) {
    syncedSchemaVersion = schemaVersion;
    undo.push(() => (syncedSchemaVersion = previousSchema));
  }

  // Per-user preferences.
  const prefs = prefsOf(state);
  const prefsJson = stableStringify(prefs);
  const prefsChanged = prefsJson !== syncedPrefs;
  if (prefsChanged) {
    const previousPrefs = syncedPrefs;
    syncedPrefs = prefsJson;
    undo.push(() => (syncedPrefs = previousPrefs));
  }
  if (!operations.length && !settingsChanged && !prefsChanged) return { ok: true, pending: false };
  pendingSaves++;
  const execute = async () => {
    if (reloadRequired || cloudUser !== user) throw new CloudConflictError();
    await runTransaction(db, async transaction => {
      // Read every precondition before any write. Firestore retries concurrent transactions;
      // comparing against the captured version then rejects stale edits instead of overwriting.
      const activityDocs = await Promise.all(operations.map(op => transaction.get(op.ref)));
      const settingsDoc = settingsChanged ? await transaction.get(settingsRef) : null;
      if (cloudUser !== user) throw new CloudConflictError();
      activityDocs.forEach((snapshot, i) => {
        const actual = snapshot.exists() ? stableStringify(decodeActivityDoc(snapshot.data())) : undefined;
        if (actual !== operations[i].expected) throw new CloudConflictError();
      });
      const remoteSettings = decodeSettingsDoc(settingsDoc?.data() || {});
      for (const [key, expected] of expectedSettings) {
        const actual = key in remoteSettings ? stableStringify(remoteSettings[key]) : undefined;
        if (actual !== expected) throw new CloudConflictError();
      }
      for (const op of operations) {
        if (op.value === null) transaction.delete(op.ref);
        else transaction.set(op.ref, { ...(encodeForFirestore(op.value) as object), [META_FIELD]: meta() });
      }
      if (settingsChanged) {
        const payload = { ...changedSettings, [SCHEMA_VERSION_FIELD]: schemaVersion, [META_FIELD]: meta() };
        if (settingsDoc?.exists()) transaction.update(settingsRef, payload);
        else transaction.set(settingsRef, payload);
      }
      if (prefsChanged) transaction.set(doc(db, USER_PREFS_COLLECTION, user.uid), { ...prefs, [META_FIELD]: meta() });
    });
    for (const op of operations) {
      if (op.value === null) confirmedActivities.delete(op.ref.id);
      else confirmedActivities.set(op.ref.id, stableStringify(op.value));
    }
    for (const [key, value] of Object.entries(changedSettings)) confirmedSettings.set(key, stableStringify(decodeFromFirestore(value)));
    return { ok: true, pending: false };
  };
  const task = saveQueue.then(execute);
  saveQueue = task.catch(() => undefined);
  try {
    return await task;
  } catch (error) {
    reloadRequired = true;
    undo.reverse().forEach(fn => fn());
    throw error;
  } finally {
    pendingSaves--;
    if (!pendingSaves) deferredSnapshots.splice(0).forEach(apply => apply());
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
  let active = true;

  const stopActivities = onSnapshot(
    collection(db, ACTIVITIES_COLLECTION),
    snap => {
      const changes = snap.docChanges().filter(change => {
        if (change.doc.metadata.hasPendingWrites) return false;
        if (change.type === "removed") return confirmedActivities.has(change.doc.id);
        const data = change.doc.data();
        return data[META_FIELD]?.session_id !== SESSION_ID && confirmedActivities.get(change.doc.id) !== stableStringify(decodeActivityDoc(data));
      });
      receiveSnapshot(() => {
      if (!active) return;
      const changedIds: string[] = [];
      for (const change of changes) {
        if (change.doc.metadata.hasPendingWrites) continue;
        const id = change.doc.id;
        if (change.type === "removed") {
          if (!syncedActivities.has(id)) continue;
          syncedActivities.delete(id);
          confirmedActivities.delete(id);
          handlers.onActivity(id, null);
          changedIds.push(id);
          continue;
        }
        if (change.doc.data()[META_FIELD]?.session_id === SESSION_ID) continue;
        const act = decodeActivityDoc(change.doc.data());
        const json = stableStringify(act);
        if (syncedActivities.get(id) === json) continue;
        syncedActivities.set(id, json);
        confirmedActivities.set(id, json);
        handlers.onActivity(id, act);
        changedIds.push(id);
      }
      if (changedIds.length > 0) handlers.onBatchApplied(changedIds);
    }); },
    handlers.onError
  );

  const stopSettings = onSnapshot(
    doc(db, CONFIG_COLLECTION, SETTINGS_DOC_ID),
    snap => {
      if (snap.metadata.hasPendingWrites || !snap.exists() || snap.data()[META_FIELD]?.session_id === SESSION_ID) return;
      const remote = Object.fromEntries(Object.entries(decodeSettingsDoc(snap.data())).filter(([key, value]) => confirmedSettings.get(key) !== stableStringify(value)));
      receiveSnapshot(() => {
      if (!active) return;
      settingsDocExists = true;
      const changed: Record<string, any> = {};
      for (const [key, value] of Object.entries(remote)) {
        const json = stableStringify(value);
        if (syncedSettings.get(key) === json) continue;
        syncedSettings.set(key, json);
        confirmedSettings.set(key, json);
        changed[key] = value;
      }
      if (Object.keys(changed).length > 0) {
        handlers.onSettings(changed);
        handlers.onBatchApplied([]);
      }
    }); },
    handlers.onError
  );

  return () => {
    active = false;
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
  await runTransaction(getFirestoreDb(), async transaction => {
    await transaction.get(ref);
    transaction.set(ref, { ...(encodeForFirestore(decision) as object), [META_FIELD]: meta() });
  });
}

export async function deleteCloudReconDecision(key: string): Promise<void> {
  const ref = doc(getFirestoreDb(), RECON_DECISIONS_COLLECTION, toCloudDocId(key));
  await runTransaction(getFirestoreDb(), async transaction => {
    await transaction.get(ref);
    transaction.delete(ref);
  });
}

export async function addCloudActivityVersion(versionRecord: { versionId: string }): Promise<void> {
  const ref = doc(getFirestoreDb(), ACTIVITY_VERSIONS_COLLECTION, toCloudDocId(versionRecord.versionId));
  await runTransaction(getFirestoreDb(), async transaction => {
    await transaction.get(ref);
    transaction.set(ref, { ...(encodeForFirestore(versionRecord) as object), [META_FIELD]: meta() });
  });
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
  for (let i = 0; i < versionIds.length; i += MAX_BATCH_OPS) {
    const refs = versionIds.slice(i, i + MAX_BATCH_OPS).map(id => doc(db, ACTIVITY_VERSIONS_COLLECTION, toCloudDocId(id)));
    await runTransaction(db, async transaction => {
      await Promise.all(refs.map(ref => transaction.get(ref)));
      refs.forEach(ref => transaction.delete(ref));
    });
  }
}

export async function clearCloudActivityVersions(): Promise<void> {
  const snap = await getDocs(collection(getFirestoreDb(), ACTIVITY_VERSIONS_COLLECTION));
  await deleteCloudActivityVersions(snap.docs.map(d => String(d.data().versionId ?? decodeURIComponent(d.id))));
}
