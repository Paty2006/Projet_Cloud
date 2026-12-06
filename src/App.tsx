import React, { useEffect } from "react";
import { Sidebar } from "./components/layout/Sidebar.tsx";
import { MobileNavigation } from "./components/layout/MobileNavigation.tsx";
import { resetPageScroll } from "./components/layout/page-scroll.ts";
import { Header } from "./components/layout/Header.tsx";
import { usePageScroll } from "./components/layout/usePageScroll.ts";
import { useWorkspaceMotion } from "./components/layout/useWorkspaceMotion.ts";
import { HelpCenterModal } from "./components/layout/HelpCenterModal.tsx";
import { DashboardView } from "./components/dashboard-view.tsx";
import { ActivitiesView } from "./components/activities/ActivitiesView.tsx";
import { ActivityDrawer } from "./components/activities/ActivityDrawer.tsx";
import { ReconciliationView } from "./components/reconciliation-view.tsx";
import { SettingsView } from "./components/settings/view.tsx";
import { useSettingsCommand } from "./components/settings/mount.ts";
import { CalendarModal, useCalendarCommand, initCalendarModal, initViewCalendarButtons } from "./components/calendar-view.tsx";
import { AccountReportView } from "./components/account-report/AccountReportView.tsx";
import { BackupView } from "./components/backup/BackupView.tsx";
import { GlobalModals } from "./components/modals/GlobalModals.tsx";
import { checkBackupReminder } from "./services/backup/reminder.ts";
import { initAutoBackup } from "./services/backup/auto-backup.ts";
import { initBackupHandlers } from "./services/backup/index.ts";
import { openActivityDrawer, initActivityDetailsModal, initTaxOverrideModal } from "./activities-dom/financials.ts";
import { getSavedDrawerUiState } from "./activities-dom/financials.ts";
import { initFormHandlers, initNewActivityModal } from "./activities-dom/form.ts";
import { initReconciliationHandlers } from "./components/reconciliation-mount.ts";
import { initCustomDatepickers } from "./activities-dom/datepicker.ts";
import { initActivitiesSort } from "./activities-dom/history/index.ts";
import { logError } from "./utils/logger.ts";
import { restoreUiState } from "./state/state.ts";
import { getActivities } from "./state/activities-repository.ts";
import { populateDropdowns } from "./navigation.ts";
import { useCurrentView, setCurrentView } from "./state/view-state.ts";
import { getCurrentUserRole, canAccessView } from "./state/permissions.ts";
import { MobilePreferences } from "./components/settings/MobilePreferences.tsx";

// Fire-and-forget: not needed for the app to be usable, so it doesn't block mounting.
async function requestPersistentStorage() {
  try {
    if (!navigator.storage?.persist) return;
    const alreadyPersisted = await navigator.storage.persisted?.();
    if (alreadyPersisted) return;
    await navigator.storage.persist();
  } catch (e) {
    logError("main", "demande de stockage persistant", e);
  }
}

