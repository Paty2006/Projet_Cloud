import { SlidingSegments } from "./layout/SlidingSegments.tsx";
import { useChart } from "./dashboard/use-chart.ts";
import { useDashboardMotion } from "./dashboard/use-dashboard-motion.ts";
import { resetPageScroll } from "./layout/page-scroll.ts";
/**
 * dashboard-view.tsx - The management dashboard: filters (period / month / custom dates, day vs
 * evening, department, client type and category, room), KPI cards, Chart.js visualizations and a
 * grouped table, plus the existing per-job / per-employee hours sections.
 *
 * All figures come from services/dashboard-analytics.ts (pure, unit-tested); this file only
 * holds the filter state and the rendering. Category breakdowns are horizontal bar charts (see
 * components/dashboard/dashboard-charts.ts), as the client asked.
 *
 * Shared state changes re-render this component. Charts preserve their plotted
 * elements between filter changes, so values transition from their current positions.
 *
 * Chart.js is imported from "chart.js/auto" (the auto-registering build), bundled by Vite like
 * every other third-party library.
 */
import { useRef, useState } from "react";
import { useAppState, getSelectedYear, getSelectedQuarters } from "../state/state.ts";
import { getActivities } from "../state/activities-repository.ts";
import { canAccessView, getCurrentUserRole } from "../state/permissions.ts";
import { formatCurrency, showToast } from "../utils/utils.ts";
import { isCloudMode } from "../state/cloud-store.ts";
import { computeDashboardStats, computeEmployeeStats, computeJobsYearlyHours } from "../dashboard.ts";
import { formatMonthLabel } from "../services/activity-analytics.ts";
import { reconciliationState } from "../services/reconciliation.ts";
import {
  type DashboardFilters,
  analyzeDashboard,
  getDashboardFilterOptions,
  getDefaultDashboardFilters,
  describeDashboardFilters
} from "../services/dashboard-analytics.ts";
import { exportDashboardView } from "../services/dashboard-export.ts";
import { DashboardFilterBar } from "./dashboard/DashboardFilterBar.tsx";
import {
  type ChartTheme,
  CHART_COLORS,
  horizontalChartHeight,
  buildMonthlyRevenueConfig,
  buildRevenueBarsConfig,
  buildBillingRingConfig,
  buildMonthlyHoursByStatusConfig,
  buildRoomHoursConfig,
  buildGroupConfig,
  buildAccountsConfig
} from "./dashboard/dashboard-charts.ts";

// Filters other than the fiscal year/quarters (which always follow the app-wide PeriodSelector)
// are remembered on this device between visits.
const FILTERS_STORAGE_KEY = "outil_marie_dashboard_filters";
type StoredFilters = Omit<DashboardFilters, "fiscalYear" | "quarters">;

