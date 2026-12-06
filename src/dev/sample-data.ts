import { createDemoState } from "../../demo/fixtures.ts";
import { appState, setAppState, saveDatabaseOrRollback, saveSafetyBackupToDb, type AppState } from "../state/state.ts";
import { isCloudMode } from "../state/cloud-store.ts";

function appendMissing<T>(existing: T[], additions: T[], key: (item: T) => string): T[] {
  const keys = new Set(existing.map(key));
  return [...existing, ...additions.filter(item => !keys.has(key(item)))];
}

/** Append sample records without replacing existing settings or activities. Safe to repeat. */
export function mergeSampleData(current: AppState): AppState {
  const next = JSON.parse(JSON.stringify(current)) as AppState;
  const sample = createDemoState();
  sample.activities.forEach(activity => {
    activity.name = `[Fictif] ${activity.name}`;
  });
  next.activities = appendMissing(next.activities, sample.activities, item => item.id);
  next.settings.rooms = appendMissing(next.settings.rooms, sample.settings.rooms, item => item.id || item.name);
  next.settings.salaries = appendMissing(next.settings.salaries, sample.settings.salaries, item => item.id);
  next.settings.accounts = appendMissing(next.settings.accounts, sample.settings.accounts, item => item.code);
  const departmentKey = (item: AppState["settings"]["departments"][number]) => item;
  next.settings.departments = appendMissing(next.settings.departments, sample.settings.departments, departmentKey);
  next.selected_year = sample.selected_year;
  next.selected_quarters = [...sample.selected_quarters];
  return next;
}

export async function loadSampleData(): Promise<void> {
  if (!import.meta.env.DEV || isCloudMode()) throw new Error("Cet ajout est réservé au site local de développement.");
  const before = JSON.parse(JSON.stringify(appState)) as AppState;
  await saveSafetyBackupToDb("avant_donnees_fictives", before);
  setAppState(mergeSampleData(before));
  if (!(await saveDatabaseOrRollback(() => setAppState(before), "Les données fictives n’ont pas pu être enregistrées."))) {
    throw new Error("Les données fictives n’ont pas pu être enregistrées.");
  }
}
