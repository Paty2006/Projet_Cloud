/**
 * dashboard-charts.ts - Chart.js configurations for the management dashboard, built from a
 * DashboardAnalysis (services/dashboard-analytics.ts). Category breakdowns use horizontal bars
 * (indexAxis: "y"), as the client asked: long labels (departments, GL accounts, client
 * categories) stay readable instead of being rotated or truncated under a vertical bar.
 */
import type { ChartConfiguration, TooltipItem, Plugin, ScriptableContext } from "chart.js";
import type { DashboardAnalysis, GroupRow } from "../../services/dashboard-analytics.ts";
import { BILLING_STATUS_LABELS } from "../../services/activity-analytics.ts";
import { formatCurrency } from "../../utils/format.ts";

export interface ChartTheme {
  text: string;
  grid: string;
  dark?: boolean;
  accent?: string;
  foreground?: string;
  surface?: string;
  reducedMotion?: boolean;
}

export function chartAnimation(theme: ChartTheme) {
  const reduce = theme.reducedMotion ?? (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  return {
    duration: reduce ? 0 : 550,
    easing: "easeOutQuart" as const,
    delay(context: { type: string; mode?: string; dataIndex?: number; chart: { data: { labels?: unknown[] } } }) {
      if (reduce || context.type !== "data" || context.mode !== "default") return 0;
      const count = context.chart.data.labels?.length || 1;
      return (context.dataIndex || 0) * Math.min(35, 200 / Math.max(1, count - 1));
    }
  };
}

export const CHART_COLORS = {
  revenue: "#65b5c3",
  billed: "#69ac99",
  toBill: "#cba364",
  notBilled: "#94a3b8",
  day: "#65b5c3",
  evening: "#718ba7",
  category: "#65b5c3",
  department: "#65b5c3"
};

/** Height (px) for a horizontal bar chart so each bar keeps a readable thickness. */
export function horizontalChartHeight(rows: number): number {
  return Math.max(180, Math.min(rows, 15) * 48 + 28);
}

function formatHours(value: number): string {
  return `${value.toLocaleString("fr-CA", { maximumFractionDigits: 1 })} h`;
}

const MAX_LABEL_LENGTH = 26;

export function truncateLabel(label: string, max: number = MAX_LABEL_LENGTH): string {
  return label.length > max ? `${label.slice(0, max - 1).trimEnd()}…` : label;
}

const chartFont = { family: '"Aptos", "Segoe UI", sans-serif', size: 12 };
const compactNumber = new Intl.NumberFormat("fr-CA", { notation: "compact", maximumFractionDigits: 1 });
const accent = (theme: ChartTheme) => theme.accent || CHART_COLORS.revenue;

function tooltipStyle(theme: ChartTheme) {
  return {
    backgroundColor: theme.surface || "#171d21",
    titleColor: theme.foreground || "#edf1f3",
    bodyColor: theme.foreground || "#edf1f3",
    borderColor: theme.grid,
    borderWidth: 1,
    padding: 14,
    cornerRadius: 10,
    titleFont: { ...chartFont, weight: 600 as const },
    bodyFont: chartFont,
    titleMarginBottom: 8,
    bodySpacing: 6,
    displayColors: false,
    caretSize: 0
  };
}

function legendStyle(theme: ChartTheme) {
  return {
    position: "bottom" as const,
    align: "start" as const,
    labels: {
      color: theme.text,
      usePointStyle: true,
      pointStyle: "rectRounded" as const,
      boxWidth: 8,
      boxHeight: 8,
      padding: 20,
      font: { ...chartFont, size: 11 }
    }
  };
}

/** Exact values stay visible without requiring a pointer or a hover. */
function barValues(theme: ChartTheme, unit: "currency" | "hours" | "count"): Plugin<"bar"> {
  return {
    id: "dashboard-bar-values",
    afterDatasetsDraw(chart) {
      const { ctx, chartArea, scales } = chart;
      ctx.save();
      ctx.font = `500 12px ${chartFont.family}`;
      ctx.fillStyle = theme.foreground || theme.text;
      ctx.textBaseline = "middle";
      ctx.textAlign = "right";
      chart.data.labels?.forEach((_, index) => {
        const value = chart.data.datasets.reduce(
          (total, dataset, datasetIndex) => (chart.isDatasetVisible(datasetIndex) ? total + Number(dataset.data[index] || 0) : total),
          0
        );
        const label = unit === "currency" ? formatCurrency(value) : unit === "hours" ? formatHours(value) : String(value);
        ctx.fillText(label, chart.width - 4, scales.y.getPixelForValue(index), chart.width - chartArea.right - 12);
      });
      ctx.restore();
    }
  };
}

function baseOptions(theme: ChartTheme, horizontal: boolean, stacked = false, currency = false) {
  const valueAxis = {
    stacked,
    beginAtZero: true,
    border: { display: false },
    grid: { color: theme.grid, drawTicks: false, display: !horizontal },
    ticks: {
      color: theme.text,
      font: chartFont,
      padding: 12,
      maxTicksLimit: 5,
      callback: (value: string | number) => `${compactNumber.format(Number(value))}${currency ? " $" : ""}`
    }
  };
  const categoryAxis = {
    stacked,
    border: { display: false },
    grid: { display: false },
    ticks: {
      color: theme.text,
      font: chartFont,
      padding: 12,
      autoSkip: !horizontal,
      maxTicksLimit: 12,
      maxRotation: 0,
      minRotation: 0,
      callback(this: { getLabelForValue: (value: number) => string; chart?: { width: number } }, value: string | number) {
        const label = this.getLabelForValue(Number(value));
        if (horizontal && this.chart && this.chart.width < 420 && label.length > 12) {
          const words = label.split(" ");
          const first = words.shift() || "";
          return [truncateLabel(first, 12), truncateLabel(words.join(" "), 12)];
        }
        return horizontal ? truncateLabel(label) : label.replace(/\s+\d{4}$/, "");
      }
    }
  };
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: chartAnimation(theme),
    layout: { padding: { top: 8, right: horizontal ? 110 : 10, bottom: 4 } },
    indexAxis: horizontal ? ("y" as const) : ("x" as const),
    scales: horizontal ? { x: { ...valueAxis, display: false }, y: categoryAxis } : { x: categoryAxis, y: valueAxis }
  };
}