function loadStoredFilters(): Partial<StoredFilters> {
  try {
    const raw = localStorage.getItem(FILTERS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveStoredFilters(filters: StoredFilters): void {
  try {
    localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(filters));
  } catch {
    // Storage unavailable: filters just aren't remembered.
  }
}

function countActiveFilters(f: DashboardFilters): number {
  return [f.periodMode !== "quarters", f.timeOfDay !== "all", !!f.department, !!f.clientType, !!f.clientCategory, !!f.room].filter(Boolean)
    .length;
}

function formatHours(value: number): string {
  return `${value.toLocaleString("fr-CA", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} h`;
}

type GroupBy = "month" | "department" | "category" | "room";

export function DashboardView({ onSelectView }: { onSelectView?: (view: string) => void } = {}) {
  const [section, setSection] = useState<"summary" | "analysis" | "staff">("summary");
  useDashboardMotion(section);
  const [revenueStyle, setRevenueStyle] = useState<"line" | "bar">("bar");
  const [exporting, setExporting] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const state = useAppState();
  const rooms = state.settings.rooms || [];
  const accounts = state.settings.accounts || [];
  const salaries = state.settings.salaries || [];
  const isDark = state.settings.theme === "dark";
  const theme: ChartTheme = {
    dark: isDark,
    grid: isDark ? "rgba(173,182,189,0.09)" : "rgba(83,98,109,0.10)",
    text: isDark ? "#adb6bd" : "#53626d",
    foreground: isDark ? "#edf1f3" : "#1d2c36",
    surface: isDark ? "#171d21" : "#ffffff",
    accent: isDark ? "#67b8c4" : "#246b78"
  };

  const [storedFilters, setStoredFilters] = useState<Partial<StoredFilters>>(() => loadStoredFilters());
  const filters: DashboardFilters = {
    ...getDefaultDashboardFilters(state.selected_year, state.selected_quarters || [1, 2, 3, 4]),
    ...storedFilters,
    fiscalYear: state.selected_year,
    quarters: state.selected_quarters || [1, 2, 3, 4]
  };
  const updateFilters = (patch: Partial<DashboardFilters>) => {
    const { fiscalYear: _fy, quarters: _q, ...rest } = { ...filters, ...patch };
    setStoredFilters(rest);
    saveStoredFilters(rest);
  };
  const resetFilters = () => {
    const { fiscalYear: _fy, quarters: _q, ...defaults } = getDefaultDashboardFilters(filters.fiscalYear, filters.quarters);
    const next = { ...defaults, eveningStart: filters.eveningStart };
    setStoredFilters(next);
    saveStoredFilters(next);
  };

  const filterOptions = getDashboardFilterOptions(
    state.activities,
    rooms,
    (state.settings.departments || []).map((d: any) => (typeof d === "string" ? d : d?.name || "")).filter(Boolean)
  );
  const analysis = analyzeDashboard(state.activities, filters, rooms);
  const reconciliationRate = computeDashboardStats(
    state.activities,
    state.selected_year,
    state.selected_quarters,
    reconciliationState.results
  ).reconciliationRate;
  const jobYearlyStats = computeJobsYearlyHours(state.activities, state.selected_year, salaries);
  const totals = analysis.totals;
  const filterSummary = describeDashboardFilters(filters);
  const accountLabel = (code: string) => {
    const description = accounts.find((a: any) => a.code === code)?.description;
    return description ? `${code} – ${description}` : code;
  };

  const [groupBy, setGroupBy] = useState<GroupBy>("department");
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(() => {
    return salaries.length > 0 ? salaries[0].id : "";
  });

  const billingRingRef = useRef<HTMLCanvasElement>(null);
  const overviewCategoriesRef = useRef<HTMLCanvasElement>(null);
  const overviewDepartmentsRef = useRef<HTMLCanvasElement>(null);
  const monthlyRevenueRef = useRef<HTMLCanvasElement>(null);
  const monthlyHoursRef = useRef<HTMLCanvasElement>(null);
  const roomsRef = useRef<HTMLCanvasElement>(null);
  const departmentsRef = useRef<HTMLCanvasElement>(null);
  const categoriesRef = useRef<HTMLCanvasElement>(null);
  const accountsRef = useRef<HTMLCanvasElement>(null);

  useChart(monthlyRevenueRef, () =>
    revenueStyle === "line" ? buildMonthlyRevenueConfig(analysis, theme) : buildRevenueBarsConfig(analysis, theme)
  );
  useChart(billingRingRef, () => buildBillingRingConfig(analysis, theme));
  useChart(overviewCategoriesRef, () =>
    buildGroupConfig(analysis.byCategory.slice(0, 5), "count", CHART_COLORS.category, theme, key => updateFilters({ clientCategory: key }))
  );
  useChart(overviewDepartmentsRef, () =>
    buildGroupConfig(analysis.byDepartment.slice(0, 5), "revenue", CHART_COLORS.department, theme, key =>
      updateFilters({ department: key })
    )
  );
  useChart(monthlyHoursRef, () => buildMonthlyHoursByStatusConfig(analysis, theme));
  useChart(roomsRef, () => buildRoomHoursConfig(analysis, theme));
  useChart(departmentsRef, () =>
    buildGroupConfig(analysis.byDepartment, "revenue", CHART_COLORS.department, theme, key => updateFilters({ department: key }))
  );
  useChart(categoriesRef, () =>
    buildGroupConfig(analysis.byCategory, "count", CHART_COLORS.category, theme, key => updateFilters({ clientCategory: key }))
  );
  useChart(accountsRef, () => buildAccountsConfig(analysis, theme, accountLabel));

  const empStats = selectedEmployeeId
    ? computeEmployeeStats(selectedEmployeeId, getActivities(), getSelectedYear(), getSelectedQuarters(), salaries)
    : null;

  // Grouped table: same figures as the charts, readable without them (screen readers, phones) and
  // clickable to drill into one group.
  const groupRows =
    groupBy === "month"
      ? analysis.byMonth.map(m => ({ key: m.key, label: m.label, count: m.count, hours: m.hours, revenue: m.revenue }))
      : groupBy === "department"
        ? analysis.byDepartment
        : groupBy === "category"
          ? analysis.byCategory
          : analysis.byRoom.map(r => ({ key: r.label, label: r.label, count: r.count, hours: r.dayHours + r.eveningHours, revenue: NaN }));
  const drillInto = (key: string) => {
    if (groupBy === "month") updateFilters({ periodMode: "month", month: key });
    else if (groupBy === "department") updateFilters({ department: key });
    else if (groupBy === "category") updateFilters({ clientCategory: key });
    else if (rooms.some((r: any) => r.name === key)) updateFilters({ room: key });
  };
  const groupLabels: Record<GroupBy, string> = { month: "Mois", department: "Département", category: "Catégorie de client", room: "Salle" };

  const emptyNotice = totals.count === 0 ? <p className="dashboard-empty">Aucune activité ne correspond à ces filtres.</p> : null;

  return (
    <>
      <SlidingSegments className="dashboard-navigation" role="group" aria-label="Contenu du tableau de bord">
        {(
          [
            ["summary", "Vue d’ensemble"],
            ["analysis", "Analyses"],
            ["staff", "Main-d’œuvre"]
          ] as const
        ).map(([id, label]) => (
          <button
            type="button"
            key={id}
            aria-pressed={section === id}
            aria-controls={`dashboard-${id}`}
            onClick={e => {
              setSection(id);
              const viewport = e.currentTarget.closest(".view-container");
              resetPageScroll(viewport);
            }}
          >
            {label}
          </button>
        ))}
      </SlidingSegments>
      <div className="dashboard-controls" hidden={section === "staff"}>
        <div className="dashboard-filter-heading">
          <label className="dashboard-quick-period">
            <span className="sr-only">Période du dashboard</span>
            <select
              aria-label="Période du dashboard"
              className="form-input"
              value={filters.periodMode === "month" ? filters.month : filters.periodMode}
              onChange={e => {
                const value = e.target.value;
                if (value === "custom") {
                  updateFilters({ periodMode: "custom" });
                  setFiltersOpen(true);
                } else if (value === "quarters") updateFilters({ periodMode: "quarters" });
                else updateFilters({ periodMode: "month", month: value });
              }}
            >
              <option value="quarters">Trimestres sélectionnés</option>
              <optgroup label="Par mois">
                {filterOptions.months.map(month => (
                  <option key={month} value={month}>
                    {formatMonthLabel(month)}
                  </option>
                ))}
              </optgroup>
              <option value="custom">Dates personnalisées</option>
            </select>
          </label>
          <SlidingSegments className="chart-style-switch" role="group" aria-label="Moment des activités">
            {(
              [
                ["all", "Jour et soir"],
                ["day", "Jour"],
                ["evening", "Soir"]
              ] as const
            ).map(([value, label]) => (
              <button
                type="button"
                key={value}
                aria-pressed={filters.timeOfDay === value}
                onClick={() => updateFilters({ timeOfDay: value })}
              >
                {label}
              </button>
            ))}
          </SlidingSegments>
          <span className="dashboard-period-label dashboard-summary-text">{filterSummary}</span>
          <button
            type="button"
            className="btn btn-secondary"
            aria-expanded={filtersOpen}
            aria-controls="dashboard-filter-panel"
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <path d="M4 7h16M4 17h16M9 4v6M15 14v6" />
            </svg>
            Filtres{countActiveFilters(filters) > 0 ? ` (${countActiveFilters(filters)})` : ""}
            <span aria-hidden="true">{filtersOpen ? "−" : "+"}</span>
          </button>
        </div>
        <div id="dashboard-filter-panel" hidden={!filtersOpen}>
          <DashboardFilterBar
            filters={filters}
            options={filterOptions}
            onChange={updateFilters}
            onReset={resetFilters}
            activeCount={countActiveFilters(filters)}
          />
        </div>

        <div className="dashboard-summary-bar">
          <button
            type="button"
            className="btn btn-secondary dashboard-export-btn"
            onClick={async () => {
              if (exporting) return;
              setExporting(true);
              try {
                await exportDashboardView(analysis, filters, accountLabel);
              } finally {
                setExporting(false);
              }
            }}
            disabled={totals.count === 0 || exporting}
            aria-busy={exporting}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path fill="currentColor" d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z" />
            </svg>
            {exporting && <span className="button-spinner" aria-hidden="true" />}
            {exporting ? "Export en cours…" : "Exporter cette vue (Excel)"}
          </button>
        </div>
      </div>

      <section
        className="dashboard-empty-state"
        hidden={totals.count > 0 || section === "staff"}
        aria-label="Aucune donnée pour cette sélection"
      >
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
          <path d="M4 4h16v16H4zM8 16v-4m4 4V8m4 8v-6" />
        </svg>
        <h2>Aucune activité dans cette sélection</h2>
        <p>
          {countActiveFilters(filters) > 0
            ? "Les filtres actuels ne correspondent à aucune activité. Retirez-les ou choisissez une autre période."
            : "Choisissez une autre période ou ajoutez une activité pour commencer à suivre les revenus et les heures."}
        </p>
        <div className="empty-state-actions">
          {import.meta.env?.DEV && !isCloudMode() && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={loadingSample}
              aria-busy={loadingSample}
              onClick={async () => {
                setLoadingSample(true);
                try {
                  const { loadSampleData } = await import("../dev/sample-data.ts");
                  await loadSampleData();
                  resetFilters();
                  showToast("Les activités fictives sont enregistrées dans ce site.", "success");
                } catch {
                  showToast("Impossible d’ajouter les données fictives. Les données existantes sont conservées.", "error");
                } finally {
                  setLoadingSample(false);
                }
              }}
            >
              {loadingSample && <span className="button-spinner" aria-hidden="true" />}
              Charger des données fictives
            </button>
          )}
          {countActiveFilters(filters) > 0 && (
            <button type="button" className="btn btn-secondary" onClick={resetFilters}>
              Effacer les filtres
            </button>
          )}
          {onSelectView && canAccessView("activities", getCurrentUserRole()) && (
            <button type="button" className="btn btn-secondary" onClick={() => onSelectView("activities")}>
              Voir les activités
            </button>
          )}
        </div>
      </section>
      <section id="dashboard-summary" hidden={section !== "summary" || totals.count === 0} aria-label="Synthèse de la période">
        <div className="dashboard-overview">
          <div className="stats-grid dashboard-kpis">
            <div className="stat-card stat-card-featured">
              <span className="stat-label">Revenus totaux saisis</span>
              <span className="stat-value">{formatCurrency(totals.revenue)}</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Montant théorique interne</span>
              <span className="stat-value">{formatCurrency(totals.internalValue)}</span>
              <span className="stat-desc">Valeur théorique des tarifs de salle</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Nombre d'activités</span>
              <span className="stat-value">{totals.count}</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Taux de rapprochement</span>
              <span className="stat-value">{reconciliationRate}%</span>
              <span className="stat-desc">Période entière, hors filtres détaillés</span>
            </div>
          </div>

          <div className="dashboard-visual-grid">
            <div className={`chart-card dashboard-main-chart revenue-style-${revenueStyle}`}>
              <div className="chart-header revenue-chart-header">
                <div className="chart-heading">
                  <h2 className="chart-title">Revenus par mois</h2>
                  <strong className="chart-headline-value">{formatCurrency(totals.revenue)}</strong>
                  <span className="chart-caption">Revenus saisis sur la sélection</span>
                </div>
                <SlidingSegments className="chart-style-switch" role="group" aria-label="Affichage des revenus">
                  <button type="button" aria-pressed={revenueStyle === "line"} onClick={() => setRevenueStyle("line")}>
                    Courbe
                  </button>
                  <button type="button" aria-pressed={revenueStyle === "bar"} onClick={() => setRevenueStyle("bar")}>
                    Barres
                  </button>
                </SlidingSegments>
              </div>
              {emptyNotice}
              <div
                className="chart-container dashboard-chart-fixed"
                style={revenueStyle === "bar" ? { height: Math.max(240, analysis.byMonth.length * 30 + 16) } : undefined}
              >
                <canvas ref={monthlyRevenueRef} role="img" aria-label="Graphique des revenus par mois" />
              </div>
              <div className="chart-footer-note">
                <span>
                  {analysis.byMonth[0]?.label} → {analysis.byMonth.at(-1)?.label}
                </span>
                <span>
                  Moyenne <strong>{formatCurrency(analysis.byMonth.length ? totals.revenue / analysis.byMonth.length : 0)}</strong> / mois
                </span>
              </div>
            </div>
            <div className="chart-card billing-chart-card">
              <div className="chart-heading">
                <h2 className="chart-title">Occupation & facturation</h2>
                <span className="chart-caption">Répartition des heures sur la période</span>
              </div>
              <div className="billing-ring">
                <canvas ref={billingRingRef} role="img" aria-label="Répartition des heures facturées, à facturer et sans frais" />
                <div className="billing-ring-center">
                  <strong>{formatHours(totals.hours)}</strong>
                  <span>Occupation totale</span>
                </div>
              </div>
              <dl className="billing-chart-legend">
                {(
                  [
                    ["billed", "Facturées", CHART_COLORS.billed],
                    ["to_bill", "À facturer", CHART_COLORS.toBill],
                    ["not_billed", "Sans frais", CHART_COLORS.notBilled]
                  ] as const
                ).map(([status, label, color]) => (
                  <div key={status} style={{ borderLeftColor: color }}>
                    <dt>{label}</dt>
                    <dd>
                      <strong>{formatHours(totals.hoursByStatus[status])}</strong>
                      <span>{totals.hours ? Math.round((totals.hoursByStatus[status] / totals.hours) * 100) : 0} %</span>
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="occupation-day-night">
                <div>
                  <span>
                    Jour <strong>{formatHours(totals.dayHours)}</strong>
                  </span>
                  <span>
                    Soir <strong>{formatHours(totals.eveningHours)}</strong>
                  </span>
                </div>
                <div className="occupation-split" aria-hidden="true">
                  <span style={{ width: `${totals.hours ? (totals.dayHours / totals.hours) * 100 : 0}%` }} />
                </div>
              </div>
            </div>
          </div>
          <div className="dashboard-overview-breakdowns">
            <div className="chart-card">
              <div className="chart-heading">
                <h2 className="chart-title">Catégories de clients</h2>
                <span className="chart-caption">Nombre d’activités · les 5 premières catégories</span>
              </div>
              <div className="chart-container" style={{ height: horizontalChartHeight(Math.min(analysis.byCategory.length, 5)) }}>
                <canvas ref={overviewCategoriesRef} role="img" aria-label="Activités des principales catégories de clients" />
              </div>
            </div>
            <div className="chart-card">
              <div className="chart-heading">
                <h2 className="chart-title">Revenus par département</h2>
                <span className="chart-caption">Les 5 premiers départements</span>
              </div>
              <div className="chart-container" style={{ height: horizontalChartHeight(Math.min(analysis.byDepartment.length, 5)) }}>
                <canvas ref={overviewDepartmentsRef} role="img" aria-label="Revenus des principaux départements" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="dashboard-analysis"

        hidden={section !== "analysis" || totals.count === 0}
        aria-label="Analyses détaillées"
      >
        <div className="dashboard-charts">
          <div className="chart-card">
            <div className="chart-header">
              <div className="chart-heading">
                <h3 className="chart-title">Occupation mensuelle</h3>
                <span className="chart-caption">Heures réparties par état de facturation</span>
              </div>
              <strong className="chart-header-number">{formatHours(totals.hours)}</strong>
            </div>
            {emptyNotice}
            <div className="chart-container dashboard-chart-fixed">
              <canvas ref={monthlyHoursRef} role="img" aria-label="Graphique des heures facturées, à facturer et non facturées par mois" />
            </div>
          </div>
          <div className="chart-card">
            <div className="chart-header">
              <div className="chart-heading">
                <h3 className="chart-title">Occupation des salles</h3>
                <span className="chart-caption">Répartition entre le jour et le soir</span>
              </div>
            </div>
            {emptyNotice}
            <div className="chart-container" style={{ height: horizontalChartHeight(analysis.byRoom.length) }}>
              <canvas ref={roomsRef} role="img" aria-label="Graphique des heures de jour et de soir par salle" />
            </div>
          </div>
          <div className="chart-card">
            <div className="chart-header">
              <span className="chart-title">Revenus par département</span>
              <span className="chart-hint">Cliquez sur une barre pour filtrer</span>
            </div>
            {emptyNotice}
            <div className="chart-container" style={{ height: horizontalChartHeight(analysis.byDepartment.length) }}>
              <canvas ref={departmentsRef} role="img" aria-label="Graphique des revenus par département" />
            </div>
          </div>
          <div className="chart-card">
            <div className="chart-header">
              <span className="chart-title">Activités par catégorie de client</span>
              <span className="chart-hint">Cliquez sur une barre pour filtrer</span>
            </div>
            {emptyNotice}
            <div className="chart-container" style={{ height: horizontalChartHeight(analysis.byCategory.length) }}>
              <canvas ref={categoriesRef} role="img" aria-label="Graphique du nombre d'activités par catégorie de client" />
            </div>
          </div>
          <div className="chart-card">
            <div className="chart-header">
              <span className="chart-title">Revenus par compte de Grand Livre</span>
              <span className="chart-caption">Les 10 principaux comptes</span>
            </div>
            {emptyNotice}
            <div className="chart-container" style={{ height: horizontalChartHeight(Math.min(analysis.byAccount.length, 10)) }}>
              <canvas ref={accountsRef} role="img" aria-label="Graphique des revenus par compte de Grand Livre" />
            </div>
          </div>
        </div>

        <div className="charts-grid dashboard-detail-table" style={{ gridTemplateColumns: "1fr", marginTop: "20px" }}>
          <div className="chart-card" style={{ minHeight: "auto" }}>
            <div className="chart-header dashboard-group-header">
              <span className="chart-title">Détail par {groupLabels[groupBy].toLowerCase()}</span>
              <label className="dashboard-filter dashboard-group-select">
                <span className="dashboard-filter-label">Regrouper par</span>
                <select className="form-input" value={groupBy} onChange={e => setGroupBy(e.target.value as GroupBy)}>
                  <option value="month">Mois</option>
                  <option value="department">Département</option>
                  <option value="category">Catégorie de client</option>
                  <option value="room">Salle</option>
                </select>
              </label>
            </div>
            <div className="table-responsive">
              <table className="dashboard-group-table mobile-card-table" style={{ width: "100%", fontSize: "0.85rem" }}>
                <thead>
                  <tr>
                    <th>{groupLabels[groupBy]}</th>
                    <th className="text-right">Activités</th>
                    <th className="text-right">Heures</th>
                    <th className="text-right">Revenus</th>
                  </tr>
                </thead>
                <tbody>
                  {groupRows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center" style={{ color: "var(--text-muted)", padding: "16px" }}>
                        Aucune activité ne correspond à ces filtres.
                      </td>
                    </tr>
                  ) : (
                    groupRows.map(row => (
                      <tr key={row.key}>
                        <td data-label="Groupe">
                          <button
                            type="button"
                            className="dashboard-drill-btn"
                            onClick={() => drillInto(row.key)}
                            title="Filtrer le tableau de bord sur cette valeur"
                          >
                            {row.label}
                          </button>
                        </td>
                        <td data-label="Activités" className="text-right">{row.count}</td>
                        <td data-label="Heures" className="text-right">{formatHours(row.hours)}</td>
                        <td data-label="Revenus" className="text-right" style={{ fontWeight: 600 }}>
                          {Number.isNaN(row.revenue) ? "Non réparti" : formatCurrency(row.revenue)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {groupRows.length > 0 && (
                  <tfoot>
                    <tr>
                      <td data-label="Groupe" style={{ fontWeight: 700 }}>Total</td>
                      <td data-label="Activités" className="text-right" style={{ fontWeight: 700 }}>
                        {totals.count}
                      </td>
                      <td data-label="Heures" className="text-right" style={{ fontWeight: 700 }}>
                        {formatHours(totals.hours)}
                      </td>
                      <td data-label="Revenus" className="text-right" style={{ fontWeight: 700 }}>
                        {formatCurrency(totals.revenue)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            {groupBy === "room" && (
              <p className="dashboard-footnote">
                Par salle, les revenus ne sont pas répartis : une activité peut réserver plusieurs salles sur une seule facture.
              </p>
            )}
          </div>
        </div>
      </section>

      <section id="dashboard-staff" hidden={section !== "staff"} aria-label="Main-d’œuvre">
        <p className="dashboard-scope-note">
          Le total annuel couvre l’année financière. Le détail par emploi suit les trimestres sélectionnés. Les filtres des analyses ne
          s’appliquent pas ici.
        </p>
        <div className="charts-grid" style={{ gridTemplateColumns: "1fr", marginTop: "20px" }}>
          <div className="chart-card" style={{ minHeight: "auto" }}>
            <div className="chart-header">
              <span className="chart-title">Heures totales par type d'emploi pour l'année financière {getSelectedYear()}</span>
            </div>
            <div className="table-responsive">
              <table className="mobile-card-table" style={{ width: "100%", fontSize: "0.85rem" }}>
                <thead>
                  <tr>
                    <th>Type d'emploi</th>
                    <th className="text-right">Heures Reg.</th>
                    <th className="text-right">Heures Sup.</th>
                    <th className="text-right">Total Heures</th>
                  </tr>
                </thead>
                <tbody>
                  {jobYearlyStats.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center" style={{ color: "var(--text-muted)", padding: "16px" }}>
                        Aucun type d'emploi configuré ou aucune heure enregistrée.
                      </td>
                    </tr>
                  ) : (
                    jobYearlyStats.map(stat => (
                      <tr key={stat.jobId}>
                        <td data-label="Emploi" style={{ fontWeight: 500 }}>{stat.jobName}</td>
                        <td data-label="Heures régulières" className="text-right">{stat.normalHours.toFixed(1)} h</td>
                        <td data-label="Heures supplémentaires" className="text-right">{stat.overtimeHours.toFixed(1)} h</td>
                        <td data-label="Total heures" className="text-right" style={{ fontWeight: 600 }}>
                          {stat.totalHours.toFixed(1)} h
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="charts-grid" style={{ gridTemplateColumns: "1fr", marginTop: "20px" }}>
          <div className="chart-card" style={{ minHeight: "auto" }}>
            <div
              className="chart-header"
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}
            >
              <span className="chart-title">Facturation et temps par employé / emploi</span>
              <select
                className="select-input"
                aria-label="Emploi à analyser"
                value={selectedEmployeeId}
                onChange={e => setSelectedEmployeeId(e.target.value)}
                style={{ minWidth: "240px" }}
              >
                <option value="">Choisir un employé / emploi...</option>
                {salaries.map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {s.job}
                  </option>
                ))}
              </select>
            </div>

            {!selectedEmployeeId ? (
              <div style={{ padding: "40px 20px", textAlign: "center", color: "var(--text-muted)" }}>
                Veuillez sélectionner un employé ou emploi pour afficher les statistiques correspondantes.
              </div>
            ) : empStats ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "24px", marginTop: "8px" }}>
                <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px" }}>
                  <div
                    className="stat-card"
                    style={{ gap: "4px" }}
                  >
                    <span className="stat-label" style={{ fontSize: "0.75rem" }}>
                      Temps normal
                    </span>
                    <span className="stat-value" style={{ fontSize: "1.6rem", color: "var(--primary)" }}>
                      {empStats.totalNormalHours.toFixed(1)} h
                    </span>
                    <span className="stat-desc">Trimestres sélectionnés</span>
                  </div>
                  <div
                    className="stat-card"
                    style={{ gap: "4px" }}
                  >
                    <span className="stat-label" style={{ fontSize: "0.75rem" }}>
                      Temps supplémentaire
                    </span>
                    <span className="stat-value" style={{ fontSize: "1.6rem", color: "var(--success)" }}>
                      {empStats.totalOvertimeHours.toFixed(1)} h
                    </span>
                    <span className="stat-desc">Heures supplémentaires</span>
                  </div>
                  <div
                    className="stat-card"
                    style={{ gap: "4px" }}
                  >
                    <span className="stat-label" style={{ fontSize: "0.75rem" }}>
                      Total facturé
                    </span>
                    <span className="stat-value" style={{ fontSize: "1.6rem", color: "var(--info)" }}>
                      {formatCurrency(empStats.totalAmount)}
                    </span>
                    <span className="stat-desc">Normal + Supplémentaire</span>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: "24px" }}>
                  <div>
                    <h4
                      style={{
                        fontSize: "0.9rem",
                        fontWeight: 600,
                        color: "var(--text-primary)",
                        marginBottom: "12px",
                        borderBottom: "1px solid var(--border-color)",
                        paddingBottom: "6px"
                      }}
                    >
                      Répartition par trimestre
                    </h4>
                    <div className="table-responsive">
                      <table className="mobile-card-table" style={{ width: "100%", fontSize: "0.85rem" }}>
                        <thead>
                          <tr>
                            <th>Trimestre</th>
                            <th className="text-right">Heures Reg.</th>
                            <th className="text-right">Heures Sup.</th>
                            <th className="text-right">Total Facturé</th>
                          </tr>
                        </thead>
                        <tbody>
                          {getSelectedQuarters().map(qNum => {
                            const qData = empStats.quarterDetails[qNum] || { normalHours: 0, overtimeHours: 0, amount: 0 };
                            return (
                              <tr key={qNum}>
                                <td data-label="Trimestre" style={{ fontWeight: 500 }}>Trimestre {qNum}</td>
                                <td data-label="Heures régulières" className="text-right">{qData.normalHours.toFixed(1)} h</td>
                                <td data-label="Heures supplémentaires" className="text-right">{qData.overtimeHours.toFixed(1)} h</td>
                                <td data-label="Total facturé" className="text-right" style={{ fontWeight: 600 }}>
                                  {formatCurrency(qData.amount)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div>
                    <h4
                      style={{
                        fontSize: "0.9rem",
                        fontWeight: 600,
                        color: "var(--text-primary)",
                        marginBottom: "12px",
                        borderBottom: "1px solid var(--border-color)",
                        paddingBottom: "6px"
                      }}
                    >
                      Détail des activités
                    </h4>
                    <div className="table-responsive dashboard-staff-activities">
                      <table className="mobile-card-table" style={{ width: "100%", fontSize: "0.85rem" }}>
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Activité</th>
                            <th className="text-right">H. Reg</th>
                            <th className="text-right">H. Sup</th>
                            <th className="text-right">Montant</th>
                          </tr>
                        </thead>
                        <tbody>
                          {empStats.contributingActivities.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="text-center" style={{ color: "var(--text-muted)", padding: "16px" }}>
                                Aucune activité facturée dans cette période.
                              </td>
                            </tr>
                          ) : (
                            empStats.contributingActivities.map((act, index) => (
                              <tr key={act.id || index}>
                                <td data-label="Date">{act.date}</td>
                                <td data-label="Activité"
                                  style={{ maxWidth: "160px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                                  title={act.name}
                                >
                                  {act.name}
                                </td>
                                <td data-label="Heures régulières" className="text-right">{act.normalHours.toFixed(1)} h</td>
                                <td data-label="Heures supplémentaires" className="text-right">{act.overtimeHours.toFixed(1)} h</td>
                                <td data-label="Montant" className="text-right" style={{ fontWeight: 600 }}>
                                  {formatCurrency(act.amount)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </>
  );
}
