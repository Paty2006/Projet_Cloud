/**
 * dashboard-analytics.ts - Filters + aggregations behind the management dashboard: by month,
 * department, client category, room, GL account, day/evening, billing status. Pure (no DOM, no
 * React), so it's unit-tested directly and reused by the dashboard's "export this view" button.
 *
 * Unit of analysis: an activity is reported under its start date (same rule as the rest of the
 * app: quarters, Excel export). Hours come from its reservations' time slots; the room and
 * day/evening filters apply at the slot level (an activity is kept when at least one of its slots
 * matches, and only matching slots count towards hours). Revenue is always the activity's total.
 */
import { getFiscalYear, getQuarterNumber } from "../state/date-helpers.ts";
import { getRoomsTariffTotal } from "../utils/activity-helpers.ts";
import {
  DEFAULT_EVENING_START,
  type BillingStatus,
  getActivityRevenue,
  getBillingStatus,
  getClientCategory,
  getActivityMonth,
  getActivityHours,
  formatMonthLabel
} from "./activity-analytics.ts";

export type PeriodMode = "quarters" | "month" | "custom";
export type TimeOfDay = "all" | "day" | "evening";

export interface DashboardFilters {
  periodMode: PeriodMode;
  /** "quarters" mode: the app's active fiscal year and quarters (PeriodSelector). */
  fiscalYear: string;
  quarters: number[];
  /** "month" mode: YYYY-MM. */
  month: string;
  /** "custom" mode: inclusive YYYY-MM-DD bounds, either may be empty. */
  startDate: string;
  endDate: string;
  timeOfDay: TimeOfDay;
  eveningStart: string;
  department: string;
  clientType: string;
  clientCategory: string;
  room: string;
}

/** Department value standing for "no department" (external clients never have one). */
export const NO_DEPARTMENT = "__none__";
export const NO_DEPARTMENT_LABEL = "Aucun (clients externes)";

export function getDefaultDashboardFilters(fiscalYear: string, quarters: number[]): DashboardFilters {
  return {
    periodMode: "quarters",
    fiscalYear,
    quarters,
    month: "",
    startDate: "",
    endDate: "",
    timeOfDay: "all",
    eveningStart: DEFAULT_EVENING_START,
    department: "",
    clientType: "",
    clientCategory: "",
    room: ""
  };
}

export interface HoursByStatus {
  billed: number;
  to_bill: number;
  not_billed: number;
}

export interface AnalyzedActivity {
  act: any;
  month: string;
  revenue: number;
  status: BillingStatus;
  category: string;
  department: string;
  hours: number;
  dayHours: number;
  eveningHours: number;
  hoursByRoom: Record<string, { day: number; evening: number }>;
}

export interface GroupRow {
  key: string;
  label: string;
  count: number;
  revenue: number;
  hours: number;
}

export interface MonthRow extends GroupRow {
  dayHours: number;
  eveningHours: number;
  hoursByStatus: HoursByStatus;
}

export interface RoomRow {
  label: string;
  count: number;
  dayHours: number;
  eveningHours: number;
}

export interface DashboardAnalysis {
  items: AnalyzedActivity[];
  totals: {
    count: number;
    revenue: number;
    internalValue: number;
    hours: number;
    dayHours: number;
    eveningHours: number;
    hoursByStatus: HoursByStatus;
    countByStatus: HoursByStatus;
  };
  byMonth: MonthRow[];
  byDepartment: GroupRow[];
  byCategory: GroupRow[];
  byRoom: RoomRow[];
  byAccount: { code: string; amount: number }[];
}

export interface FilterOptions {
  months: string[];
  departments: string[];
  categories: string[];
  rooms: string[];
}

function isReportable(act: any): boolean {
  return !act.deleted && typeof act.name === "string" && act.name.trim() !== "" && !!act.date_start;
}

/** Months of a fiscal year ("2025-2026" → 2025-07 … 2026-06), limited to the given quarters. */
export function getFiscalYearMonths(fiscalYear: string, quarters: number[] = [1, 2, 3, 4]): string[] {
  const startYear = parseInt(fiscalYear.split("-")[0], 10);
  if (isNaN(startYear)) return [];
  const months: string[] = [];
  for (let i = 0; i < 12; i++) {
    const m = ((6 + i) % 12) + 1; // Jul..Jun
    const y = m >= 7 ? startYear : startYear + 1;
    const quarter = Math.floor(i / 3) + 1;
    if (quarters.includes(quarter)) months.push(`${y}-${String(m).padStart(2, "0")}`);
  }
  return months;
}

