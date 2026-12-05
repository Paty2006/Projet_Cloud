/**
 * dashboard-view.tsx - The management dashboard: filters (period / month / custom dates, day vs
 * evening, department, client type and category, room), KPI cards, Chart.js visualizations and a
 * grouped table, plus the existing per-job / per-employee hours sections.
 *
 * All figures come from services/dashboard-analytics.ts (pure, unit-tested); this file only
 * holds the filter state and the rendering. Category breakdowns are horizontal bar charts (see
 * components/dashboard/dashboard-charts.ts), as the client asked.
 *
 * Fully reactive via useAppState(): any appState change anywhere in the app — including a
 * colleague's change arriving through the shared database — re-renders this component, and since
 * useChart()'s effect has no dependency array, redraws every chart too.
 *
 * Chart.js is imported from "chart.js/auto" (the auto-registering build), bundled by Vite like
 * every other third-party library.
 */
import { useEffect, useRef, useState, type RefObject } from "react";
import { Chart, type ChartConfiguration } from "chart.js/auto";
import { useAppState, getSelectedYear, getSelectedQuarters } from "../state/state.ts";
import { getActivities } from "../state/activities-repository.ts";
import { formatCurrency } from "../utils/utils.ts";
import { computeDashboardStats, computeEmployeeStats, computeJobsYearlyHours } from "../dashboard.ts";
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
  buildMonthlyHoursByStatusConfig,
  buildRoomHoursConfig,
  buildGroupConfig,
  buildAccountsConfig
} from "./dashboard/dashboard-charts.ts";

// Creates a Chart.js instance on `canvasRef` from `buildConfig()` and destroys it on the next
// render/unmount. No dependency array on purpose: DashboardView re-renders on every appState or
// filter change, and each of those should fully recompute + redraw the chart.
function useChart(canvasRef: RefObject<HTMLCanvasElement | null>, buildConfig: () => ChartConfiguration) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const chart = new Chart(ctx, buildConfig());
    return () => chart.destroy();
  });
}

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

