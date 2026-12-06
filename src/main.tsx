import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { logError } from "./utils/logger.ts";
import { showToast } from "./utils/utils.ts";
import { loadDatabase } from "./state/state.ts";
import { getTheme } from "./state/settings-repository.ts";
import { applyTheme } from "./navigation.ts";
import type { User } from "firebase/auth";
import { isFirebaseConfigured } from "./firebase/config.ts";
import { AuthGate } from "./components/auth/AuthGate.tsx";
import { enableCloudMode } from "./state/cloud-store.ts";
import { setSignedInUserRole, type UserRole } from "./state/permissions.ts";

window.addEventListener("error", e => {
  logError("main", "erreur non gérée", e.error || e.message);
  showToast("Une erreur inattendue est survenue. Voir la console pour les détails.", "error");
});

window.addEventListener("unhandledrejection", e => {
  logError("main", "promesse rejetée non gérée", e.reason);
  showToast("Une erreur inattendue est survenue. Voir la console pour les détails.", "error");
});

// Shared (cloud) mode: called by AuthGate once a team member has signed in. Switches the data
// layer to Firestore, then loads the shared data before <App /> is rendered.
async function loadSharedDataForUser(user: User, role: UserRole): Promise<void> {
  setSignedInUserRole(role);
  enableCloudMode({ uid: user.uid, email: user.email || "", role });
  await loadDatabase();
  applyTheme(getTheme() || "dark");
}

document.addEventListener("DOMContentLoaded", async () => {
  const rootElement = document.getElementById("root");
  if (!rootElement) return;
  const root = createRoot(rootElement);

  if (isFirebaseConfigured()) {
    root.render(
      <React.StrictMode>
        <AuthGate onAuthenticated={loadSharedDataForUser}>
          <App />
        </AuthGate>
      </React.StrictMode>
    );
    return;
  }

  // Local-only mode (no Firebase config): original behavior, data in this browser's IndexedDB.
  // Blocking, in this order, before the first render: appState must hold real data (not
  // defaults) and the theme must be applied before React ever paints, or the app would flash
  // empty/default content and the wrong theme for a frame. Everything else the app used to wire
  // up here at startup (activity drawer/backup/reconciliation/calendar/datepicker handlers,
  // dropdown population, saved UI state) now happens in App.tsx's own mount effect instead —
  // it doesn't need to block the first paint, just to run once React has actually committed.
  await loadDatabase();
  applyTheme(getTheme() || "dark");
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
});
