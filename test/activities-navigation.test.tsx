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
