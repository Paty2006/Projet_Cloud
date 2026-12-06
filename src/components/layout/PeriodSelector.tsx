import React from "react";
import {
  useAppState,
  saveDatabaseOrRollback,
  getFiscalYear,
  getDefaultFiscalYear,
  getSelectedYear,
  setSelectedYear,
  getSelectedQuarters,
  setSelectedQuarters
} from "../../state/state.ts";
import { reconciliationState, reconcileLedger } from "../../services/reconciliation.ts";

const FISCAL_YEAR_RANGE_PAST = 1;
const FISCAL_YEAR_RANGE_FUTURE = 3;

function getFiscalYearWindow(): string[] {
  const currentStartYear = parseInt(getDefaultFiscalYear().split("-")[0], 10);
  const years: string[] = [];
  for (let offset = -FISCAL_YEAR_RANGE_PAST; offset <= FISCAL_YEAR_RANGE_FUTURE; offset++) {
    const startYear = currentStartYear + offset;
    years.push(`${startYear}-${startYear + 1}`);
  }
  return years;
}

export const PeriodSelector: React.FC = () => {
  const [saving, setSaving] = React.useState(false);
  const persistSelection = async (rollback: () => void, message: string) => {
    setSaving(true);
    try {
      await saveDatabaseOrRollback(rollback, message);
      if (reconciliationState.ledgerTransactions.length > 0) reconcileLedger();
    } finally {
      setSaving(false);
    }
  };
  const selectedYear = useAppState(s => s.selected_year);
  const selectedQuarters = useAppState(s => s.selected_quarters);
  const activities = useAppState(s => s.activities);

  // Derive available fiscal years
  const availableYears = React.useMemo(() => {
    const yearsSet = new Set(getFiscalYearWindow());
    activities.forEach(act => {
      if (!act.deleted && act.date_start) {
        const fy = getFiscalYear(act.date_start);
        if (fy) yearsSet.add(fy);
      }
    });
    return Array.from(yearsSet).sort();
  }, [activities]);

  // Build active period description string
  const activePeriodDescription = React.useMemo(() => {
    const fy = selectedYear;
    const qs = selectedQuarters;

    if (!fy) return "Aucune année financière sélectionnée.";
    if (qs.length === 0) return "Aucun trimestre sélectionné. Sélectionnez une période pour afficher les activités.";

    const match = /^(\d{4})-(\d{4})$/.exec(fy);
    if (!match) return `Période : ${fy}`;

    const y1 = match[1];
    const y2 = match[2];
    const sortedQs = [...qs].sort((a, b) => a - b);

    const isContiguous = (() => {
      for (let i = 0; i < sortedQs.length - 1; i++) {
        if (sortedQs[i + 1] !== sortedQs[i] + 1) return false;
      }
      return true;
    })();

    let dateRangeStr = "";
    if (sortedQs.length === 4) {
      dateRangeStr = `du <strong>1er juillet ${y1}</strong> au <strong>30 juin ${y2}</strong>`;
    } else if (isContiguous) {
      const startQ = sortedQs[0];
      const endQ = sortedQs[sortedQs.length - 1];

      let startStr = "";
      if (startQ === 1) startStr = `1er juillet ${y1}`;
      else if (startQ === 2) startStr = `1er octobre ${y1}`;
      else if (startQ === 3) startStr = `1er janvier ${y2}`;
      else startStr = `1er avril ${y2}`;

      let endStr = "";
      if (endQ === 1) endStr = `30 septembre ${y1}`;
      else if (endQ === 2) endStr = `31 décembre ${y1}`;
      else if (endQ === 3) endStr = `31 mars ${y2}`;
      else endStr = `30 juin ${y2}`;

      dateRangeStr = `du <strong>${startStr}</strong> au <strong>${endStr}</strong>`;
    } else {
      const qDetails = sortedQs.map(q => {
        if (q === 1) return `T1 (Juil-Sept ${y1})`;
        if (q === 2) return `T2 (Oct-Déc ${y1})`;
        if (q === 3) return `T3 (Janv-Mars ${y2})`;
        return `T4 (Avr-Juin ${y2})`;
      });
      dateRangeStr = `trimestres ${qDetails.join(", ")}`;
    }

    return `Activités affichées : ${dateRangeStr}`;
  }, [selectedYear, selectedQuarters]);

  const QUARTER_LABELS = [
    { q: 1, label: "T1 (Juil - Sept)" },
    { q: 2, label: "T2 (Oct - Déc)" },
    { q: 3, label: "T3 (Jan - Mars)" },
    { q: 4, label: "T4 (Avr - Juin)" }
  ];

  return (
    <div className="period-selector-widget" aria-busy={saving}>
      <label htmlFor="top-fiscal-year" className="period-label">
        Année financière
      </label>
      {saving && <span className="button-spinner" aria-label="Enregistrement de la période" />}
      <select
        id="top-fiscal-year"
        disabled={saving}
        className="select-input period-select"
        value={selectedYear}
        onChange={e => {
          const val = e.target.value;
          const prev = getSelectedYear();
          setSelectedYear(val);
          void persistSelection(() => {
            setSelectedYear(prev);
          }, "Le changement d'année n'a pas été enregistré. Réessayez.");
        }}
      >
        {availableYears.map(fy => (
          <option key={fy} value={fy}>
            {fy}
          </option>
        ))}
      </select>

      <div className="quarter-toggles" role="group" aria-label="Trimestres, sélection multiple">
        {QUARTER_LABELS.map(({ q, label }) => {
          const isActive = selectedQuarters.includes(q);
          return (
            <button
              key={q}
              type="button"
              className={`quarter-toggle ${isActive ? "active" : ""}`}
              data-q={q}
              aria-pressed={isActive}
              aria-label={label}
              title={label}
              disabled={saving}
              onClick={() => {
                const prev = [...getSelectedQuarters()];
                setSelectedQuarters(isActive ? getSelectedQuarters().filter(x => x !== q) : [...getSelectedQuarters(), q]);
                void persistSelection(() => {
                  setSelectedQuarters(prev);
                }, "La sélection de trimestre n'a pas été enregistrée. Réessayez.");
              }}
            >
              <span className="quarter-label-full">{label}</span>
              <span className="quarter-label-short" aria-hidden="true">T{q}</span>
            </button>
          );
        })}
      </div>

      <div
        id="active-period-description"
        className="active-period-description"
        dangerouslySetInnerHTML={{ __html: activePeriodDescription }}
      />
    </div>
  );
};
