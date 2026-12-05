/**
 * dashboard-charts.ts - Chart.js configurations for the management dashboard, built from a
 * DashboardAnalysis (services/dashboard-analytics.ts). Category breakdowns use horizontal bars
 * (indexAxis: "y"), as the client asked: long labels (departments, GL accounts, client
 * categories) stay readable instead of being rotated or truncated under a vertical bar.
 */
import type { ChartConfiguration, TooltipItem } from "chart.js";
import type { DashboardAnalysis, GroupRow } from "../../services/dashboard-analytics.ts";
import { BILLING_STATUS_LABELS } from "../../services/activity-analytics.ts";
import { formatCurrency } from "../../utils/format.ts";

export interface ChartTheme {
  text: string;
  grid: string;
}

export const CHART_COLORS = {
  revenue: "#3b82f6",
  billed: "#10b981",
  toBill: "#f59e0b",
  notBilled: "#94a3b8",
  day: "#38bdf8",
  evening: "#6366f1",
  category: "#8b5cf6",
  department: "#14b8a6"
};

/** Height (px) for a horizontal bar chart so each bar keeps a readable thickness. */
export function horizontalChartHeight(rows: number): number {
  return Math.max(180, Math.min(rows, 15) * 34 + 60);
}

function formatHours(value: number): string {
  return `${value.toLocaleString("fr-CA", { maximumFractionDigits: 1 })} h`;
}

const MAX_LABEL_LENGTH = 26;

export function truncateLabel(label: string, max: number = MAX_LABEL_LENGTH): string {
  return label.length > max ? `${label.slice(0, max - 1).trimEnd()}…` : label;
}

function baseOptions(theme: ChartTheme, horizontal: boolean, stacked = false) {
  const valueAxis = { stacked, beginAtZero: true, grid: { color: theme.grid }, ticks: { color: theme.text } };
  const categoryAxis = {
    stacked,
    grid: { display: false },
    ticks: {
      color: theme.text,
      autoSkip: false,
      // Long names (rooms, GL accounts) are shortened from the end so they stay distinguishable
      // on a phone; the tooltip still shows the full name.
      callback(this: { getLabelForValue: (value: number) => string }, value: string | number) {
        return truncateLabel(this.getLabelForValue(Number(value)));
      }
    }
  };
  return {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: horizontal ? ("y" as const) : ("x" as const),
    scales: horizontal ? { x: valueAxis, y: categoryAxis } : { x: categoryAxis, y: valueAxis }
  };
}

export function buildMonthlyRevenueConfig(analysis: DashboardAnalysis, theme: ChartTheme): ChartConfiguration<"bar"> {
  return {
    type: "bar",
    data: {
      labels: analysis.byMonth.map(m => m.label),
      datasets: [
        {
          label: "Revenus ($)",
          data: analysis.byMonth.map(m => m.revenue),
          backgroundColor: CHART_COLORS.revenue,
          borderRadius: 4
        }
      ]
    },
    options: {
      ...baseOptions(theme, false),
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (ctx: TooltipItem<"bar">) => formatCurrency(Number(ctx.raw) || 0) } }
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
        { label: BILLING_STATUS_LABELS.billed, data: months.map(m => m.hoursByStatus.billed), backgroundColor: CHART_COLORS.billed },
        { label: BILLING_STATUS_LABELS.to_bill, data: months.map(m => m.hoursByStatus.to_bill), backgroundColor: CHART_COLORS.toBill },
        {
          label: BILLING_STATUS_LABELS.not_billed,
          data: months.map(m => m.hoursByStatus.not_billed),
          backgroundColor: CHART_COLORS.notBilled
        }
      ]
    },
    options: {
      ...baseOptions(theme, false, true),
      plugins: {
        legend: { position: "bottom", labels: { color: theme.text, boxWidth: 12 } },
        tooltip: { callbacks: { label: (ctx: TooltipItem<"bar">) => `${ctx.dataset.label} : ${formatHours(Number(ctx.raw) || 0)}` } }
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
        { label: "Jour", data: rows.map(r => r.dayHours), backgroundColor: CHART_COLORS.day, borderRadius: 3 },
        { label: "Soir", data: rows.map(r => r.eveningHours), backgroundColor: CHART_COLORS.evening, borderRadius: 3 }
      ]
    },
    options: {
      ...baseOptions(theme, true, true),
      plugins: {
        legend: { position: "bottom", labels: { color: theme.text, boxWidth: 12 } },
        tooltip: { callbacks: { label: (ctx: TooltipItem<"bar">) => `${ctx.dataset.label} : ${formatHours(Number(ctx.raw) || 0)}` } }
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
  onSelect?: (key: string) => void
): ChartConfiguration<"bar"> {
  const visible = rows.slice(0, 15);
  return {
    type: "bar",
    data: {
      labels: visible.map(r => r.label),
      datasets: [
        {
          label: metric === "revenue" ? "Revenus ($)" : "Activités",
          data: visible.map(r => (metric === "revenue" ? r.revenue : r.count)),
          backgroundColor: color,
          borderRadius: 3
        }
      ]
    },
    options: {
      ...baseOptions(theme, true),
      onClick: (_event, elements) => {
        if (onSelect && elements.length > 0) onSelect(visible[elements[0].index].key);
      },
      plugins: {
        legend: { display: false },
        tooltip: {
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
      datasets: [{ label: "Revenus ($)", data: rows.map(r => r.amount), backgroundColor: CHART_COLORS.category, borderRadius: 3 }]
    },
    options: {
      ...baseOptions(theme, true),
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (ctx: TooltipItem<"bar">) => formatCurrency(Number(ctx.raw) || 0) } }
      }
    }
  };
}
