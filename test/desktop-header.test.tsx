import test from "node:test";
import assert from "node:assert/strict";
import "./indexeddb-mock.ts";
import { dom } from "./dom-mock.ts";
import React from "react";
import { registerHooks } from "node:module";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { usePageScroll } from "../src/components/layout/usePageScroll.ts";
import { resetPageScroll } from "../src/components/layout/page-scroll.ts";
// Vite normally handles image imports used by the navigation component.
registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".png")) return { format: "module", source: `export default ${JSON.stringify(url)}`, shortCircuit: true };
    return nextLoad(url, context);
  }
});
const { Header } = await import("../src/components/layout/Header.tsx");

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as any).localStorage = window.localStorage;
let width = 1280;
window.matchMedia = ((query: string) => ({
  matches: query.includes("min-width: 901px") ? width >= 901 : width <= 640,
  addEventListener() {}, removeEventListener() {}
})) as unknown as typeof window.matchMedia;

function Workspace({ view = "dashboard" }) {
  const viewRef = usePageScroll(view);
  return <main className="main-content">
    <Header currentView={view} onSelectView={() => {}} />
    <div className="view-container" ref={viewRef}><div className="table-responsive" /></div>
  </main>;
}
function scroll(element: HTMLElement, top: number) {
  element.scrollTop = top;
  fireEvent.scroll(element);
}
test.beforeEach(() => { width = 1280; });
test.afterEach(() => cleanup());
test.after(() => dom.window.close());

test("desktop scrolling never hides, compacts or recreates the header controls", () => {
  const { container, getByRole } = render(<Workspace />);
  const main = container.querySelector<HTMLElement>("main")!;
  const header = container.querySelector("header")!;
  const input = getByRole("searchbox") as HTMLInputElement;
  const year = getByRole("combobox", { name: "Année financière" });
  const action = container.querySelector("#add-activity-btn-quick");
  fireEvent.change(input, { target: { value: "Salle" } });
  for (const top of [1, 300, 299, 0]) {
    scroll(main, top);
    assert.equal(header.className, "top-bar");
    assert.equal(header.hasAttribute("inert"), false);
    assert.equal(header.hasAttribute("aria-hidden"), false);
    assert.equal(getByRole("searchbox"), input);
    assert.equal(input.value, "Salle");
    assert.equal(getByRole("combobox", { name: "Année financière" }), year);
    assert.equal(container.querySelector("#add-activity-btn-quick"), action);
    assert.equal(main.scrollTop, top);
  }
});

test("switching any of the six sections resets the main scroll without a spacer", () => {
  const { container, rerender } = render(<Workspace />);
  const main = container.querySelector<HTMLElement>("main")!;
  const view = container.querySelector<HTMLElement>(".view-container")!;
  for (const section of ["activities", "validation", "account-report", "settings", "backup", "dashboard"]) {
    scroll(main, 340);
    rerender(<Workspace view={section} />);
    assert.equal(main.scrollTop, 0);
    assert.equal(view.style.getPropertyValue("--header-scroll-reserve"), "");
  }
});

test("pagination resets the desktop main column rather than just the nested view", () => {
  const { container } = render(<Workspace view="activities" />);
  const main = container.querySelector<HTMLElement>("main")!;
  const view = container.querySelector<HTMLElement>(".view-container")!;
  main.scrollTop = 450;
  view.scrollTop = 30;
  resetPageScroll(container.querySelector(".table-responsive"));
  assert.equal(main.scrollTop, 0);
  assert.equal(view.scrollTop, 0);
});

test("phone and tablet retain their respective scroll containers", () => {
  const { container } = render(<Workspace />);
  const main = container.querySelector<HTMLElement>("main")!;
  const view = container.querySelector<HTMLElement>(".view-container")!;
  width = 390;
  main.scrollTop = 200;
  resetPageScroll(view);
  assert.equal(main.scrollTop, 0);
  width = 768;
  main.scrollTop = 200;
  view.scrollTop = 100;
  resetPageScroll(view);
  assert.equal(view.scrollTop, 0);
  assert.equal(main.scrollTop, 200);
});
