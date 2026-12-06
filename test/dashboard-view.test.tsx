import test from "node:test";
import assert from "node:assert/strict";
import { dom } from "./dom-mock.ts";
import "./indexeddb-mock.ts";

test.after(() => dom.window.close());

(globalThis as any).localStorage = {
  store: {} as Record<string, string>,
  getItem(key: string) {
    return this.store[key] || null;
  },
  setItem(key: string, value: string) {
    this.store[key] = String(value);
  },
  removeItem(key: string) {
    delete this.store[key];
  },
  clear() {
    this.store = {};
  }
};

import { render, cleanup, fireEvent } from "@testing-library/react";
import { setAppState } from "../src/state/state.ts";
import { reconciliationState } from "../src/services/reconciliation.ts";
import { DashboardView } from "../src/components/dashboard-view.tsx";

const YEAR = "2025-2026";
const ALL_QUARTERS = [1, 2, 3, 4];

function baseState(overrides: any = {}) {
  return {
    settings: {
      theme: "dark",
      rooms: [],
      departments: [],
      accounts: [],
      last_backup_date: "",
      backup_reminder_days: 7,
      salaries: [],
      services: [],
      global_tasks: [],
      schedulable_tasks: []
    },
    activities: [],
    favorites: [],
    selected_year: YEAR,
    selected_quarters: ALL_QUARTERS,
    ...overrides
  };
}

function activity(overrides: any = {}) {
  return {
    id: "act-1",
    name: "Activité test",
    date_start: "2025-08-01",
    client_type: "externe",
    distributions: [],
    reservations: [],
    deleted: false,
    ...overrides
  };
}

test.beforeEach(() => {
  localStorage.removeItem("outil_marie_dashboard_filters");
  setAppState(baseState());
  reconciliationState.results = [];
  document.body.innerHTML = "";
});

test.afterEach(() => cleanup());

test("renders the KPI stat cards from computeDashboardStats", () => {
  setAppState(
    baseState({
      activities: [
        activity({ distributions: [{ amount: 100 }, { amount: 50 }] }),
        activity({ id: "act-2", name: "", distributions: [{ amount: 999 }] })
      ]
    })
  );

  const { container } = render(<DashboardView />);

  const values = Array.from(container.querySelectorAll(".stat-value")).map(el => el.textContent);
  assert.equal(values[2], "1"); // filledCount: blank activity excluded
  assert.match(values[0]!, /150,00/); // totalRevenue formatted as currency
});

test("shows the reconciliation rate computed from reconciliationState.results", () => {
  reconciliationState.results = [
    { status: "valid" },
    { status: "valid" },
    { status: "diff" },
    { status: "unentered" } // excluded from the denominator
  ];

  const { container } = render(<DashboardView />);
  const values = Array.from(container.querySelectorAll(".stat-value")).map(el => el.textContent);
  assert.equal(values[3], "67%"); // 2 valid / 3 app-side records, rounded
});

test("renders one canvas per chart (monthly revenue/hours, rooms, departments, categories, accounts)", () => {
  const { container } = render(<DashboardView />);
  assert.equal(container.querySelectorAll("canvas").length, 9);
});

test("shows a prompt instead of employee stats when no salary is configured", () => {
  const { container, getByText } = render(<DashboardView />);
  assert.equal(container.querySelector("select.select-input")!.textContent, "Choisir un employé / emploi...");
  getByText("Veuillez sélectionner un employé ou emploi pour afficher les statistiques correspondantes.");
});

test("auto-selects the first configured salary and shows its stats by default", () => {
  setAppState(
    baseState({
      settings: {
        ...baseState().settings,
        salaries: [
          { id: "sal-1", job: "Technicien", rate_versions: [{ id: "rv-1", effective_date: "", rate: 25 }] },
          { id: "sal-2", job: "Régisseur", rate_versions: [{ id: "rv-2", effective_date: "", rate: 30 }] }
        ]
      },
      activities: [
        activity({
          reservations: [{ staff: [{ salary_id: "sal-1", tarif_id: "t1", hours: 4, count: 1, overtime_hours: 0 }] }]
        })
      ]
    })
  );

  const { container } = render(<DashboardView />);
  const select = container.querySelector("select.select-input") as HTMLSelectElement;
  assert.equal(select.value, "sal-1");
  const empStatsGrid = container.querySelectorAll(".stats-grid")[1];
  assert.match(empStatsGrid.querySelectorAll(".stat-value")[0].textContent!, /4.0 h/); // 4h x 1 count
});

