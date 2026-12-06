import test from "node:test";
import assert from "node:assert/strict";
import { dom } from "./dom-mock.ts";
import React, { useRef } from "react";
import { render, cleanup, fireEvent } from "@testing-library/react";
import { useWorkspaceMotion, workspaceMotionTargets } from "../src/components/layout/useWorkspaceMotion.ts";

const calls: { frames: Keyframe[]; cancelled: boolean }[] = [];
const preference = new window.EventTarget() as MediaQueryList;
Object.defineProperty(preference, "matches", { value: false, writable: true });
const originalMatchMedia = window.matchMedia;
const originalAnimate = window.HTMLElement.prototype.animate;

test.beforeEach(() => {
  calls.length = 0;
  Object.defineProperty(preference, "matches", { value: false, writable: true });
  window.matchMedia = () => preference;
  window.HTMLElement.prototype.animate = function(frames) {
    const call = { frames: frames as Keyframe[], cancelled: false };
    calls.push(call);
    return { cancel() { call.cancelled = true; } } as Animation;
  };
});
test.afterEach(() => {
  cleanup();
  window.matchMedia = originalMatchMedia;
  window.HTMLElement.prototype.animate = originalAnimate;
});
test.after(() => dom.window.close());

function Workspace({ view }: { view: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useWorkspaceMotion(ref, view);
  return <div ref={ref} data-testid="workspace"><section key={view}><input aria-label="Saisie" /></section></div>;
}

test("page transitions leave fixed dialogs and their ancestors untouched", () => {
  const root = document.createElement("div");
  root.innerHTML = '<div id="content"><section id="table"></section><div class="modal active"><form></form></div></div><div class="modal-backdrop"></div><div hidden></div><div style="display:none"></div>';
  assert.deepEqual(workspaceMotionTargets(root).map(el => el.id), ["table"]);
});

test("only navigation starts motion; direction follows the sections; interrupted pages cancel", () => {
  const { rerender } = render(<Workspace view="activities" />);
  assert.equal(calls.length, 0);
  rerender(<Workspace view="settings" />);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].frames[0].translate, "12px 0");
  rerender(<Workspace view="settings" />);
  assert.equal(calls.length, 1);
  rerender(<Workspace view="activities" />);
  assert.equal(calls[0].cancelled, true);
  assert.equal(calls[1].frames[0].translate, "-12px 0");
});

test("typing or clicking immediately takes priority over page motion", () => {
  const { rerender, getByLabelText } = render(<Workspace view="activities" />);
  rerender(<Workspace view="settings" />);
  fireEvent.keyDown(getByLabelText("Saisie"), { key: "a" });
  assert.equal(calls[0].cancelled, true);
  rerender(<Workspace view="backup" />);
  fireEvent.pointerDown(getByLabelText("Saisie"));
  assert.equal(calls[1].cancelled, true);
});

test("reduced motion prevents navigation animation and cancels one already running", () => {
  const { rerender } = render(<Workspace view="activities" />);
  rerender(<Workspace view="settings" />);
  Object.defineProperty(preference, "matches", { value: true });
  preference.dispatchEvent(new window.Event("change"));
  assert.equal(calls[0].cancelled, true);
  rerender(<Workspace view="backup" />);
  assert.equal(calls.length, 1);
});

test("dashboard retains its own animation, unmount cancels pending motion", () => {
  const { rerender, unmount } = render(<Workspace view="activities" />);
  rerender(<Workspace view="dashboard" />);
  assert.equal(calls.length, 0);
  rerender(<Workspace view="backup" />);
  unmount();
  assert.equal(calls[0].cancelled, true);
});

test("navigation still works without the animation API", () => {
  window.HTMLElement.prototype.animate = undefined as unknown as typeof originalAnimate;
  const { rerender, getByLabelText } = render(<Workspace view="activities" />);
  rerender(<Workspace view="backup" />);
  assert.ok(getByLabelText("Saisie"));
  assert.equal(calls.length, 0);
});
