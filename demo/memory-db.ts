// This adapter is selected only by demo/vite.config.ts. It never opens IndexedDB.
let snapshot: unknown = null;
const versions = new Map<string, any>();
const decisions = new Map<string, any>();
const backups: any[] = [];
export async function getAppStateFromDb() {
  return structuredClone(snapshot);
}
export async function saveAppStateToDb(state: unknown) {
  snapshot = structuredClone(state);
}
export async function getReconDecisionsFromDb() {
  return structuredClone([...decisions.values()]);
}
export async function saveReconDecisionToDb(decision: any) {
  decisions.set(decision.key, structuredClone(decision));
}
export async function deleteReconDecisionFromDb(key: string) {
  decisions.delete(key);
}
export async function addActivityVersionToDb(record: any) {
  versions.set(record.versionId, structuredClone(record));
}
export async function getActivityVersionsFromDb(id: string) {
  return structuredClone([...versions.values()].filter(v => v.activityId === id));
}
export async function pruneActivityVersions(id: string, maxVersions = 20) {
  const entries = (await getActivityVersionsFromDb(id)).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  entries.slice(maxVersions).forEach(v => versions.delete(v.versionId));
}
export async function clearAllActivityVersionsFromDb() {
  versions.clear();
}
export async function saveSafetyBackupToDb(label: string, state: unknown) {
  backups.unshift({ id: String(Date.now()), label, snapshot: structuredClone(state) });
  backups.splice(5);
}
export async function getSafetyBackupsFromDb() {
  return structuredClone(backups);
}
export async function openAppDb(): Promise<IDBDatabase> {
  throw new Error("La démonstration utilise uniquement la mémoire.");
}
