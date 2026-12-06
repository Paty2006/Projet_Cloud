import test from "node:test";
import assert from "node:assert/strict";
import "./indexeddb-mock.ts";
import { dom } from "./dom-mock.ts";
import React from "react";
import { PropertySymbol, type HTMLElement as HappyElement } from "happy-dom";
import { registerHooks } from "node:module";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { canAccessView, setSignedInUserRole } from "../src/state/permissions.ts";
import { resetPageScroll } from "../src/components/layout/page-scroll.ts";
import { trapFocus } from "../src/utils/focus-trap.ts";
registerHooks({ load(url, context, nextLoad) {
  if (url.endsWith(".png")) return { format: "module", source: `export default ${JSON.stringify(url)}`, shortCircuit: true };
  return nextLoad(url, context);
} });
const { MobileNavigation } = await import("../src/components/layout/MobileNavigation.tsx");
const { Header } = await import("../src/components/layout/Header.tsx");
const { MobilePreferences } = await import("../src/components/settings/MobilePreferences.tsx");
const { enableCloudMode, disableCloudMode } = await import("../src/state/cloud-store.ts");
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as any).localStorage = window.localStorage;
test.beforeEach(() => setSignedInUserRole("full_access"));
test.afterEach(() => { cleanup(); setSignedInUserRole(null); disableCloudMode(); });
test.after(() => dom.window.close());

test("all six destinations remain labeled and navigate with their original IDs", () => {
  const selected: string[] = [];
  const { getByRole, container, rerender } = render(<MobileNavigation currentView="dashboard" onSelectView={id => selected.push(id)} />);
  assert.deepEqual(Array.from(container.querySelectorAll("button span"), el => el.textContent),
    ["Bilan", "Activités", "Contrôle GL", "Grand livre", "Réglages", "Données"]);
  for (const button of container.querySelectorAll("button")) fireEvent.click(button);
  assert.deepEqual(selected, ["dashboard", "activities", "validation", "account-report", "settings", "backup"]);
  assert.equal(getByRole("button", { name: "Tableau de bord" }).getAttribute("aria-current"), "page");
  rerender(<MobileNavigation currentView="settings" onSelectView={() => {}} />);
  assert.equal(getByRole("button", { name: "Configuration" }).getAttribute("aria-current"), "page");
  assert.equal(container.querySelectorAll('[aria-current="page"]').length, 1);
});

test("read-only members get personal preferences without business settings permission", () => {
  setSignedInUserRole("dashboard_only");
  const { container } = render(<MobileNavigation currentView="dashboard" onSelectView={() => {}} />);
  assert.equal(container.querySelectorAll("button").length, 2);
  assert.equal(container.querySelectorAll("button")[1].getAttribute("aria-label"), "Réglages personnels");
  assert.equal(canAccessView("settings"), false);
  assert.equal(container.querySelector("button")?.getAttribute("aria-label"), "Tableau de bord");
});

test("a dialog makes the bottom navigation unavailable", async () => {
  const { container } = render(<><MobileNavigation currentView="dashboard" onSelectView={() => {}} /><div className="drawer" /></>);
  const nav = container.querySelector("nav")!;
  // Happy DOM 20.10.6: src/mutation-observer/MutationObserverListener.ts:43
  // stores each mutation reporter only in a WeakRef.
  // Retain those reporters until this test ends, as a real observer does.
  // Otherwise GC can silently stop notifications between opening and closing.
  const mutationReporters = (document.body as unknown as HappyElement)[PropertySymbol.mutationListeners]
    .map(listener => listener.callback.deref());
  assert.ok(mutationReporters.length > 0);
  act(() => { container.querySelector(".drawer")!.classList.add("active"); });
  await waitFor(() => {
    assert.equal(nav.getAttribute("aria-hidden"), "true");
    assert.equal(nav.hasAttribute("inert"), true);
  }, { timeout: 5000 });
  // --expose-gc makes the dependency regression reproducible without CPU load.
  await new Promise<void>(resolve => setImmediate(resolve));
  globalThis.gc?.();
  act(() => { container.querySelector(".drawer")!.classList.remove("active"); });
  await waitFor(() => {
    assert.equal(nav.hasAttribute("inert"), false);
    assert.equal(nav.hasAttribute("aria-hidden"), false);
  }, { timeout: 5000 });
  assert.ok(mutationReporters.every(reporter => typeof reporter === "function"));
});

