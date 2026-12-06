import test from "node:test";
import assert from "node:assert/strict";
import { dom } from "./dom-mock.ts";
import "./indexeddb-mock.ts";

test.after(() => dom.window.close());

(globalThis as any).localStorage = {
  store: {} as Record<string, string>,
  getItem(key: string) { return this.store[key] || null; },
  setItem(key: string, value: string) { this.store[key] = String(value); },
  removeItem(key: string) { delete this.store[key]; },
  clear() { this.store = {}; }
};

import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { setAppState, appState } from "../src/state/state.ts";
import { SettingsView } from "../src/components/settings/view.tsx";
import { Modal } from "../src/components/settings/common.tsx";
import { enableCloudMode, disableCloudMode } from "../src/state/cloud-store.ts";

function baseState(overrides: any = {}) {
  return {
    settings: {
      theme: "dark",
      rooms: [],
      departments: [],
      accounts: [],
      last_backup_date: "",
      backup_reminder_days: 7,
      salaries: [],
      services: [],
      global_tasks: [],
      schedulable_tasks: []
    },
    activities: [],
    favorites: [],
    selected_year: "2025-2026",
    selected_quarters: [1, 2, 3, 4],
    ...overrides
  };
}

test.beforeEach(() => {
  setAppState(baseState());
  localStorage.clear();
  document.body.innerHTML = `<div id="toast-container"></div>`;
});

test.afterEach(() => cleanup());

test("an open configuration form cannot overwrite a remote configuration change", () => {
  enableCloudMode({uid: "test", email: "test@example.test", role: "full_access"});
  try {
    let submissions = 0;
    const { container, rerender } = render(<Modal id="test-config" titleId="test-title" title="Configuration" isOpen onClose={() => {}} onSubmit={() => { submissions++; }}><input /></Modal>);
    appState.settings.departments = ["Modification distante"];
    fireEvent.click(container.querySelector(".modal-footer .btn-primary")!);
    assert.equal(submissions, 0);
    assert.match(container.querySelector('[role="alert"]')!.textContent!, /configuration a changé/);
    rerender(<Modal id="test-config" titleId="test-title" title="Configuration" isOpen={false} onClose={() => {}} onSubmit={() => { submissions++; }}><input /></Modal>);
    rerender(<Modal id="test-config" titleId="test-title" title="Configuration" isOpen onClose={() => {}} onSubmit={() => { submissions++; }}><input /></Modal>);
    fireEvent.click(container.querySelector(".modal-footer .btn-primary")!);
    assert.equal(submissions, 1);
  } finally { disableCloudMode(); }
});

test("configuration records open from the keyboard and selected sections are announced", () => {
  setAppState(baseState({ settings: { ...baseState().settings, accounts: [{ code: "4100", description: "Locations" }] } }));
  const { container, getByRole } = render(<SettingsView command={{ seq: 0, type: "closeAll" }} />);
  assert.equal(getByRole("button", { name: "Comptes GL" }).getAttribute("aria-pressed"), "true");
  const row = container.querySelector(".settings-list-item")!;
  assert.equal(row.getAttribute("tabindex"), "0");
  fireEvent.keyDown(row, { key: "Enter" });
  assert.equal(JSON.parse(localStorage.getItem("outil_marie_settings_ui")!).modal.key, "4100");
});

test("SettingsView renders sidebar tabs and default active panel", () => {
  const { getByText } = render(<SettingsView command={{ seq: 0, type: "closeAll" }} />);
  
  assert.ok(getByText("Comptes GL"));
  assert.ok(getByText("Salles & Tarifs"));
  assert.ok(getByText("Départements"));
  
  // Default tab is accounts
  const accountsTab = getByText("Comptes GL");
  assert.ok(accountsTab.className.includes("active"));
});

test("SettingsView switches tabs on click", () => {
  const { getByText } = render(<SettingsView command={{ seq: 0, type: "closeAll" }} />);
  
  const taxesTab = getByText("Taxes", { selector: "button" });
  fireEvent.click(taxesTab);
  
  assert.ok(taxesTab.className.includes("active"));
  
  const savedUi = JSON.parse(localStorage.getItem("outil_marie_settings_ui")!);
  assert.equal(savedUi.tab, "taxes");
});

test("SettingsView responds to commands", async () => {
  const { rerender, getByText } = render(<SettingsView command={{ seq: 1, type: "openPanel", panel: "salaries" }} />);
  
  const salariesTab = getByText("Main-d'oeuvre");
  assert.ok(salariesTab.className.includes("active"));
  
  // Test openAccountModal command
  rerender(<SettingsView command={{ seq: 2, type: "openAccountModal", code: "1234" }} />);
  const accountsTab = getByText("Comptes GL");
  assert.ok(accountsTab.className.includes("active"));
  
  // Test closeAll command
  rerender(<SettingsView command={{ seq: 3, type: "closeAll" }} />);
  const savedUi = JSON.parse(localStorage.getItem("outil_marie_settings_ui")!);
  assert.equal(savedUi.modal, null);
});

test("SettingsView restores initial tab and modal from localStorage", () => {
  localStorage.setItem(
    "outil_marie_settings_ui",
    JSON.stringify({ tab: "departments", modal: { panel: "departments", key: "ACEECJ" } })
  );
  
  const { getByText, container } = render(<SettingsView command={{ seq: 0, type: "closeAll" }} />);
  
  const deptTab = getByText("Départements");
  assert.ok(deptTab.className.includes("active"));
  
  // Modal should be open with the saved department
  const modalTitle = container.querySelector("#dept-modal-title");
  assert.ok(modalTitle);
  assert.match(modalTitle!.textContent!, /Modifier/);
});


test("mobile settings selector reaches all eight sections", () => {
  const ui = render(<SettingsView mobile />);
  const selector = ui.getByRole("combobox", { name: "Rubrique" });
  assert.equal(selector.querySelectorAll("option").length, 8);
  fireEvent.change(selector, { target: { value: "salaries" } });
  assert.ok(ui.getByRole("button", { name: "+ Ajouter un emploi" }));
  fireEvent.change(selector, { target: { value: "accounts" } });
  assert.ok(ui.getByRole("button", { name: "+ Ajouter un compte" }));
});
