import { useLayoutEffect, useRef, type RefObject } from "react";

const VIEW_ORDER = ["dashboard", "activities", "validation", "account-report", "settings", "preferences", "backup"];
const OVERLAYS = ".modal, .drawer, .modal-backdrop, .drawer-backdrop, [role='dialog']";

/** Never transform an ancestor of a fixed dialog: it would change its containing block. */
export function workspaceMotionTargets(root: HTMLElement): HTMLElement[] {
  return Array.from(root.children).flatMap(child => {
    if (!(child instanceof HTMLElement) || child.matches(OVERLAYS) || child.hidden || child.style.display === "none") return [];
    return child.querySelector(OVERLAYS) ? workspaceMotionTargets(child) : [child];
  });
}

/** Navigation is synchronous. Motion never delays rendering, focus or an application action. */
export function useWorkspaceMotion(rootRef: RefObject<HTMLDivElement | null>, view: string) {
  const previous = useRef(view);
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = view;
    const root = rootRef.current;
    // Dashboard already owns its KPI/chart choreography. Do not animate those twice.
    if (!root || from === view || view === "dashboard" || typeof root.animate !== "function") return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (preference.matches) return;
    const direction = VIEW_ORDER.indexOf(view) >= VIEW_ORDER.indexOf(from) ? 1 : -1;
    const animations = workspaceMotionTargets(root).map(target => target.animate([
      { opacity: 0, translate: `${direction * 12}px 0` },
      { opacity: 1, translate: "0 0" }
    ], { duration: 220, easing: "cubic-bezier(.22,1,.36,1)" }));
    const finish = () => animations.forEach(animation => animation.cancel());
    const onPreference = () => { if (preference.matches) finish(); };
    // The first interaction takes priority, including opening a fixed dialog mid-transition.
    root.addEventListener("pointerdown", finish, { capture: true, once: true });
    root.addEventListener("keydown", finish, { capture: true, once: true });
    preference.addEventListener("change", onPreference);
    return () => {
      finish();
      root.removeEventListener("pointerdown", finish, true);
      root.removeEventListener("keydown", finish, true);
      preference.removeEventListener("change", onPreference);
    };
  }, [rootRef, view]);
}