test("switching the employee select updates the displayed stats", () => {
  setAppState(
    baseState({
      settings: {
        ...baseState().settings,
        salaries: [
          { id: "sal-1", job: "Technicien", rate_versions: [{ id: "rv-1", effective_date: "", rate: 25 }] },
          { id: "sal-2", job: "Régisseur", rate_versions: [{ id: "rv-2", effective_date: "", rate: 40 }] }
        ]
      },
      activities: [
        activity({
          id: "act-1",
          reservations: [{ staff: [{ salary_id: "sal-1", tarif_id: "t1", hours: 4, count: 1, overtime_hours: 0 }] }]
        }),
        activity({
          id: "act-2",
          reservations: [{ staff: [{ salary_id: "sal-2", tarif_id: "t1", hours: 2, count: 1, overtime_hours: 0 }] }]
        })
      ]
    })
  );

  const { container } = render(<DashboardView />);
  const select = container.querySelector("select.select-input") as HTMLSelectElement;

  fireEvent.change(select, { target: { value: "sal-2" } });

  assert.equal(select.value, "sal-2");
  const amountCell = container.querySelector(".stat-value[style*='--info']");
  assert.match(amountCell!.textContent!, /80,00/); // 2h x 40$
});

test("shows 'Aucune activité facturée' when the selected employee has no contributing activities", () => {
  setAppState(
    baseState({
      settings: {
        ...baseState().settings,
        salaries: [{ id: "sal-1", job: "Technicien", rate_versions: [{ id: "rv-1", effective_date: "", rate: 25 }] }]
      },
      activities: []
    })
  );

  const { getByText } = render(<DashboardView />);
  getByText("Aucune activité facturée dans cette période.");
});

test("lists one row per selected quarter, with the correct hours/amount aggregated per quarter", () => {
  setAppState(
    baseState({
      settings: {
        ...baseState().settings,
        salaries: [{ id: "sal-1", job: "Technicien", rate_versions: [{ id: "rv-1", effective_date: "", rate: 10 }] }]
      },
      selected_quarters: [1, 2],
      activities: [
        activity({
          id: "act-q1",
          date_start: "2025-08-01", // Q1
          reservations: [{ staff: [{ salary_id: "sal-1", tarif_id: "t1", hours: 3, count: 1, overtime_hours: 0 }] }]
        }),
        activity({
          id: "act-q2",
          date_start: "2025-11-01", // Q2
          reservations: [{ staff: [{ salary_id: "sal-1", tarif_id: "t1", hours: 5, count: 1, overtime_hours: 1 }] }]
        })
      ]
    })
  );

  const { container } = render(<DashboardView />);
  const rows = container.querySelectorAll(".table-responsive")[2].querySelectorAll("tbody tr");
  assert.equal(rows.length, 2);
  assert.match(rows[0].textContent!, /Trimestre 1/);
  assert.match(rows[0].textContent!, /3.0 h/);
  assert.match(rows[1].textContent!, /Trimestre 2/);
  assert.match(rows[1].textContent!, /5.0 h/);
  assert.match(rows[1].textContent!, /1.0 h/);
});

test("lists the contributing activities detail table, most recent first", () => {
  setAppState(
    baseState({
      settings: {
        ...baseState().settings,
        salaries: [{ id: "sal-1", job: "Technicien", rate_versions: [{ id: "rv-1", effective_date: "", rate: 10 }] }]
      },
      activities: [
        activity({
          id: "act-early",
          name: "Activité de août",
          date_start: "2025-08-01",
          reservations: [{ staff: [{ salary_id: "sal-1", tarif_id: "t1", hours: 2, count: 1, overtime_hours: 0 }] }]
        }),
        activity({
          id: "act-late",
          name: "Activité de décembre",
          date_start: "2025-12-01",
          reservations: [{ staff: [{ salary_id: "sal-1", tarif_id: "t1", hours: 3, count: 1, overtime_hours: 0 }] }]
        })
      ]
    })
  );

  const { container } = render(<DashboardView />);
  const detailRows = container.querySelectorAll(".table-responsive")[3].querySelectorAll("tbody tr");
  assert.equal(detailRows.length, 2);
  assert.match(detailRows[0].textContent!, /Activité de décembre/);
  assert.match(detailRows[1].textContent!, /Activité de août/);
});

