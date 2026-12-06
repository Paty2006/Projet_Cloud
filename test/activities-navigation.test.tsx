import test from "node:test";
import assert from "node:assert/strict";
import "./indexeddb-mock.ts";
import { dom } from "./dom-mock.ts";
import React from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { setAppState } from "../src/state/state.ts";
import { createDemoState } from "../demo/fixtures.ts";
import { ActivitiesView } from "../src/components/activities/ActivitiesView.tsx";
import { ActivityRow } from "../src/components/activities/ActivityRow.tsx";

(globalThis as any).localStorage = window.localStorage;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
test.beforeEach(() => { localStorage.clear(); setAppState(createDemoState()); });
test.afterEach(() => cleanup());
test.after(() => dom.window.close());

test("secondary columns can be revealed without losing the activity search", () => {
  const { getByRole, queryByRole, container } = render(<ActivitiesView />);
  assert.equal(queryByRole("button", { name: /COBA COLL/ }), null);
  fireEvent.change(getByRole("textbox", { name: "Rechercher une activité" }), { target: { value: "Forum" } });
  const rows = container.querySelectorAll(".activity-row").length;
  assert.ok(rows > 0);
  const details = getByRole("button", { name: "Colonnes détaillées" });
  fireEvent.click(details);
  assert.equal(details.getAttribute("aria-pressed"), "true");
  assert.ok(getByRole("button", { name: /COBA COLL/ }));
  assert.equal(container.querySelectorAll(".activity-row").length, rows);
  fireEvent.click(details);
  assert.equal(queryByRole("button", { name: /COBA COLL/ }), null);
  assert.equal((getByRole("textbox", { name: "Rechercher une activité" }) as HTMLInputElement).value, "Forum");
});

test("pagination returns to the top of the list and replaces the rows", () => {
  const { container, getByRole } = render(<div className="view-container"><ActivitiesView /></div>);
  const view = container.querySelector<HTMLElement>(".view-container")!;
  const first = container.querySelector(".activity-open")!.textContent;
  view.scrollTop = 500;
  fireEvent.click(getByRole("button", { name: "Page suivante" }));
  assert.equal(view.scrollTop, 0);
  assert.notEqual(container.querySelector(".activity-open")!.textContent, first);
  fireEvent.click(getByRole("button", { name: "Page précédente" }));
  assert.equal(container.querySelector(".activity-open")!.textContent, first);
});

test("activity name is a native button opening the correct record once", () => {
  const act = createDemoState().activities[0];
  const opened: string[] = [];
  const { getByRole } = render(<table><tbody><ActivityRow act={act} isSelected={false}
    onOpen={id => opened.push(id)} onContextMenu={() => {}} onToggleSelect={() => {}} /></tbody></table>);
  fireEvent.click(getByRole("button", { name: act.name }));
  assert.deepEqual(opened, [act.id]);
});

test("mobile sorting and collapsed filters preserve the same search results", () => {
  const { getByRole, container } = render(<ActivitiesView />);
  fireEvent.change(getByRole("textbox", { name: "Rechercher une activité" }), { target: { value: "Forum" } });
  const names = () => Array.from(container.querySelectorAll(".activity-open"), el => el.textContent || "");
  const before = names();
  assert.ok(before.length > 1);
  fireEvent.click(getByRole("button", { name: "Filtrer et trier" }));
  fireEvent.change(getByRole("combobox", { name: "Trier les activités" }), { target: { value: "name:asc" } });
  const ascending = names();
  assert.deepEqual(ascending, [...ascending].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())));
  fireEvent.click(getByRole("button", { name: "Fermer les filtres" }));
  assert.deepEqual(names(), ascending);
  assert.equal((getByRole("textbox", { name: "Rechercher une activité" }) as HTMLInputElement).value, "Forum");
  assert.equal(container.querySelector("#activity-filter-options")?.classList.contains("is-mobile-open"), false);
  fireEvent.click(getByRole("button", { name: "Tout effacer" }));
  assert.equal((getByRole("textbox", { name: "Rechercher une activité" }) as HTMLInputElement).value, "");
  assert.ok(names().length >= before.length);
});

test("selecting an activity through its label toggles once and does not open it", () => {
  const activity = createDemoState().activities[0];
  const opened: string[] = [];
  const selected: string[] = [];
  const { getByRole, container } = render(<table><tbody><ActivityRow act={activity} isSelected={false}
    onOpen={id => opened.push(id)} onContextMenu={() => {}}
    onToggleSelect={(_, id) => selected.push(id)} /></tbody></table>);
  fireEvent.click(container.querySelector(".col-select label")!);
  assert.deepEqual(selected, [activity.id]);
  assert.deepEqual(opened, []);
  fireEvent.click(getByRole("checkbox"));
  assert.equal(selected.length, 2);
  assert.deepEqual(opened, []);
});
