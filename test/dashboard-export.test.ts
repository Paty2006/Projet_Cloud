import test from "node:test";
import assert from "node:assert/strict";
import "./indexeddb-mock.ts";
import * as XLSX from "xlsx";
import { buildDashboardWorkbook } from "../src/services/dashboard-export.ts";
import { analyzeDashboard, getDefaultDashboardFilters } from "../src/services/dashboard-analytics.ts";

const activities = [
  {
    id: "A-1",
    name: "Spectacle",
    date_start: "2025-09-10",
    client_type: "externe",
    department: "",
    state: "facturee",
    distributions: [{ account_code: "400", amount: 250 }],
    reservations: [{ room_name: "Salle A", slots: [{ date: "2025-09-10", start_time: "19:00", end_time: "22:00" }] }]
  },
  {
    id: "A-2",
    name: "Cours",
    date_start: "2025-10-03",
    client_type: "interne",
    department: "Arts",
    state: "approuvee",
    distributions: [],
    reservations: [{ room_name: "Salle A", slots: [{ date: "2025-10-03", start_time: "09:00", end_time: "11:00" }] }]
  }
];

function rows(wb: any, sheet: string): any[][] {
  return XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1 });
}

test("the dashboard export has one sheet per breakdown plus the activities", () => {
  const filters = getDefaultDashboardFilters("2025-2026", [1, 2]);
  const wb = buildDashboardWorkbook(XLSX, analyzeDashboard(activities, filters, []), filters, code => `${code} – Locations`);
  assert.deepEqual(wb.SheetNames, ["Résumé", "Par mois", "Par département", "Par catégorie", "Par salle", "Activités"]);

  const summary = rows(wb, "Résumé");
  assert.match(String(summary[2][1]), /2025-2026/);
  assert.deepEqual(
    summary.find(r => r[0] === "Heures d'occupation"),
    ["Heures d'occupation", 5]
  );
  assert.ok(summary.some(r => r[0] === "400 – Locations" && r[1] === 250));

  const months = rows(wb, "Par mois");
  assert.equal(months.length, 1 + 6); // header + Jul..Dec
  assert.deepEqual(months.find(r => r[0] === "sept. 2025")!.slice(0, 4), ["sept. 2025", 1, 250, 3]);

  const acts = rows(wb, "Activités");
  assert.deepEqual(acts.slice(1).map(r => [r[0], r[3], r[12]]), [
    ["A-1", "sept. 2025", "Facturée"],
    ["A-2", "oct. 2025", "Non facturée (sans frais)"]
  ]);
});
