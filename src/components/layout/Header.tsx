import React from "react";
import { GlobalSearch } from "./GlobalSearch.tsx";
import { QuickAccess } from "./QuickAccess.tsx";
import { PeriodSelector } from "./PeriodSelector.tsx";
import { NAV_ITEMS } from "./Sidebar.tsx";
import { showToast } from "../../utils/utils.ts";
import { canAccessView, getCurrentUserRole } from "../../state/permissions.ts";
import { useAppState } from "../../state/state.ts";

interface HeaderProps {
  currentView: string;
  onSelectView: (view: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentView,
  onSelectView
}) => {
  const [exporting, setExporting] = React.useState(false);
  const [activityOptionsOpen, setActivityOptionsOpen] = React.useState(false);
  const selectedYear = useAppState(s => s.selected_year);
  const selectedQuarters = useAppState(s => s.selected_quarters);
  const canEdit = canAccessView("activities", getCurrentUserRole());
  const hasPeriod = ["dashboard", "activities", "validation", "account-report"].includes(currentView);
  const hasCreation = ["dashboard", "activities"].includes(currentView);
  const exportExcel = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const module = await import("../../services/backup/index.ts");
      await module.exportToExcel();
    } catch {
      showToast("Impossible d’ouvrir l’export Excel. Réessayez.", "error");
    } finally {
      setExporting(false);
    }
  };
  const currentLabel = React.useMemo(() => {
    const item = NAV_ITEMS.find(n => n.id === currentView);
    return currentView === "preferences" ? "Réglages" : item ? item.label : "Application";
  }, [currentView]);

  return (
    <header
      className="top-bar"
      data-view={currentView}
      data-activity-options={activityOptionsOpen ? "open" : "closed"}
    >
      {/* Row 1: View Title on Left, Global Search & Quick Access on Right */}
      <div className="top-bar-row">
        <div className="top-bar-title-group">
          <div>
            <h1 id="view-title" tabIndex={-1} className="top-bar-title" style={{ margin: 0 }}>
              {currentLabel}
            </h1>
          </div>
        </div>
        {currentView === "activities" && (
          <button type="button" className="btn btn-secondary activities-mobile-options"
            aria-expanded={activityOptionsOpen} aria-controls="header-context-toolbar header-search-actions"
            onClick={() => setActivityOptionsOpen(open => !open)}>
            <span>{selectedYear} · {selectedQuarters.length === 4 ? "Année entière" : selectedQuarters.length ? [...selectedQuarters].sort().map(q => `T${q}`).join(", ") : "Aucun trimestre"}</span>
            <span>{activityOptionsOpen ? "Fermer" : "Période et outils"}</span>
          </button>
        )}
        <div id="header-search-actions" className="top-bar-actions" style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <GlobalSearch onSelectView={onSelectView} />
          <div className="header-secondary">
            <QuickAccess onSelectView={onSelectView} />
          </div>
        </div>
      </div>

      {/* Row 2: Period Selector on Left, Quick Action Buttons on Right */}
      <div id="header-context-toolbar" className="top-bar-row context-toolbar" hidden={!hasPeriod}>
        <PeriodSelector />
        <div className="top-bar-actions" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <button
            type="button"
            className="btn btn-secondary btn-compact header-secondary"
            id="quick-export-excel"
            hidden={currentView !== "activities"}
            title="Exporter au format Excel"
            aria-label="Exporter au format Excel"
            onClick={exportExcel}
            disabled={exporting}
            aria-busy={exporting}
            style={{ padding: "7px 10px" }}
          >
            {exporting ? (
              <span className="button-spinner" aria-hidden="true" />
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: "16px", height: "16px", fill: "currentColor" }}>
                <path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM17 13l-5 5-5-5h3V9h4v4h3z" />
              </svg>
            )}
            <span>Exporter</span>
          </button>

          {canEdit && (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-compact header-secondary"
                id="add-estimation-btn-quick"
                hidden={currentView !== "activities"}
                title="Créer une estimation rapide"
              >
                Estimation
              </button>

              <button
                type="button"
                className="btn btn-primary btn-compact"
                id="add-activity-btn-quick"
                hidden={!hasCreation}
                title="Créer une nouvelle activité (Soumission)"
              >
                + <span className="btn-label-long">Nouvelle </span>Activité
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