export function DashboardView() {
  const state = useAppState();
  const rooms = state.settings.rooms || [];
  const accounts = state.settings.accounts || [];
  const salaries = state.settings.salaries || [];
  const isDark = state.settings.theme === "dark";
  const theme: ChartTheme = { grid: isDark ? "#1f2937" : "#e2e8f0", text: isDark ? "#9ca3af" : "#475569" };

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

  const monthlyRevenueRef = useRef<HTMLCanvasElement>(null);
  const monthlyHoursRef = useRef<HTMLCanvasElement>(null);
  const roomsRef = useRef<HTMLCanvasElement>(null);
  const departmentsRef = useRef<HTMLCanvasElement>(null);
  const categoriesRef = useRef<HTMLCanvasElement>(null);
  const accountsRef = useRef<HTMLCanvasElement>(null);

  useChart(monthlyRevenueRef, () => buildMonthlyRevenueConfig(analysis, theme));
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
      <DashboardFilterBar
        filters={filters}
        options={filterOptions}
        onChange={updateFilters}
        onReset={resetFilters}
        activeCount={countActiveFilters(filters)}
      />

      <div className="dashboard-summary-bar">
        <span className="dashboard-summary-text">{filterSummary}</span>
        <button
          type="button"
          className="btn btn-secondary dashboard-export-btn"
          onClick={() => void exportDashboardView(analysis, filters, accountLabel)}
          disabled={totals.count === 0}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path fill="currentColor" d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z" />
          </svg>
          Exporter cette vue (Excel)
        </button>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-label">Revenus totaux saisis</span>
          <span className="stat-value">{formatCurrency(totals.revenue)}</span>
          <span className="stat-desc">Activités correspondant aux filtres</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Montant théorique interne</span>
          <span className="stat-value">{formatCurrency(totals.internalValue)}</span>
          <span className="stat-desc">Valeur théorique des tarifs de salle</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Nombre d'activités</span>
          <span className="stat-value">{totals.count}</span>
          <span className="stat-desc">Sur la période et les filtres choisis</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Taux de rapprochement</span>
          <span className="stat-value">{reconciliationRate}%</span>
          <span className="stat-desc">Conformité avec le Grand Livre</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Heures d'occupation</span>
          <span className="stat-value">{formatHours(totals.hours)}</span>
          <span className="stat-desc">
            Jour {formatHours(totals.dayHours)} · Soir {formatHours(totals.eveningHours)}
          </span>
        </div>
        <div className="stat-card stat-card-billed">
          <span className="stat-label">Heures facturées</span>
          <span className="stat-value">{formatHours(totals.hoursByStatus.billed)}</span>
          <span className="stat-desc">{totals.countByStatus.billed} activité(s) à l'état facturée ou terminée</span>
        </div>
        <div className="stat-card stat-card-to-bill">
          <span className="stat-label">Heures à facturer</span>
          <span className="stat-value">{formatHours(totals.hoursByStatus.to_bill)}</span>
          <span className="stat-desc">{totals.countByStatus.to_bill} activité(s) avec un montant pas encore facturé</span>
        </div>
        <div className="stat-card stat-card-not-billed">
          <span className="stat-label">Heures non facturées</span>
          <span className="stat-value">{formatHours(totals.hoursByStatus.not_billed)}</span>
          <span className="stat-desc">{totals.countByStatus.not_billed} activité(s) sans frais (aucun montant)</span>
        </div>
      </div>

      <div className="dashboard-charts">
        <div className="chart-card">
          <div className="chart-header">
            <span className="chart-title">Revenus par mois</span>
          </div>
          {emptyNotice}
          <div className="chart-container dashboard-chart-fixed">
            <canvas ref={monthlyRevenueRef} role="img" aria-label="Graphique des revenus par mois" />
          </div>
        </div>
        <div className="chart-card">
          <div className="chart-header">
            <span className="chart-title">Heures par mois selon la facturation</span>
          </div>
          {emptyNotice}
          <div className="chart-container dashboard-chart-fixed">
            <canvas ref={monthlyHoursRef} role="img" aria-label="Graphique des heures facturées, à facturer et non facturées par mois" />
          </div>
        </div>
        <div className="chart-card">
          <div className="chart-header">
            <span className="chart-title">Heures d'occupation par salle (jour / soir)</span>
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
            <span className="chart-title">Revenus par compte de Grand Livre (10 principaux)</span>
          </div>
          {emptyNotice}
          <div className="chart-container" style={{ height: horizontalChartHeight(Math.min(analysis.byAccount.length, 10)) }}>
            <canvas ref={accountsRef} role="img" aria-label="Graphique des revenus par compte de Grand Livre" />
          </div>
        </div>
      </div>

      <div className="charts-grid" style={{ gridTemplateColumns: "1fr", marginTop: "20px" }}>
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
            <table className="dashboard-group-table" style={{ width: "100%", fontSize: "0.85rem" }}>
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
                      <td>
                        <button
                          type="button"
                          className="dashboard-drill-btn"
                          onClick={() => drillInto(row.key)}
                          title="Filtrer le tableau de bord sur cette valeur"
                        >
                          {row.label}
                        </button>
                      </td>
                      <td className="text-right">{row.count}</td>
                      <td className="text-right">{formatHours(row.hours)}</td>
                      <td className="text-right" style={{ fontWeight: 600 }}>
                        {Number.isNaN(row.revenue) ? "—" : formatCurrency(row.revenue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {groupRows.length > 0 && (
                <tfoot>
                  <tr>
                    <td style={{ fontWeight: 700 }}>Total</td>
                    <td className="text-right" style={{ fontWeight: 700 }}>
                      {totals.count}
                    </td>
                    <td className="text-right" style={{ fontWeight: 700 }}>
                      {formatHours(totals.hours)}
                    </td>
                    <td className="text-right" style={{ fontWeight: 700 }}>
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

      <div className="charts-grid" style={{ gridTemplateColumns: "1fr", marginTop: "20px" }}>
        <div className="chart-card" style={{ minHeight: "auto" }}>
          <div className="chart-header">
            <span className="chart-title">Heures totales par type d'emploi pour l'année financière {getSelectedYear()}</span>
          </div>
          <div className="table-responsive">
            <table style={{ width: "100%", fontSize: "0.85rem" }}>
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
                      <td style={{ fontWeight: 500 }}>{stat.jobName}</td>
                      <td className="text-right">{stat.normalHours.toFixed(1)} h</td>
                      <td className="text-right">{stat.overtimeHours.toFixed(1)} h</td>
                      <td className="text-right" style={{ fontWeight: 600 }}>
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
                  style={{ padding: "16px", background: "rgba(59, 130, 246, 0.04)", borderColor: "rgba(59, 130, 246, 0.15)", gap: "4px" }}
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
                  style={{ padding: "16px", background: "rgba(16, 185, 129, 0.04)", borderColor: "rgba(16, 185, 129, 0.15)", gap: "4px" }}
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
                  style={{ padding: "16px", background: "rgba(139, 92, 246, 0.04)", borderColor: "rgba(139, 92, 246, 0.15)", gap: "4px" }}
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

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "24px" }}>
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
                    <table style={{ width: "100%", fontSize: "0.85rem" }}>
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
                              <td style={{ fontWeight: 500 }}>Trimestre {qNum}</td>
                              <td className="text-right">{qData.normalHours.toFixed(1)} h</td>
                              <td className="text-right">{qData.overtimeHours.toFixed(1)} h</td>
                              <td className="text-right" style={{ fontWeight: 600 }}>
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
                  <div className="table-responsive" style={{ maxHeight: "200px", overflowY: "auto" }}>
                    <table style={{ width: "100%", fontSize: "0.85rem" }}>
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
                              <td>{act.date}</td>
                              <td
                                style={{ maxWidth: "160px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                                title={act.name}
                              >
                                {act.name}
                              </td>
                              <td className="text-right">{act.normalHours.toFixed(1)} h</td>
                              <td className="text-right">{act.overtimeHours.toFixed(1)} h</td>
                              <td className="text-right" style={{ fontWeight: 600 }}>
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
    </>
  );
}
