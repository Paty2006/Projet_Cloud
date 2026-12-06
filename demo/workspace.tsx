import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "../src/App.tsx";
import { setAppState } from "../src/state/store.ts";
import { reconcileLedger, reconciliationState } from "../src/services/reconciliation.ts";
import { createDemoState, type DemoScenario } from "./fixtures.ts";
import "./workspace.scss";

const requested = new URLSearchParams(window.location.search).get("scenario");
const scenario: DemoScenario = requested === "dense" || requested === "empty" ? requested : "normal";
const state = createDemoState(scenario);
setAppState(state);
reconciliationState.ledgerTransactions = state.activities
  .filter(activity => activity.date_start.startsWith("2026"))
  .flatMap((activity, index) =>
    activity.distributions
      .filter(row => row.reference)
      .map(row => ({
        "Date versée": activity.date_start,
        "Poste budgétaire": row.account_code,
        "No référence": row.reference,
        "Montant courant": -row.amount + (index % 5 === 0 ? 10 : 0)
      }))
  );
reconciliationState.imported = reconciliationState.ledgerTransactions.length > 0;
reconcileLedger();

function DemoWorkspace() {
  return (
    <div className="demo-shell">
      <div className="demo-banner" role="region" aria-label="Données de démonstration">
        <div>
          <strong>Données fictives</strong>
          <span>Modifications temporaires, effacées au rechargement.</span>
        </div>
        <div className="demo-controls">
          <label htmlFor="demo-scenario">Jeu de données</label>
          <select
            id="demo-scenario"
            value={scenario}
            onChange={event => {
              const url = new URL(window.location.href);
              url.searchParams.set("scenario", event.target.value);
              window.location.assign(url.toString());
            }}
          >
            <option value="normal">Activité régulière</option>
            <option value="dense">Forte activité</option>
            <option value="empty">Sans données</option>
          </select>
          <button type="button" onClick={() => window.location.reload()}>
            Réinitialiser
          </button>
        </div>
      </div>
      <App />
      <div id="toast-container" aria-live="polite" />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<DemoWorkspace />);
