import React from "react";
import { useWorkspaceActions } from "../layout/useWorkspaceActions.ts";

/** Personal actions only. This component never mounts business settings. */
export function MobilePreferences({ onOpenHelp }: { onOpenHelp: () => void }) {
  const { theme, savingTheme, signingOut, cloudUser, handleToggleTheme, handleSignOut } = useWorkspaceActions();
  return (
    <section className="mobile-preferences" aria-label="Réglages personnels">
      <h2>Préférences</h2>
      <div className="mobile-preference-row">
        <span>Apparence</span>
        <button type="button" className="btn btn-secondary" onClick={handleToggleTheme} disabled={savingTheme} aria-busy={savingTheme}>
          {savingTheme && <span className="button-spinner" aria-hidden="true" />}
          {theme === "light" ? "Mode sombre" : "Mode clair"}
        </button>
      </div>
      <div className="mobile-preference-row">
        <span>Aide</span>
        <button type="button" className="btn btn-secondary" onClick={onOpenHelp}>Centre d’aide</button>
      </div>
      {cloudUser && <div className="mobile-preference-account">
        <span>{cloudUser.email}</span>
        <button type="button" className="btn btn-secondary" onClick={handleSignOut} disabled={signingOut} aria-busy={signingOut}>
          {signingOut && <span className="button-spinner" aria-hidden="true" />}
          {signingOut ? "Déconnexion…" : "Se déconnecter"}
        </button>
      </div>}
    </section>
  );
}