export function buildMonthlyRevenueConfig(analysis: DashboardAnalysis, theme: ChartTheme): ChartConfiguration<"line"> {
  return {
    type: "line",
    data: {
      labels: analysis.byMonth.map(m => m.label),
      datasets: [
        {
          label: "Revenus ($)",
          data: analysis.byMonth.map(m => m.revenue),
          borderColor: accent(theme),
          backgroundColor: (context: ScriptableContext<"line">) => {
            const { ctx, chartArea } = context.chart;
            if (!chartArea) return "transparent";
            const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
            gradient.addColorStop(0, theme.dark ? "rgba(103,184,196,0.24)" : "rgba(36,107,120,0.18)");
            gradient.addColorStop(1, "rgba(103,184,196,0)");
            return gradient;
          },
          fill: true,
          tension: 0.3,
          cubicInterpolationMode: "monotone",
          pointRadius: analysis.byMonth.length === 1 ? 4 : 0,
          pointHoverRadius: 5,
          pointHoverBackgroundColor: accent(theme),
          pointHoverBorderColor: theme.surface || "#171d21",
          pointHoverBorderWidth: 3,
          pointHitRadius: 12,
          borderWidth: 2.5
        }
      ]
    },
    options: {
      ...baseOptions(theme, false, false, true),
      // Reveal the actual trajectory from left to right on first mount. Updates use
      // normal interpolation in useChart, so changing a filter never redraws from zero.
      animation: { ...chartAnimation(theme), delay: 0 },
      animations: chartAnimation(theme).duration === 0 ? undefined : {
        x: {
          type: "number", duration: 0, from: NaN,
          delay: context => context.type === "data" ? context.dataIndex * (650 / Math.max(1, analysis.byMonth.length)) : 0
        },
        y: {
          type: "number", easing: "easeOutQuad", duration: 120,
          from: context => {
            if (context.type !== "data") return undefined;
            const previous = context.chart.getDatasetMeta(context.datasetIndex).data[context.dataIndex - 1];
            return previous ? previous.getProps(["y"], true).y : context.chart.scales.y.getPixelForValue(Number(context.raw) || 0);
          },
          delay: context => context.type === "data" ? context.dataIndex * (650 / Math.max(1, analysis.byMonth.length)) : 0
        }
      },
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: { ...tooltipStyle(theme), callbacks: { label: (ctx: TooltipItem<"line">) => formatCurrency(Number(ctx.raw) || 0) } }
      }
    }
  };
}

export function buildRevenueBarsConfig(analysis: DashboardAnalysis, theme: ChartTheme): ChartConfiguration<"bar"> {
  const config = buildGroupConfig(
    analysis.byMonth.map(month => ({ ...month, key: month.key })),
    "revenue",
    accent(theme),
    theme,
    undefined,
    analysis.byMonth.length
  );
  config.data.datasets[0].maxBarThickness = 16;
  return config;
}

