/**
 * dashboard-export.ts - "Exporter cette vue" on the dashboard: writes what the dashboard shows,
 * with its current filters, to an Excel workbook (summary, by month, by department, by client
 * category, by room, and the underlying activities) — so the figures can be shared or analysed
 * further without rebuilding the filters in Excel.
 *
 * buildDashboardWorkbook() is pure (takes the xlsx library as a parameter) so it's unit-tested
 * without a browser; exportDashboardView() adds the lazy library import + download.
 */
import type { DashboardAnalysis, DashboardFilters } from "./dashboard-analytics.ts";
import { describeDashboardFilters } from "./dashboard-analytics.ts";
import { BILLING_STATUS_LABELS, getClientTypeLabel, formatMonthLabel } from "./activity-analytics.ts";
import { getReservationRoomLabel } from "../utils/activity-helpers.ts";
import { logError } from "../utils/logger.ts";
import { showToast } from "../utils/utils.ts";

const round2 = (n: number) => Math.round(n * 100) / 100;

function sheetFrom(lib: any, rows: any[][], widths: number[]) {
  const ws = lib.utils.aoa_to_sheet(rows);
  ws["!cols"] = widths.map(wch => ({ wch }));
  return ws;
}

export function buildDashboardWorkbook(
  lib: any,
  analysis: DashboardAnalysis,
  filters: DashboardFilters,
  accountLabel: (code: string) => string
) {
  const wb = lib.utils.book_new();
  const t = analysis.totals;

  lib.utils.book_append_sheet(
    wb,
    sheetFrom(
      lib,
      [
        ["TABLEAU DE BORD - VUE EXPORTÉE"],
        ["Généré le", new Date().toLocaleString("fr-CA")],
        ["Filtres", describeDashboardFilters(filters)],
        [],
        ["Indicateur", "Valeur"],
        ["Nombre d'activités", t.count],
        ["Revenus totaux ($)", round2(t.revenue)],
        ["Montant théorique interne ($)", round2(t.internalValue)],
        ["Heures d'occupation", round2(t.hours)],
        ["  dont heures de jour", round2(t.dayHours)],
        ["  dont heures de soir", round2(t.eveningHours)],
        [`Heures ${BILLING_STATUS_LABELS.billed.toLowerCase()}s`, round2(t.hoursByStatus.billed)],
        ["Heures à facturer", round2(t.hoursByStatus.to_bill)],
        ["Heures non facturées (sans frais)", round2(t.hoursByStatus.not_billed)],
        [],
        ["Comptes de Grand Livre", "Montant ($)"],
        ...analysis.byAccount.map(a => [accountLabel(a.code), round2(a.amount)])
      ],
      [34, 50]
    ),
    "Résumé"
  );

  lib.utils.book_append_sheet(
    wb,
    sheetFrom(
      lib,
      [
        ["Mois", "Activités", "Revenus ($)", "Heures", "Heures jour", "Heures soir", "H. facturées", "H. à facturer", "H. non facturées"],
        ...analysis.byMonth.map(m => [
          m.label,
          m.count,
          round2(m.revenue),
          round2(m.hours),
          round2(m.dayHours),
          round2(m.eveningHours),
          round2(m.hoursByStatus.billed),
          round2(m.hoursByStatus.to_bill),
          round2(m.hoursByStatus.not_billed)
        ])
      ],
      [14, 10, 14, 10, 12, 12, 13, 13, 16]
    ),
    "Par mois"
  );

  const groupSheet = (title: string, rows: { label: string; count: number; revenue: number; hours: number }[]) =>
    sheetFrom(
      lib,
      [[title, "Activités", "Revenus ($)", "Heures"], ...rows.map(r => [r.label, r.count, round2(r.revenue), round2(r.hours)])],
      [32, 10, 14, 10]
    );
  lib.utils.book_append_sheet(wb, groupSheet("Département", analysis.byDepartment), "Par département");
  lib.utils.book_append_sheet(wb, groupSheet("Catégorie de client", analysis.byCategory), "Par catégorie");

  lib.utils.book_append_sheet(
    wb,
    sheetFrom(
      lib,
      [
        ["Salle", "Activités", "Heures jour", "Heures soir", "Heures totales"],
        ...analysis.byRoom.map(r => [r.label, r.count, round2(r.dayHours), round2(r.eveningHours), round2(r.dayHours + r.eveningHours)])
      ],
      [28, 10, 12, 12, 14]
    ),
    "Par salle"
  );

  lib.utils.book_append_sheet(
    wb,
    sheetFrom(
      lib,
      [
        [
          "N° activité",
          "Nom",
          "Date début",
          "Mois",
          "Type de client",
          "Catégorie de client",
          "Département",
          "Salle(s)",
          "Heures",
          "Heures jour",
          "Heures soir",
          "Revenus ($)",
          "Facturation",
          "Statut"
        ],
        ...analysis.items
          .slice()
          .sort((a, b) => (a.act.date_start || "").localeCompare(b.act.date_start || ""))
          .map(i => [
            i.act.id,
            i.act.name,
            i.act.date_start,
            formatMonthLabel(i.month),
            getClientTypeLabel(i.act.client_type),
            i.category,
            i.act.department || "",
            (i.act.reservations || []).map(getReservationRoomLabel).filter(Boolean).join(", "),
            round2(i.hours),
            round2(i.dayHours),
            round2(i.eveningHours),
            round2(i.revenue),
            BILLING_STATUS_LABELS[i.status],
            i.act.state || "brouillon"
          ])
      ],
      [16, 30, 12, 11, 13, 20, 22, 24, 8, 10, 10, 12, 22, 12]
    ),
    "Activités"
  );

  return wb;
}

export async function exportDashboardView(
  analysis: DashboardAnalysis,
  filters: DashboardFilters,
  accountLabel: (code: string) => string
): Promise<void> {
  try {
    const lib = await import("xlsx");
    const wb = buildDashboardWorkbook(lib, analysis, filters, accountLabel);
    lib.writeFile(wb, `tableau_de_bord_${new Date().toISOString().split("T")[0]}.xlsx`);
    showToast("Export de la vue du tableau de bord terminé.", "success");
  } catch (e) {
    logError("dashboard", "export de la vue du tableau de bord", e);
    showToast("L'export Excel du tableau de bord a échoué.", "error");
  }
}
