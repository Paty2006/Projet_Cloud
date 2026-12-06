import test from "node:test";
import assert from "node:assert/strict";
import "../test/indexeddb-mock.ts";
import { createDemoState } from "./fixtures.ts";
import { MemoryStorage } from "./memory-storage.ts";
import { getAppStateFromDb, saveAppStateToDb } from "./memory-db.ts";
import { analyzeDashboard, getDefaultDashboardFilters, getDashboardFilterOptions } from "../src/services/dashboard-analytics.ts";
import { setAppState } from "../src/state/store.ts";
import { computeEmployeeStats, computeJobsYearlyHours } from "../src/dashboard.ts";

test("regular dataset populates all months, categories, rooms and billing statuses", () => {
  const state = createDemoState();
  setAppState(state);
  const report = analyzeDashboard(
    state.activities,
    getDefaultDashboardFilters(state.selected_year, state.selected_quarters),
    state.settings.rooms
  );
  assert.equal(report.totals.count, 96);
  assert.equal(report.byMonth.length, 12);
  assert.ok(report.byMonth.every(m => m.revenue > 0 && m.hours > 0));
  assert.ok(report.totals.countByStatus.billed > 0);
  assert.ok(report.totals.countByStatus.to_bill > 0);
  assert.ok(report.totals.countByStatus.not_billed > 0);
  const options = getDashboardFilterOptions(state.activities, state.settings.rooms, state.settings.departments);
  assert.equal(options.rooms.length, 4);
  assert.equal(options.categories.length, 3);
  assert.ok(report.totals.revenue > 50000);
  console.log(JSON.stringify({ regularActivities: report.totals.count, revenue: report.totals.revenue, hours: report.totals.hours }));
});

test("staff data includes regular/overtime hours and a previous fiscal year", () => {
  const state = createDemoState();
  setAppState(state);
  const stats = computeEmployeeStats("demo-tech", state.activities, state.selected_year, [1, 2, 3, 4], state.settings.salaries);
  assert.ok(stats.totalNormalHours > 0);
  assert.ok(stats.totalOvertimeHours > 0);
  assert.ok(stats.totalAmount > 0);
  const prior = computeJobsYearlyHours(state.activities, "2025-2026", state.settings.salaries);
  assert.ok(prior.every(row => row.totalHours > 0));
  assert.equal(state.activities.length, 168);
});

test("dense and empty scenarios are independent and deterministic", () => {
  const dense = createDemoState("dense");
  assert.equal(dense.activities.length, 312);
  assert.equal(createDemoState("empty").activities.length, 0);
  dense.settings.rooms[0].name = "Changed";
  assert.equal(createDemoState().settings.rooms[0].name, "Salle Horizon");
  assert.deepEqual(createDemoState(), createDemoState());
});

test("demo storage snapshots do not alias live state and use no persistence API", async () => {
  const initial = createDemoState();
  await saveAppStateToDb(initial);
  initial.activities = [];
  const saved = (await getAppStateFromDb()) as typeof initial;
  assert.equal(saved.activities.length, 168);
  saved.activities = [];
  assert.equal(((await getAppStateFromDb()) as typeof initial).activities.length, 168);
  const first = new MemoryStorage();
  const second = new MemoryStorage();
  first.setItem("period", "T1");
  assert.equal(first.getItem("period"), "T1");
  assert.equal(second.getItem("period"), null);
  first.clear();
  assert.equal(first.length, 0);
});
