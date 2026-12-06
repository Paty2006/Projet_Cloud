import React, { useEffect, useRef, useState } from "react";
import { NAV_ITEMS } from "./Sidebar.tsx";
import { canAccessView, getCurrentUserRole } from "../../state/permissions.ts";

const LABELS: Record<string, string> = {
  dashboard: "Bilan", activities: "Activités", validation: "Contrôle GL",
  "account-report": "Grand livre", settings: "Réglages", backup: "Données"
};

export function MobileNavigation({ currentView, onSelectView }: {
  currentView: string;
  onSelectView: (view: string) => void;
}) {
  const navRef = useRef<HTMLElement>(null);
  const [suppressed, setSuppressed] = useState(false);
  const role = getCurrentUserRole();
  const personalOnly = !canAccessView("settings", role);
  const items = NAV_ITEMS.filter(item => canAccessView(item.id, role) || (personalOnly && item.id === "settings"));

  useEffect(() => {
    const viewport = window.visualViewport;
    const sync = () => {
      const focused = document.activeElement;
      const editing = focused?.matches("input:not([type=checkbox]):not([type=radio]), textarea, [contenteditable=true]");
      const keyboard = Boolean(editing && viewport && window.innerHeight - viewport.height > 120);
      const dialog = Boolean(document.querySelector(".drawer.active, .modal.active, .modal-backdrop.active"));
      setSuppressed(dialog || keyboard);
    };
    const observer = new window.MutationObserver(sync);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
    viewport?.addEventListener("resize", sync);
    document.addEventListener("focusin", sync);
    document.addEventListener("focusout", sync);
    sync();
    return () => {
      observer.disconnect();
      viewport?.removeEventListener("resize", sync);
      document.removeEventListener("focusin", sync);
      document.removeEventListener("focusout", sync);
    };
  }, []);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => {
      const height = nav.getBoundingClientRect().height;
      if (height) document.documentElement.style.setProperty("--mobile-nav-height", `${height}px`);
    };
    const observer = new window.ResizeObserver(measure);
    observer.observe(nav);
    measure();
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--mobile-nav-height");
    };
  }, []);

  const unavailable = suppressed;
  return (
    <nav ref={navRef} className="mobile-bottom-nav" aria-label="Sections principales"
      inert={unavailable || undefined} aria-hidden={unavailable || undefined}
      data-suppressed={unavailable || undefined} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map(item => (
        <button key={item.id} type="button" aria-label={personalOnly && item.id === "settings" ? "Réglages personnels" : item.label}
          aria-current={(currentView === "preferences" ? "settings" : currentView) === item.id ? "page" : undefined}
          onClick={() => onSelectView(item.id)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={item.iconPath} /></svg>
          <span>{LABELS[item.id]}</span>
        </button>
      ))}
    </nav>
  );
}