function matchesPeriod(act: any, f: DashboardFilters): boolean {
  const date: string = act.date_start;
  if (f.periodMode === "month") return !!f.month && date.startsWith(f.month);
  if (f.periodMode === "custom") {
    if (f.startDate && date < f.startDate) return false;
    if (f.endDate && date > f.endDate) return false;
    return true;
  }
  const quarter = getQuarterNumber(date);
  return getFiscalYear(date) === f.fiscalYear && quarter !== null && f.quarters.includes(quarter);
}

function departmentKey(act: any): string {
  return act.department ? act.department : NO_DEPARTMENT;
}

/** Choices for the dashboard's filter dropdowns, from the data actually present. */
export function getDashboardFilterOptions(activities: any[], rooms: any[], configuredDepartments: string[] = []): FilterOptions {
  const months = new Set<string>();
  const departments = new Set<string>(configuredDepartments.filter(Boolean));
  const categories = new Set<string>();
  activities.filter(isReportable).forEach(act => {
    const month = getActivityMonth(act);
    if (month) months.add(month);
    if (act.department) departments.add(act.department);
    categories.add(getClientCategory(act, rooms));
  });
  return {
    months: [...months].sort().reverse(),
    departments: [...departments].sort((a, b) => a.localeCompare(b, "fr")),
    categories: [...categories].sort((a, b) => a.localeCompare(b, "fr")),
    rooms: rooms.map(r => r.name).filter(Boolean)
  };
}

function emptyStatus(): HoursByStatus {
  return { billed: 0, to_bill: 0, not_billed: 0 };
}

function addToGroup(map: Map<string, GroupRow>, key: string, label: string, item: AnalyzedActivity): void {
  const row = map.get(key) || { key, label, count: 0, revenue: 0, hours: 0 };
  row.count += 1;
  row.revenue += item.revenue;
  row.hours += item.hours;
  map.set(key, row);
}

const byRevenueThenHours = (a: GroupRow, b: GroupRow) => b.revenue - a.revenue || b.hours - a.hours || a.label.localeCompare(b.label, "fr");