test("renders the yearly job hours summary table correctly", () => {
  setAppState(
    baseState({
      settings: {
        ...baseState().settings,
        salaries: [
          { id: "sal-1", job: "Technicien", rate_versions: [] },
          { id: "sal-2", job: "Hôte", rate_versions: [] }
        ]
      },
      activities: [
        activity({
          id: "act-1",
          date_start: "2025-08-01",
          reservations: [{ staff: [{ salary_id: "sal-1", hours: 4, count: 2, overtime_hours: 1 }] }]
        })
      ]
    })
  );

  const { container } = render(<DashboardView />);
  const table = container.querySelectorAll(".table-responsive")[1];
  const rows = table.querySelectorAll("tbody tr");

  assert.equal(rows.length, 2);

  // Row for Technicien: 4 * 2 = 8h reg, 1 * 2 = 2h sup. Total = 10h
  assert.match(rows[0].textContent!, /Technicien/);
  assert.match(rows[0].textContent!, /8.0 h/);
  assert.match(rows[0].textContent!, /2.0 h/);
  assert.match(rows[0].textContent!, /10.0 h/);

  // Row for Hôte: 0h
  assert.match(rows[1].textContent!, /Hôte/);
  assert.match(rows[1].textContent!, /0.0 h/);
});

export {};

// ---------------------------------------------------------------------------------------------
// Management filters (dashboard-analytics.ts behind them is unit-tested separately)
// ---------------------------------------------------------------------------------------------

function slotAct(id: string, start: string, end: string, extra: any = {}) {
  return activity({
    id,
    name: id,
    reservations: [{ room_name: "Salle A", slots: [{ date: "2025-08-01", start_time: start, end_time: end }] }],
    ...extra
  });
}

function selectByLabel(container: HTMLElement, label: string): HTMLSelectElement {
  const wrapper = [...container.querySelectorAll(".dashboard-filter")].find(
    el => el.querySelector(".dashboard-filter-label")?.textContent === label
  );
  return wrapper!.querySelector("select") as HTMLSelectElement;
}

test("KPI cards show occupation hours split day/evening and by billing status", () => {
  setAppState(
    baseState({
      activities: [
        slotAct("soir-facture", "18:00", "21:00", { state: "facturee", distributions: [{ account_code: "1", amount: 100 }] }),
        slotAct("jour-gratuit", "09:00", "11:00")
      ]
    })
  );
  const { container } = render(<DashboardView />);
  assert.match(container.querySelector(".billing-ring-center")!.textContent!, /5,0 h/);
  const labels = container.querySelector(".billing-chart-legend")!.textContent!;
  assert.match(labels, /Facturées3,0 h/);
  assert.match(labels, /À facturer0,0 h/);
  assert.match(labels, /Sans frais2,0 h/);
  assert.match(container.querySelector(".occupation-day-night")!.textContent!, /Jour 2,0 hSoir 3,0 h/);
});

test("the 'Moment' filter keeps only evening activities, and 'Réinitialiser' clears it", () => {
  setAppState(baseState({ activities: [slotAct("soir", "19:00", "21:00"), slotAct("jour", "09:00", "11:00")] }));
  const { container, getByText, getByRole } = render(<DashboardView />);
  const count = () => container.querySelectorAll(".stats-grid")[0].querySelectorAll(".stat-value")[2].textContent;
  assert.equal(count(), "2");

  const filterToggle = getByRole("button", { name: "Filtres" });
  assert.equal(filterToggle.getAttribute("aria-expanded"), "false");
  fireEvent.click(filterToggle);
  assert.equal(filterToggle.getAttribute("aria-expanded"), "true");
  fireEvent.change(selectByLabel(container, "Moment"), { target: { value: "evening" } });
  assert.equal(count(), "1");
  assert.match(container.querySelector(".dashboard-summary-text")!.textContent!, /Soir/);
  fireEvent.click(filterToggle);
  assert.equal(filterToggle.getAttribute("aria-expanded"), "false");
  assert.equal(count(), "1"); // Collapsing the panel must preserve the applied filter.
  assert.match(filterToggle.textContent!, /\(1\)/);
  fireEvent.click(filterToggle);

  fireEvent.click(getByText("Réinitialiser (1)"));
  assert.equal(count(), "2");
});

