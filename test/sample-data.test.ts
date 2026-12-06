import test from "node:test";
import assert from "node:assert/strict";
import "./indexeddb-mock.ts";
import { createDemoState } from "../demo/fixtures.ts";
import { mergeSampleData } from "../src/dev/sample-data.ts";

test("sample loading preserves existing records and preferences without mutating the source", () => {
  const original = createDemoState("empty");
  original.settings.theme = "light";
  original.settings.backup_reminder_days = 7;
  original.settings.accounts = [{ code: "4100", description: "Compte existant à conserver" }];
  original.activities = [{ ...createDemoState().activities[0], id: "existing-activity", name: "Activité existante" }];
  const before = JSON.stringify(original);
  const result = mergeSampleData(original);
  assert.equal(JSON.stringify(original), before);
  assert.equal(result.activities.length, 169);
  assert.equal(result.activities[0].name, "Activité existante");
  assert.equal(result.settings.accounts.find(a => a.code === "4100")?.description, "Compte existant à conserver");
  assert.equal(result.settings.theme, "light");
  assert.equal(result.settings.backup_reminder_days, 7);
  assert.ok(result.activities.slice(1).every(a => a.name.startsWith("[Fictif] ")));
});

test("sample loading is idempotent and includes all dependencies for charts and staff", () => {
  const once = mergeSampleData(createDemoState("empty"));
  assert.deepEqual(mergeSampleData(once), once);
  assert.equal(once.activities.filter(a => a.date_start >= "2026-07-01" && a.date_start <= "2027-06-30").length, 96);
  assert.ok(once.settings.rooms.length >= 4);
  assert.ok(once.settings.salaries.length >= 3);
  assert.equal(once.selected_year, "2026-2027");
  assert.deepEqual(once.selected_quarters, [1, 2, 3, 4]);
});