export function analyzeDashboard(activities: any[], filters: DashboardFilters, rooms: any[]): DashboardAnalysis {
  const slotFilter = { room: filters.room, timeOfDay: filters.timeOfDay, eveningStart: filters.eveningStart };
  const slotFiltered = !!filters.room || filters.timeOfDay !== "all";

  const items: AnalyzedActivity[] = [];
  for (const act of activities) {
    if (!isReportable(act) || !matchesPeriod(act, filters)) continue;
    if (filters.department && departmentKey(act) !== filters.department) continue;
    if (filters.clientType && act.client_type !== filters.clientType) continue;
    const category = getClientCategory(act, rooms);
    if (filters.clientCategory && category !== filters.clientCategory) continue;
    const hours = getActivityHours(act, slotFilter);
    if (slotFiltered && !hours.matched) continue;
    items.push({
      act,
      month: getActivityMonth(act),
      revenue: getActivityRevenue(act),
      status: getBillingStatus(act),
      category,
      department: departmentKey(act),
      hours: hours.total,
      dayHours: hours.day,
      eveningHours: hours.evening,
      hoursByRoom: hours.byRoom
    });
  }

  const totals = {
    count: items.length,
    revenue: 0,
    internalValue: 0,
    hours: 0,
    dayHours: 0,
    eveningHours: 0,
    hoursByStatus: emptyStatus(),
    countByStatus: emptyStatus()
  };

  // Every month of the selected range appears (even with no activity) so the trend reads
  // correctly; custom ranges only list months that have data.
  const monthMap = new Map<string, MonthRow>();
  const baseMonths =
    filters.periodMode === "quarters"
      ? getFiscalYearMonths(filters.fiscalYear, filters.quarters)
      : filters.periodMode === "month" && filters.month
        ? [filters.month]
        : [];
  baseMonths.forEach(m =>
    monthMap.set(m, {
      key: m,
      label: formatMonthLabel(m),
      count: 0,
      revenue: 0,
      hours: 0,
      dayHours: 0,
      eveningHours: 0,
      hoursByStatus: emptyStatus()
    })
  );

  const deptMap = new Map<string, GroupRow>();
  const categoryMap = new Map<string, GroupRow>();
  const roomMap = new Map<string, RoomRow>();
  const accountMap = new Map<string, number>();

  for (const item of items) {
    totals.revenue += item.revenue;
    totals.hours += item.hours;
    totals.dayHours += item.dayHours;
    totals.eveningHours += item.eveningHours;
    totals.hoursByStatus[item.status] += item.hours;
    totals.countByStatus[item.status] += 1;
    if (item.act.client_type === "interne") totals.internalValue += getRoomsTariffTotal(item.act);

    const month =
      monthMap.get(item.month) ||
      ({
        key: item.month,
        label: formatMonthLabel(item.month),
        count: 0,
        revenue: 0,
        hours: 0,
        dayHours: 0,
        eveningHours: 0,
        hoursByStatus: emptyStatus()
      } as MonthRow);
    month.count += 1;
    month.revenue += item.revenue;
    month.hours += item.hours;
    month.dayHours += item.dayHours;
    month.eveningHours += item.eveningHours;
    month.hoursByStatus[item.status] += item.hours;
    monthMap.set(item.month, month);

    addToGroup(deptMap, item.department, item.department === NO_DEPARTMENT ? NO_DEPARTMENT_LABEL : item.department, item);
    addToGroup(categoryMap, item.category, item.category, item);

    for (const [label, h] of Object.entries(item.hoursByRoom)) {
      const row = roomMap.get(label) || { label, count: 0, dayHours: 0, eveningHours: 0 };
      row.count += 1;
      row.dayHours += h.day;
      row.eveningHours += h.evening;
      roomMap.set(label, row);
    }

    // Same sources as the "Grand Livre local" report: billing lines + bar revenue lines.
    [...(item.act.distributions || []), ...(item.act.bar_revenue_lines || [])].forEach((d: any) => {
      const amount = Number(d.amount) || 0;
      if (d.account_code && amount > 0) accountMap.set(d.account_code, (accountMap.get(d.account_code) || 0) + amount);
    });
  }

  return {
    items,
    totals,
    byMonth: [...monthMap.values()].sort((a, b) => a.key.localeCompare(b.key)),
    byDepartment: [...deptMap.values()].sort(byRevenueThenHours),
    byCategory: [...categoryMap.values()].sort(byRevenueThenHours),
    byRoom: [...roomMap.values()].sort((a, b) => b.dayHours + b.eveningHours - (a.dayHours + a.eveningHours)),
    byAccount: [...accountMap.entries()].map(([code, amount]) => ({ code, amount })).sort((a, b) => b.amount - a.amount)
  };
}

/** One-line, human-readable summary of the active filters (export header, chart subtitles). */
export function describeDashboardFilters(f: DashboardFilters): string {
  const parts: string[] = [];
  if (f.periodMode === "month") parts.push(f.month ? `Mois : ${formatMonthLabel(f.month)}` : "Mois : (aucun)");
  else if (f.periodMode === "custom") parts.push(`Du ${f.startDate || "début"} au ${f.endDate || "aujourd'hui"}`);
  else
    parts.push(
      `Année ${f.fiscalYear}, trimestre(s) ${
        [...f.quarters]
          .sort()
          .map(q => `T${q}`)
          .join(", ") || "aucun"
      }`
    );
  if (f.timeOfDay === "day") parts.push(`Jour (début avant ${f.eveningStart})`);
  if (f.timeOfDay === "evening") parts.push(`Soir (début à ${f.eveningStart} ou après)`);
  if (f.department) parts.push(`Département : ${f.department === NO_DEPARTMENT ? NO_DEPARTMENT_LABEL : f.department}`);
  if (f.clientType) parts.push(`Client ${f.clientType}`);
  if (f.clientCategory) parts.push(`Catégorie : ${f.clientCategory}`);
  if (f.room) parts.push(`Salle : ${f.room}`);
  return parts.join(" · ");
}
