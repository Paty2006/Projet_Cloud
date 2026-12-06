import { useEffect } from "react";

/** Hierarchy first: figures, chart headings, then legends. No whole-page fade. */
export function useDashboardMotion(section: string) {
  useEffect(() => {
    const root = document.getElementById(`dashboard-${section}`);
    if (!root || typeof IntersectionObserver === "undefined") return;
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (media?.matches) return;
    const animations = new Set<Animation>();
    const stop = () => { animations.forEach(animation => animation.cancel()); animations.clear(); };
    const observer = new IntersectionObserver(entries => {
      entries.filter(entry => entry.isIntersecting).forEach((entry, index) => {
        observer.unobserve(entry.target);
        if (media?.matches || !entry.target.animate) return;
        const isFigure = entry.target.matches(".stat-card");
        const animation = entry.target.animate([
          { opacity: 0, transform: `translateY(${isFigure ? 12 : 6}px)` },
          { opacity: 1, transform: "translateY(0)" }
        ], { duration: isFigure ? 400 : 250, delay: Math.min(index * 40, 160), easing: "cubic-bezier(.22,1,.36,1)" });
        animations.add(animation);
        animation.onfinish = () => animations.delete(animation);
      });
    }, { threshold: 0.2 });
    root.querySelectorAll(".stat-card, .chart-heading, .chart-header, .billing-chart-legend").forEach(element => {
      if (!element.matches(".chart-heading") || !element.closest(".chart-header")) observer.observe(element);
    });
    const reduced = () => { if (media?.matches) { observer.disconnect(); stop(); } };
    const focused = () => stop();
    media?.addEventListener?.("change", reduced);
    root.addEventListener("focusin", focused);
    return () => { observer.disconnect(); stop(); media?.removeEventListener?.("change", reduced); root.removeEventListener("focusin", focused); };
  }, [section]);
}