test("phone navigation resets the main scroll while desktop keeps its own container", () => {
  const original = window.matchMedia;
  let mobile = true;
  window.matchMedia = (() => ({ matches: mobile })) as unknown as typeof window.matchMedia;
  try {
    const { container } = render(<main className="main-content"><div className="view-container"><button>Page suivante</button></div></main>);
    const main = container.querySelector("main")!;
    const view = container.querySelector<HTMLElement>(".view-container")!;
    main.scrollTop = 650;
    view.scrollTop = 70;
    resetPageScroll(container.querySelector("button"));
    assert.equal(main.scrollTop, 0);
    assert.equal(view.scrollTop, 0);
    mobile = false;
    main.scrollTop = 500;
    view.scrollTop = 200;
    resetPageScroll(view);
    assert.equal(main.scrollTop, 500);
    assert.equal(view.scrollTop, 0);
  } finally { window.matchMedia = original; }
});

test("account focus trap skips navigation marked inert", () => {
  const { container } = render(<aside><nav inert><button>Section masquée</button></nav><button>Aide</button><button>Fermer</button></aside>);
  const aside = container.querySelector("aside")!;
  const trap = trapFocus(aside);
  assert.equal(document.activeElement?.textContent, "Aide");
  trap.deactivate();
});

test("keyboard-sized visual viewport hides navigation only while editing", async () => {
  const original = window.visualViewport;
  const viewport = new window.EventTarget() as unknown as VisualViewport;
  Object.defineProperty(viewport, "height", { value: window.innerHeight - 250, configurable: true });
  Object.defineProperty(window, "visualViewport", { value: viewport, configurable: true });
  try {
    const { container, getByRole } = render(<><MobileNavigation currentView="dashboard" onSelectView={() => {}} /><input aria-label="Recherche" /></>);
    const nav = container.querySelector("nav")!;
    assert.equal(nav.hasAttribute("inert"), false);
    act(() => getByRole("textbox").focus());
    assert.equal(nav.hasAttribute("inert"), true);
    act(() => {
      Object.defineProperty(viewport, "height", { value: window.innerHeight, configurable: true });
      viewport.dispatchEvent(new window.Event("resize"));
    });
    assert.equal(nav.hasAttribute("inert"), false);
  } finally { Object.defineProperty(window, "visualViewport", { value: original, configurable: true }); }
});


test("header has no burger or account menu trigger", () => {
  const { container, queryByRole } = render(<Header currentView="dashboard" onSelectView={() => {}} />);
  assert.equal(container.querySelector(".mobile-nav-btn"), null);
  assert.equal(queryByRole("button", { name: "Compte et aide" }), null);
});

test("personal settings expose working help and account exit without business panels", () => {
  setSignedInUserRole("dashboard_only");
  enableCloudMode({ uid: "mobile-reader", email: "reader@example.test", role: "dashboard_only" });
  let opened = 0;
  const { getByRole, container } = render(<MobilePreferences onOpenHelp={() => { opened++; }} />);
  assert.ok(getByRole("button", { name: /Mode (clair|sombre)/ }));
  fireEvent.click(getByRole("button", { name: "Centre d’aide" }));
  assert.equal(opened, 1);
  assert.ok(getByRole("button", { name: "Se déconnecter" }));
  assert.ok(container.textContent?.includes("reader@example.test"));
  assert.equal(container.querySelector(".settings-container"), null);
  assert.equal(canAccessView("settings"), false);
});