export const App: React.FC = () => {
  const currentView = useCurrentView();
  const [mobile, setMobile] = React.useState(() => window.matchMedia("(max-width: 900px)").matches);
  const [personalSettingsOpen, setPersonalSettingsOpen] = React.useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 900px)");
    const update = () => { setMobile(media.matches); if (!media.matches) setPersonalSettingsOpen(false); };
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  // Guards against the persisted/restored view (localStorage, a search/quick-access jump, a
  // keyboard shortcut) being one the current role can't see — falls back to the dashboard rather
  // than rendering nothing. Doesn't touch currentView/view-state.ts itself, just what gets
  // rendered/highlighted, so nothing here changes today while every role is "full_access".
  const effectiveView = mobile && personalSettingsOpen && !canAccessView("settings", getCurrentUserRole())
    ? "preferences"
    : canAccessView(currentView, getCurrentUserRole()) ? currentView : "dashboard";
  const viewRef = usePageScroll(effectiveView);
  useWorkspaceMotion(viewRef, effectiveView);
  const settingsCommand = useSettingsCommand();
  const calendarCommand = useCalendarCommand();
  const [isHelpOpen, setIsHelpOpen] = React.useState(false);
  const handleSelectView = (view: string) => {
    resetPageScroll();
    const personalOnly = mobile && view === "settings" && !canAccessView("settings", getCurrentUserRole());
    setPersonalSettingsOpen(personalOnly);
    if (!personalOnly) setCurrentView(view);
    requestAnimationFrame(() => {
      if (!document.querySelector(".drawer.active, .modal.active")) document.getElementById("view-title")?.focus({ preventScroll: true });
    });
  };

  // One-time wiring for the legacy (non-React) modules still driving the activity drawer,
  // reconciliation, backup, calendar and datepicker DOM handlers — moved here from main.tsx so
  // that entry point can stay a plain createRoot().render(). Runs once after this first commit,
  // same order main.tsx used to call them in. Unlike main.tsx's ad-hoc "call right after
  // root.render()" ordering (which happened to work because React's initial commit is normally
  // synchronous, not because it's guaranteed to be), a useEffect here is guaranteed to run after
  // the DOM has actually committed.
  useEffect(() => {
    void requestPersistentStorage();
    initFormHandlers();
    initNewActivityModal();
    initActivityDetailsModal();
    initTaxOverrideModal();
    initReconciliationHandlers();
    initBackupHandlers();
    initCustomDatepickers();
    initCalendarModal();
    initViewCalendarButtons();

    populateDropdowns();
    restoreUiState();
    initActivitiesSort();
  }, []);

  useEffect(() => {
    checkBackupReminder();
    initAutoBackup();
  }, [currentView]);

  useEffect(() => {
    const activityId = new URLSearchParams(window.location.search).get("activity");
    if (activityId && getActivities().some(a => a.id === activityId && !a.deleted)) {
      setCurrentView("activities");
      openActivityDrawer(activityId);
    } else {
      const savedDrawer = getSavedDrawerUiState();
      if (savedDrawer && getActivities().some(a => a.id === savedDrawer.id && !a.deleted)) {
        setCurrentView("activities");
        openActivityDrawer(savedDrawer.id, null, savedDrawer.tab);
      }
    }
  }, []);

  return (
    <div className="app-container">
      {!mobile && <Sidebar
        currentView={effectiveView}
        onSelectView={handleSelectView}
        onOpenHelp={() => setIsHelpOpen(true)}
      />}

      <main className="main-content">
        <Header
          currentView={effectiveView}
          onSelectView={handleSelectView}
        />

        <div className="view-container" ref={viewRef}>
          {/* Backup notices scroll away with the content. */}
          <div id="backup-reminder-banner" className="backup-alert-banner" style={{ display: "none" }}>
            <div id="backup-alert-text" className="backup-alert-message"></div>
            <button
              id="backup-banner-action-btn"
              className="btn-warning-outline"
              style={{ whiteSpace: "nowrap" }}
              onClick={() => handleSelectView("backup")}
            >
              Sauvegarder maintenant
            </button>
          </div>

          {effectiveView === "dashboard" && <DashboardView onSelectView={handleSelectView} />}
          {effectiveView === "activities" && <ActivitiesView />}
          {effectiveView === "validation" && <ReconciliationView />}
          {effectiveView === "account-report" && <AccountReportView onSelectView={handleSelectView} />}
          {effectiveView === "settings" && <SettingsView command={settingsCommand} mobile={mobile} onOpenHelp={() => setIsHelpOpen(true)} />}
          {effectiveView === "preferences" && <MobilePreferences onOpenHelp={() => setIsHelpOpen(true)} />}
          {effectiveView === "backup" && <BackupView />}
        </div>
      </main>

      <MobileNavigation currentView={effectiveView} onSelectView={handleSelectView} />

      {/* Global Modals & Notifications */}
      <HelpCenterModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
      <GlobalModals />
      <ActivityDrawer />
      <CalendarModal command={calendarCommand} />
    </div>
  );
};
