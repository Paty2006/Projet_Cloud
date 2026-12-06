import test from "node:test";
import assert from "node:assert/strict";
import { updateChartData } from "../src/components/dashboard/use-chart.ts";
import { chartAnimation } from "../src/components/dashboard/dashboard-charts.ts";
import type { Chart, ChartConfiguration } from "chart.js";

test("filter updates preserve plotted datasets and replace data and callbacks", () => {
  const dataset = { label: "Revenus", data: [10, 20] };
  const oldPlugin = { id: "values" };
  const chart = { data: { labels: ["A", "B"], datasets: [dataset] }, options: {}, config: { plugins: [oldPlugin] } } as unknown as Chart;
  const callback = () => {};
  const plugin = { id: "values" };
  updateChartData(chart, { type: "bar", data: { labels: ["C", "D"], datasets: [{ label: "Revenus", data: [70, 45] }] }, options: { animation: { duration: 550, delay: 90 }, onClick: callback }, plugins: [plugin] } as ChartConfiguration);
  assert.equal(chart.data.datasets[0], dataset);
  assert.deepEqual(dataset.data, [70, 45]);
  assert.deepEqual(chart.data.labels, ["C", "D"]);
  assert.equal(chart.options.onClick, callback);
  assert.equal(chart.config.plugins?.[0], plugin);
  assert.equal((chart.options.animation as any).delay, 0);
  assert.equal((chart.options.animation as any).duration, 300);
});

test("chart staggering stays bounded for large lists and disappears in reduced motion", () => {
  const context = { type: "data", mode: "default", dataIndex: 99, chart: { data: { labels: Array(100).fill("month") } } };
  assert.equal(chartAnimation({ text: "", grid: "", reducedMotion: false }).delay(context), 200);
  assert.equal(chartAnimation({ text: "", grid: "", reducedMotion: true }).delay(context), 0);
});