export function buildBillingRingConfig(analysis: DashboardAnalysis, theme: ChartTheme): ChartConfiguration<"doughnut"> {
  const hours = analysis.totals.hoursByStatus;
  return {
    type: "doughnut",
    data: {
      labels: ["Heures facturées", "Heures à facturer", "Heures sans frais"],
      datasets: [
        {
          data: [hours.billed, hours.to_bill, hours.not_billed],
          backgroundColor: [CHART_COLORS.billed, CHART_COLORS.toBill, CHART_COLORS.notBilled],
          borderWidth: 0,
          borderRadius: 3,
          spacing: 4,
          hoverOffset: 4
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "82%",
      layout: { padding: 8 },
      animation: { ...chartAnimation(theme), delay: 0, animateRotate: true, animateScale: false },
      plugins: {
        legend: { display: false },
        tooltip: { ...tooltipStyle(theme), callbacks: { label: (ctx: TooltipItem<"doughnut">) => formatHours(Number(ctx.raw) || 0) } }
      }
    }
  };
}

export function buildMonthlyHoursByStatusConfig(analysis: DashboardAnalysis, theme: ChartTheme): ChartConfiguration<"bar"> {
  const months = analysis.byMonth;
  return {
    type: "bar",
    data: {
      labels: months.map(m => m.label),
      datasets: [
        {
          label: BILLING_STATUS_LABELS.billed,
          data: months.map(m => m.hoursByStatus.billed),
          backgroundColor: CHART_COLORS.billed,
          maxBarThickness: 24,
          borderRadius: 4
        },
        {
          label: BILLING_STATUS_LABELS.to_bill,
          data: months.map(m => m.hoursByStatus.to_bill),
          backgroundColor: CHART_COLORS.toBill,
          maxBarThickness: 24,
          borderRadius: 4
        },
        {
          label: BILLING_STATUS_LABELS.not_billed,
          data: months.map(m => m.hoursByStatus.not_billed),
          backgroundColor: CHART_COLORS.notBilled,
          maxBarThickness: 24,
          borderRadius: 4
        }
      ]
    },
    options: {
      ...baseOptions(theme, false, true),
      plugins: {
        legend: legendStyle(theme),
        tooltip: {
          ...tooltipStyle(theme),
          callbacks: { label: (ctx: TooltipItem<"bar">) => `${ctx.dataset.label} : ${formatHours(Number(ctx.raw) || 0)}` }
        }
      }
    }
  };
}

export function buildRoomHoursConfig(analysis: DashboardAnalysis, theme: ChartTheme): ChartConfiguration<"bar"> {
  const rows = analysis.byRoom.slice(0, 15);
  return {
    type: "bar",
    data: {
      labels: rows.map(r => r.label),
      datasets: [
        {
          label: "Jour",
          data: rows.map(r => r.dayHours),
          backgroundColor: accent(theme),
          maxBarThickness: 18,
          borderRadius: 5,
          borderSkipped: false
        },
        {
          label: "Soir",
          data: rows.map(r => r.eveningHours),
          backgroundColor: CHART_COLORS.evening,
          maxBarThickness: 18,
          borderRadius: 5,
          borderSkipped: false
        }
      ]
    },
    plugins: [barValues(theme, "hours")],
    options: {
      ...baseOptions(theme, true, true),
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: legendStyle(theme),
        tooltip: {
          ...tooltipStyle(theme),
          callbacks: { label: (ctx: TooltipItem<"bar">) => `${ctx.dataset.label} : ${formatHours(Number(ctx.raw) || 0)}` }
        }
      }
    }
  };
}

/** Horizontal bars of one metric over a group breakdown (departments, client categories). */
export function buildGroupConfig(
  rows: GroupRow[],
  metric: "revenue" | "count",
  color: string,
  theme: ChartTheme,
  onSelect?: (key: string) => void,
  limit = 15
): ChartConfiguration<"bar"> {
  const visible = rows.slice(0, limit);
  return {
    type: "bar",
    data: {
      labels: visible.map(r => r.label),
      datasets: [
        {
          label: metric === "revenue" ? "Revenus ($)" : "Activités",
          data: visible.map(r => (metric === "revenue" ? r.revenue : r.count)),
          backgroundColor: color === CHART_COLORS.department || color === CHART_COLORS.category ? accent(theme) : color,
          maxBarThickness: 18,
          borderRadius: 5,
          borderSkipped: false
        }
      ]
    },
    plugins: [barValues(theme, metric === "revenue" ? "currency" : "count")],
    options: {
      ...baseOptions(theme, true),
      onClick: (_event, elements) => {
        if (onSelect && elements.length > 0) onSelect(visible[elements[0].index].key);
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          ...tooltipStyle(theme),
          callbacks: {
            label: (ctx: TooltipItem<"bar">) => {
              const row = visible[ctx.dataIndex];
              return [
                `${row.count} activité${row.count > 1 ? "s" : ""}`,
                `Revenus : ${formatCurrency(row.revenue)}`,
                `Heures : ${formatHours(row.hours)}`
              ];
            }
          }
        }
      }
    }
  };
}

export function buildAccountsConfig(
  analysis: DashboardAnalysis,
  theme: ChartTheme,
  accountLabel: (code: string) => string
): ChartConfiguration<"bar"> {
  const rows = analysis.byAccount.slice(0, 10);
  return {
    type: "bar",
    data: {
      labels: rows.map(r => accountLabel(r.code)),
      datasets: [
        {
          label: "Revenus ($)",
          data: rows.map(r => r.amount),
          backgroundColor: accent(theme),
          maxBarThickness: 18,
          borderRadius: 5,
          borderSkipped: false
        }
      ]
    },
    plugins: [barValues(theme, "currency")],
    options: {
      ...baseOptions(theme, true),
      plugins: {
        legend: { display: false },
        tooltip: { ...tooltipStyle(theme), callbacks: { label: (ctx: TooltipItem<"bar">) => formatCurrency(Number(ctx.raw) || 0) } }
      }
    }
  };
}