test("grouped table lists departments, and clicking one filters the dashboard", () => {
  setAppState(
    baseState({
      settings: { ...baseState().settings, departments: ["Arts"] },
      activities: [
        activity({ id: "a", name: "A", client_type: "interne", department: "Arts" }),
        activity({ id: "b", name: "B", client_type: "externe", department: "" })
      ]
    })
  );
  const { container } = render(<DashboardView />);
  const rows = () => [...container.querySelectorAll(".dashboard-group-table tbody tr")].map(r => r.querySelector("td")!.textContent);
  assert.deepEqual(rows().sort(), ["Arts", "Aucun (clients externes)"]);

  fireEvent.click([...container.querySelectorAll(".dashboard-drill-btn")].find(b => b.textContent === "Arts")!);
  assert.equal(selectByLabel(container, "Département").value, "Arts");
  assert.deepEqual(rows(), ["Arts"]);
});

test("filters are remembered on this device between visits", () => {
  setAppState(baseState({ activities: [slotAct("soir", "19:00", "21:00")] }));
  const first = render(<DashboardView />);
  fireEvent.change(selectByLabel(first.container, "Type de client"), { target: { value: "interne" } });
  first.unmount();

  const { container } = render(<DashboardView />);
  assert.equal(selectByLabel(container, "Type de client").value, "interne");
});

test("dashboard separates summary, analyses and staff without resetting filters", () => {
  setAppState(baseState({ activities: [slotAct("soir", "19:00", "21:00")] }));
  const { container, getByRole } = render(<DashboardView />);
  assert.equal(container.querySelector<HTMLElement>("#dashboard-summary")!.hidden, false);
  assert.equal(container.querySelector<HTMLElement>("#dashboard-analysis")!.hidden, true);
  fireEvent.click(getByRole("button", { name: "Analyses" }));
  assert.equal(container.querySelector<HTMLElement>("#dashboard-summary")!.hidden, true);
  assert.equal(container.querySelector<HTMLElement>("#dashboard-analysis")!.hidden, false);
  fireEvent.click(getByRole("button", { name: "Filtres" }));
  fireEvent.change(selectByLabel(container, "Moment"), { target: { value: "evening" } });
  fireEvent.click(getByRole("button", { name: "Main-d’œuvre" }));
  assert.equal(container.querySelector<HTMLElement>(".dashboard-controls")!.hidden, true);
  assert.equal(container.querySelector<HTMLElement>("#dashboard-staff")!.hidden, false);
  fireEvent.click(getByRole("button", { name: "Vue d’ensemble" }));
  assert.match(container.querySelector(".dashboard-summary-text")!.textContent!, /Soir/);
});

test("empty dashboard offers recovery instead of displaying empty chart panels", () => {
  let destination = "";
  const { container, getByRole } = render(
    <DashboardView
      onSelectView={view => {
        destination = view;
      }}
    />
  );
  assert.equal(container.querySelector<HTMLElement>(".dashboard-empty-state")!.hidden, false);
  assert.equal(container.querySelector<HTMLElement>("#dashboard-summary")!.hidden, true);
  assert.equal(container.querySelector<HTMLElement>("#dashboard-analysis")!.hidden, true);
  fireEvent.click(getByRole("button", { name: "Voir les activités" }));
  assert.equal(destination, "activities");
});

test("overview provides direct period, day/evening and chart display controls", () => {
  setAppState(baseState({ activities: [slotAct("soir", "19:00", "21:00"), slotAct("jour", "09:00", "11:00")] }));
  const { getByRole, container } = render(<DashboardView />);
  fireEvent.click(getByRole("button", { name: "Soir" }));
  assert.match(container.querySelector(".billing-ring-center")!.textContent!, /2,0 h/);
  fireEvent.change(getByRole("combobox", { name: "Période du dashboard" }), { target: { value: "2025-08" } });
  assert.match(container.querySelector(".dashboard-summary-text")!.textContent!, /août 2025/);
  assert.equal(getByRole("button", { name: "Barres" }).getAttribute("aria-pressed"), "true");
  fireEvent.click(getByRole("button", { name: "Courbe" }));
  assert.equal(getByRole("button", { name: "Courbe" }).getAttribute("aria-pressed"), "true");
});
