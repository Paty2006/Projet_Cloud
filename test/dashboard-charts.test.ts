import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMonthlyRevenueConfig,
  buildMonthlyHoursByStatusConfig,
  buildRoomHoursConfig,
  buildGroupConfig
} from "../src/components/dashboard/dashboard-charts.ts";
import type { DashboardAnalysis } from "../src/services/dashboard-analytics.ts";

const theme = { text: "#adb6bd", grid: "#2a333a", dark: true, accent: "#67b8c4" };
const analysis = {
  byMonth: [
    { label: "juil. 2026", revenue: 1234.56, hoursByStatus: { billed: 12.5, to_bill: 0, not_billed: 4 } },
    { label: "août 2026", revenue: -125, hoursByStatus: { billed: 0, to_bill: 9, not_billed: 0 } }
  ],
  byRoom: [{ label: "Salle Horizon", dayHours: 12.5, eveningHours: 4 }]
} as DashboardAnalysis;

test("chart presentation preserves precise amounts, negative adjustments and zero hours", () => {
  const revenue = buildMonthlyRevenueConfig(analysis, theme);
  assert.deepEqual(revenue.data.datasets[0].data, [1234.56, -125]);
  assert.deepEqual(revenue.data.labels, ["juil. 2026", "août 2026"]);
  const hours = buildMonthlyHoursByStatusConfig(analysis, theme);
  assert.deepEqual(
    hours.data.datasets.map(d => d.data),
    [
      [12.5, 0],
      [0, 9],
      [4, 0]
    ]
  );
});

test("visible room total follows legend visibility without changing underlying values", () => {
  const config = buildRoomHoursConfig(analysis, theme);
  const labels: string[] = [];
  let eveningVisible = true;
  const chart = {
    data: config.data,
    width: 600,
    chartArea: { right: 480 },
    scales: { y: { getPixelForValue: () => 30 } },
    isDatasetVisible: (index: number) => index === 0 || eveningVisible,
    ctx: {
      save() {},
      restore() {},
      fillText(text: string) {
        labels.push(text);
      }
    }
  };
  const draw = config.plugins![0].afterDatasetsDraw!;
  draw(chart as any, {} as any, {}, false);
  eveningVisible = false;
  draw(chart as any, {} as any, {}, false);
  assert.deepEqual(labels, ["16,5 h", "12,5 h"]);
  assert.deepEqual(
    config.data.datasets.map(d => d.data),
    [[12.5], [4]]
  );
});

test("bar filtering keeps group identity and full tooltip precision", () => {
  const selected: string[] = [];
  const rows = [{ key: "culture", label: "Un département avec un nom particulièrement long", revenue: 27500.12, count: 24, hours: 116 }];
  const config = buildGroupConfig(rows, "revenue", "#65b5c3", theme, key => selected.push(key));
  config.options!.onClick!({} as any, [{ index: 0 }] as any, {} as any);
  assert.deepEqual(selected, ["culture"]);
  assert.deepEqual(config.data.labels, [rows[0].label]);
  assert.deepEqual(config.data.datasets[0].data, [27500.12]);
});

test("monthly horizontal bars retain every month and the billing ring uses actual hours", async () => {
  const { buildRevenueBarsConfig, buildBillingRingConfig } = await import("../src/components/dashboard/dashboard-charts.ts");
  const { createDemoState } = await import("../demo/fixtures.ts");
  const { analyzeDashboard, getDefaultDashboardFilters } = await import("../src/services/dashboard-analytics.ts");
  const state = createDemoState();
  const filters = {
    ...getDefaultDashboardFilters("2026-2027", [1, 2, 3, 4]),
    periodMode: "custom" as const,
    startDate: "2025-07-01",
    endDate: "2027-06-30"
  };
  const result = analyzeDashboard(state.activities, filters, state.settings.rooms);
  const bars = buildRevenueBarsConfig(result, theme);
  assert.equal(bars.options?.indexAxis, "y");
  assert.equal(bars.data.labels?.length, 24);
  assert.deepEqual(
    bars.data.datasets[0].data,
    result.byMonth.map(month => month.revenue)
  );
  const ring = buildBillingRingConfig(result, theme);
  assert.equal(
    (ring.data.datasets[0].data as number[]).reduce((a, b) => a + b, 0),
    result.totals.hours
  );
});


test("chart animation respects reduced motion without changing any figures", async () => {
  const { chartAnimation } = await import("../src/components/dashboard/dashboard-charts.ts");
  assert.equal(chartAnimation({ ...theme, reducedMotion: true }).duration, 0);
  assert.equal(chartAnimation({ ...theme, reducedMotion: false }).duration, 550);
  const animated = buildMonthlyRevenueConfig(analysis, { ...theme, reducedMotion: false });
  const reduced = buildMonthlyRevenueConfig(analysis, { ...theme, reducedMotion: true });
  assert.deepEqual(animated.data.labels, reduced.data.labels);
  assert.deepEqual(animated.data.datasets.map(d => d.data), reduced.data.datasets.map(d => d.data));
});
