import test from "node:test";
import assert from "node:assert/strict";
import "./indexeddb-mock.ts";
import {
  getBillingStatus,
  getClientCategory,
  getActivityHours,
  getTimeOfDayLabel,
  isEveningSlot,
  formatMonthLabel
} from "../src/services/activity-analytics.ts";
import {
  analyzeDashboard,
  getDefaultDashboardFilters,
  getFiscalYearMonths,
  getDashboardFilterOptions,
  describeDashboardFilters,
  NO_DEPARTMENT
} from "../src/services/dashboard-analytics.ts";

const ROOMS = [
  {
    name: "Salle A",
    pricing_grids: [
      {
        id: "g1",
        effective_date: "",
        parameters: [{ id: "p1", name: "Journée" }],
        client_types: [
          { id: "obnl", name: "OBNL" },
          { id: "ent", name: "Entreprise" }
        ],
        cells: []
      }
    ]
  },
  { name: "Salle B", pricing_grids: [] }
];

function act(overrides: any = {}) {
  return {
    id: overrides.id || "a1",
    name: "Activité",
    date_start: "2025-09-10",
    date_end: "2025-09-10",
    client_type: "externe",
    department: "",
    state: "approuvee",
    distributions: [],
    reservations: [],
    ...overrides
  };
}

function slot(date: string, start: string, end: string) {
  return { date, start_time: start, end_time: end };
}

// ---------------------------------------------------------------------------------------------
// activity-analytics
// ---------------------------------------------------------------------------------------------

test("billing status: no amount = non facturée, amount + facturée/terminée = facturée, otherwise à facturer", () => {
  assert.equal(getBillingStatus(act()), "not_billed");
  assert.equal(getBillingStatus(act({ distributions: [{ amount: 100 }] })), "to_bill");
  assert.equal(getBillingStatus(act({ distributions: [{ amount: 100 }], state: "facturee" })), "billed");
  assert.equal(getBillingStatus(act({ distributions: [{ amount: 100 }], state: "terminee" })), "billed");
  assert.equal(getBillingStatus(act({ distributions: [{ amount: 100 }], billed_at: "2025-09-20" })), "billed");
});

test("evening = slot starting at or after the threshold", () => {
  assert.equal(isEveningSlot({ start_time: "16:59" }), false);
  assert.equal(isEveningSlot({ start_time: "17:00" }), true);
  assert.equal(isEveningSlot({ start_time: "18:00" }, "19:00"), false);
});

test("client category comes from the pricing-grid client type on the room tariff", () => {
  assert.equal(getClientCategory(act({ reservations: [{ room_name: "Salle A", tariff_id: "p1::obnl" }] }), ROOMS), "OBNL");
  assert.equal(getClientCategory(act({ client_type: "interne", reservations: [{ room_name: "Salle B" }] }), ROOMS), "Interne");
  assert.equal(getClientCategory(act({ reservations: [{ room_name: "Salle A", tariff_id: "p1::inconnu" }] }), ROOMS), "Externe");
});

test("hours are split day/evening and per room, and filtered by room / time of day", () => {
  const a = act({
    reservations: [
      { room_name: "Salle A", slots: [slot("2025-09-10", "09:00", "12:00"), slot("2025-09-10", "18:00", "21:30")] },
      { room_name: "Salle B", slots: [slot("2025-09-10", "13:00", "15:00")] }
    ]
  });
  const all = getActivityHours(a);
  assert.equal(all.total, 8.5);
  assert.equal(all.day, 5);
  assert.equal(all.evening, 3.5);
  assert.deepEqual(all.byRoom["Salle A"], { day: 3, evening: 3.5 });

  assert.equal(getActivityHours(a, { room: "Salle B" }).total, 2);
  assert.equal(getActivityHours(a, { timeOfDay: "evening" }).total, 3.5);
  assert.equal(getActivityHours(a, { room: "Salle B", timeOfDay: "evening" }).matched, false);
  assert.equal(getTimeOfDayLabel(a), "Jour et soir");
});

test("formatMonthLabel gives a short French label", () => {
  assert.equal(formatMonthLabel("2025-09"), "sept. 2025");
  assert.equal(formatMonthLabel("2026-02"), "févr. 2026");
});

// ---------------------------------------------------------------------------------------------
// dashboard-analytics
// ---------------------------------------------------------------------------------------------

test("fiscal year months run July to June, limited to the chosen quarters", () => {
  assert.deepEqual(getFiscalYearMonths("2025-2026", [1]), ["2025-07", "2025-08", "2025-09"]);
  assert.deepEqual(getFiscalYearMonths("2025-2026", [3]), ["2026-01", "2026-02", "2026-03"]);
  assert.equal(getFiscalYearMonths("2025-2026").length, 12);
});

test("quarters mode keeps the fiscal year/quarters and lists every month of the range", () => {
  const activities = [
    act({ id: "sep", date_start: "2025-09-10", distributions: [{ account_code: "100", amount: 200 }] }),
    act({ id: "nov", date_start: "2025-11-02", distributions: [{ account_code: "100", amount: 50 }] }),
    act({ id: "other-year", date_start: "2024-09-10", distributions: [{ account_code: "100", amount: 999 }] }),
    act({ id: "deleted", deleted: true }),
    act({ id: "blank", name: "  " })
  ];
  const result = analyzeDashboard(activities, getDefaultDashboardFilters("2025-2026", [1]), ROOMS);
  assert.equal(result.totals.count, 1);
  assert.equal(result.totals.revenue, 200);
  assert.deepEqual(
    result.byMonth.map(m => [m.key, m.count]),
    [
      ["2025-07", 0],
      ["2025-08", 0],
      ["2025-09", 1]
    ]
  );
});

