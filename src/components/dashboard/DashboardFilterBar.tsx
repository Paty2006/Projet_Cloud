import React from "react";
import {
  type DashboardFilters,
  type FilterOptions,
  type PeriodMode,
  type TimeOfDay,
  NO_DEPARTMENT,
  NO_DEPARTMENT_LABEL
} from "../../services/dashboard-analytics.ts";
import { formatMonthLabel } from "../../services/activity-analytics.ts";

interface DashboardFilterBarProps {
  filters: DashboardFilters;
  options: FilterOptions;
  onChange: (patch: Partial<DashboardFilters>) => void;
  onReset: () => void;
  activeCount: number;
}

/**
 * Filters of the management dashboard: period (active quarters / one month / custom dates),
 * day vs evening, department, client type, client category and room. Every control is a native
 * <select>/<input>, so it works with the keyboard and with the phone's own pickers.
 */
export const DashboardFilterBar: React.FC<DashboardFilterBarProps> = ({ filters, options, onChange, onReset, activeCount }) => {
  return (
    <section className="dashboard-filters" aria-label="Filtres du tableau de bord">
      <div className="dashboard-filters-row">
        <label className="dashboard-filter">
          <span className="dashboard-filter-label">Période</span>
          <select
            className="form-input"
            value={filters.periodMode}
            onChange={e => {
              const periodMode = e.target.value as PeriodMode;
              // Picking "Un mois" without a month yet: default to the most recent month with data.
              const month = periodMode === "month" && !filters.month ? options.months[0] || "" : filters.month;
              onChange({ periodMode, month });
            }}
          >
            <option value="quarters">Trimestres actifs ({filters.fiscalYear})</option>
            <option value="month">Un mois</option>
            <option value="custom">Dates personnalisées</option>
          </select>
        </label>

        {filters.periodMode === "month" && (
          <label className="dashboard-filter">
            <span className="dashboard-filter-label">Mois</span>
            <select className="form-input" value={filters.month} onChange={e => onChange({ month: e.target.value })}>
              {options.months.length === 0 && <option value="">Aucune activité</option>}
              {options.months.map(m => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)}
                </option>
              ))}
            </select>
          </label>
        )}

        {filters.periodMode === "custom" && (
          <>
            <label className="dashboard-filter">
              <span className="dashboard-filter-label">Du</span>
              <input type="date" className="form-input" value={filters.startDate} onChange={e => onChange({ startDate: e.target.value })} />
            </label>
            <label className="dashboard-filter">
              <span className="dashboard-filter-label">Au</span>
              <input type="date" className="form-input" value={filters.endDate} onChange={e => onChange({ endDate: e.target.value })} />
            </label>
          </>
        )}

        <label className="dashboard-filter">
          <span className="dashboard-filter-label">Moment</span>
          <select className="form-input" value={filters.timeOfDay} onChange={e => onChange({ timeOfDay: e.target.value as TimeOfDay })}>
            <option value="all">Jour et soir</option>
            <option value="day">Jour seulement</option>
            <option value="evening">Soir seulement</option>
          </select>
        </label>

        <label className="dashboard-filter dashboard-filter-narrow">
          <span className="dashboard-filter-label">Soir à partir de</span>
          <input
            type="time"
            className="form-input"
            value={filters.eveningStart}
            onChange={e => e.target.value && onChange({ eveningStart: e.target.value })}
          />
        </label>
      </div>

      <div className="dashboard-filters-row">
        <label className="dashboard-filter">
          <span className="dashboard-filter-label">Département</span>
          <select className="form-input" value={filters.department} onChange={e => onChange({ department: e.target.value })}>
            <option value="">Tous</option>
            {options.departments.map(d => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
            <option value={NO_DEPARTMENT}>{NO_DEPARTMENT_LABEL}</option>
          </select>
        </label>

        <label className="dashboard-filter">
          <span className="dashboard-filter-label">Type de client</span>
          <select className="form-input" value={filters.clientType} onChange={e => onChange({ clientType: e.target.value })}>
            <option value="">Tous</option>
            <option value="interne">Interne</option>
            <option value="externe">Externe</option>
          </select>
        </label>

        <label className="dashboard-filter">
          <span className="dashboard-filter-label">Catégorie de client</span>
          <select className="form-input" value={filters.clientCategory} onChange={e => onChange({ clientCategory: e.target.value })}>
            <option value="">Toutes</option>
            {options.categories.map(c => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>

        <label className="dashboard-filter">
          <span className="dashboard-filter-label">Salle</span>
          <select className="form-input" value={filters.room} onChange={e => onChange({ room: e.target.value })}>
            <option value="">Toutes</option>
            {options.rooms.map(r => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>

        <button type="button" className="btn btn-secondary dashboard-filters-reset" onClick={onReset} disabled={activeCount === 0}>
          Réinitialiser{activeCount > 0 ? ` (${activeCount})` : ""}
        </button>
      </div>
    </section>
  );
};
