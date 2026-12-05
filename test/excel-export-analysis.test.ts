import test from "node:test";
import assert from "node:assert/strict";
import "./indexeddb-mock.ts";
import * as XLSX from "xlsx";

(globalThis as any).document = { getElementById: () => null };

import { appState } from "../src/state/state.ts";
import { generateExcelWorkbook, getAnalysisExportOptions, getDefaultExportOptions } from "../src/services/excel-export.ts";

function rows(wb: any, sheet: string): any[][] {
  return XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, defval: "" });
}

function setup() {
  appState.settings = {
    theme: "dark",
    rooms: [
      {
        name: "Salle A",
        color: "#000",
        pricing_grids: [{ id: "g", effective_date: "", parameters: [{ id: "p" }], client_types: [{ id: "obnl", name: "OBNL" }], cells: [] }],
        linked_rooms: [],
        linked_staff: [],
        linked_fees: [],
        linked_tasks: []
      }
    ],
    departments: [],
    accounts: [{ code: "400", description: "Locations" }],
    last_backup_date: "",
    backup_reminder_days: 7,
    salaries: [],
    services: [],
    global_tasks: [],
    schedulable_tasks: []
  } as any;
  appState.selected_year = "2025-2026";
  appState.selected_quarters = [1, 2];
  appState.activities = [
    {
      id: "A-1",
      name: "Gala",
      date_start: "2025-09-10",
      date_end: "2025-09-10",
      client_type: "externe",
      department: "",
      state: "facturee",
      billed_at: "2025-09-20T10:00:00",
      distributions: [{ account_code: "400", amount: 300 }],
      reservations: [{ room_name: "Salle A", tariff_id: "p::obnl", slots: [{ date: "2025-09-10", start_time: "18:00", end_time: "23:00" }] }]
    },
    {
      id: "A-2",
      name: "Réunion",
      date_start: "2025-10-02",
      date_end: "2025-10-02",
      client_type: "interne",
      department: "Arts",
      state: "approuvee",
      distributions: [],
      reservations: [{ room_name: "Salle A", slots: [{ date: "2025-10-02", start_time: "09:00", end_time: "12:00" }] }]
    }
  ] as any;
}

test("analysis report: one row per activity with month, category, day/evening, hours and billing state", () => {
  setup();
  const wb = generateExcelWorkbook(XLSX, getAnalysisExportOptions());
  assert.deepEqual(wb.SheetNames, ["ACTIVITÉS", "SOMMAIRE", "PAR MOIS"]);

  const data = rows(wb, "ACTIVITÉS");
  const header: string[] = data[0];
  const col = (name: string) => header.indexOf(name);
  const gala = data[1];
  assert.equal(gala[col("MOIS")], "sept. 2025");
  assert.equal(gala[col("CATÉGORIE DE CLIENT")], "OBNL");
  assert.equal(gala[col("JOUR / SOIR")], "Soir");
  assert.equal(gala[col("HEURES D'OCCUPATION")], 5);
  assert.equal(gala[col("FACTURATION")], "Facturée");
  assert.equal(gala[col("DATE DE FACTURATION")], "2025-09-20");

  const meeting = data[2];
  assert.equal(meeting[col("CATÉGORIE DE CLIENT")], "Interne");
  assert.equal(meeting[col("JOUR / SOIR")], "Jour");
  assert.equal(meeting[col("FACTURATION")], "Non facturée (sans frais)");
});

test("'PAR MOIS' sheet totals each month and adds a TOTAL row", () => {
  setup();
  const data = rows(generateExcelWorkbook(XLSX, getAnalysisExportOptions()), "PAR MOIS");
  assert.deepEqual(data.slice(1), [
    ["sept. 2025", 1, 0, 1, 5, 0, 5, 5, 0, 0, 300],
    ["oct. 2025", 1, 1, 0, 3, 3, 0, 0, 0, 3, 0],
    ["TOTAL", 2, 1, 1, 8, 3, 5, 5, 0, 3, 300]
  ]);
});

test("summary sheet breaks down client categories and day/evening hours", () => {
  setup();
  const data = rows(generateExcelWorkbook(XLSX, getAnalysisExportOptions()), "SOMMAIRE");
  const labels = data.map(r => r[0]);
  assert.ok(labels.includes("RÉPARTITION PAR CATÉGORIE DE CLIENT"));
  assert.ok(data.some(r => r[0] === "OBNL" && r[1] === 1 && r[2] === 300 && r[3] === 5));
  assert.ok(data.some(r => r[0] === "Heures de jour" && r[1] === 3));
  assert.ok(data.some(r => r[0] === "Heures non facturées (sans frais)" && r[1] === 3));
});

test("the standard template is unchanged: no analysis columns, no monthly sheet", () => {
  setup();
  const wb = generateExcelWorkbook(XLSX, getDefaultExportOptions());
  assert.equal(wb.SheetNames.includes("PAR MOIS"), false);
  const header: string[] = rows(wb, "ACTIVITÉS")[0];
  assert.equal(header.includes("MOIS"), false);
  assert.equal(header.includes("FACTURATION"), false);
});