test("month and custom-date modes", () => {
  const activities = [act({ id: "1", date_start: "2025-09-01" }), act({ id: "2", date_start: "2025-09-30" }), act({ id: "3", date_start: "2025-10-01" })];
  const base = getDefaultDashboardFilters("2025-2026", [1, 2, 3, 4]);
  assert.equal(analyzeDashboard(activities, { ...base, periodMode: "month", month: "2025-09" }, ROOMS).totals.count, 2);
  assert.equal(
    analyzeDashboard(activities, { ...base, periodMode: "custom", startDate: "2025-09-15", endDate: "2025-10-01" }, ROOMS).totals.count,
    2
  );
  assert.equal(analyzeDashboard(activities, { ...base, periodMode: "custom", startDate: "", endDate: "" }, ROOMS).totals.count, 3);
});

test("billed / to-bill / not-billed hours and day/evening totals", () => {
  const activities = [
    act({
      id: "billed",
      state: "facturee",
      distributions: [{ amount: 100 }],
      reservations: [{ room_name: "Salle A", slots: [slot("2025-09-10", "18:00", "22:00")] }]
    }),
    act({ id: "to-bill", distributions: [{ amount: 50 }], reservations: [{ room_name: "Salle A", slots: [slot("2025-09-11", "09:00", "11:00")] }] }),
    act({ id: "free", client_type: "interne", department: "Arts", reservations: [{ room_name: "Salle B", slots: [slot("2025-09-12", "08:00", "09:30")] }] })
  ];
  const { totals, byRoom, byDepartment } = analyzeDashboard(activities, getDefaultDashboardFilters("2025-2026", [1]), ROOMS);
  assert.deepEqual(totals.hoursByStatus, { billed: 4, to_bill: 2, not_billed: 1.5 });
  assert.deepEqual(totals.countByStatus, { billed: 1, to_bill: 1, not_billed: 1 });
  assert.equal(totals.dayHours, 3.5);
  assert.equal(totals.eveningHours, 4);
  assert.deepEqual(
    byRoom.map(r => [r.label, r.dayHours, r.eveningHours]),
    [
      ["Salle A", 2, 4],
      ["Salle B", 1.5, 0]
    ]
  );
  assert.deepEqual(
    byDepartment.map(d => [d.key, d.count]),
    [
      [NO_DEPARTMENT, 2],
      ["Arts", 1]
    ]
  );
});

test("time-of-day, room, department, client type and category filters", () => {
  const activities = [
    act({
      id: "evening-obnl",
      reservations: [{ room_name: "Salle A", tariff_id: "p1::obnl", slots: [slot("2025-09-10", "19:00", "21:00")] }]
    }),
    act({
      id: "day-internal",
      client_type: "interne",
      department: "Sciences",
      reservations: [{ room_name: "Salle B", slots: [slot("2025-09-10", "10:00", "12:00")] }]
    }),
    act({ id: "no-slot", reservations: [{ room_name: "Salle B" }] })
  ];
  const base = getDefaultDashboardFilters("2025-2026", [1]);
  const ids = (f: any) => analyzeDashboard(activities, { ...base, ...f }, ROOMS).items.map(i => i.act.id);

  assert.deepEqual(ids({ timeOfDay: "evening" }), ["evening-obnl"]);
  assert.deepEqual(ids({ timeOfDay: "day" }), ["day-internal"]);
  assert.deepEqual(ids({ room: "Salle B" }), ["day-internal", "no-slot"]);
  assert.deepEqual(ids({ department: "Sciences" }), ["day-internal"]);
  assert.deepEqual(ids({ department: NO_DEPARTMENT }), ["evening-obnl", "no-slot"]);
  assert.deepEqual(ids({ clientType: "interne" }), ["day-internal"]);
  assert.deepEqual(ids({ clientCategory: "OBNL" }), ["evening-obnl"]);
});

test("accounts aggregate billing lines and bar revenue lines, largest first", () => {
  const activities = [
    act({ distributions: [{ account_code: "A", amount: 10 }, { account_code: "B", amount: 30 }], bar_revenue_lines: [{ account_code: "A", amount: 25 }] })
  ];
  const { byAccount } = analyzeDashboard(activities, getDefaultDashboardFilters("2025-2026", [1]), ROOMS);
  assert.deepEqual(byAccount, [
    { code: "A", amount: 35 },
    { code: "B", amount: 30 }
  ]);
});

test("filter options come from the data and the configured departments", () => {
  const options = getDashboardFilterOptions(
    [act({ department: "Arts", reservations: [{ room_name: "Salle A", tariff_id: "p1::ent" }] }), act({ date_start: "2025-10-01" })],
    ROOMS,
    ["Sciences"]
  );
  assert.deepEqual(options.months, ["2025-10", "2025-09"]);
  assert.deepEqual(options.departments, ["Arts", "Sciences"]);
  assert.deepEqual(options.categories, ["Entreprise", "Externe"]);
  assert.deepEqual(options.rooms, ["Salle A", "Salle B"]);
});

test("describeDashboardFilters summarizes the active filters", () => {
  const f = { ...getDefaultDashboardFilters("2025-2026", [2, 1]), timeOfDay: "evening" as const, room: "Salle A" };
  assert.equal(describeDashboardFilters(f), "Année 2025-2026, trimestre(s) T1, T2 · Soir (début à 17:00 ou après) · Salle : Salle A");
});
