import { useEffect, useRef, type RefObject } from "react";
import { Chart, type ChartConfiguration } from "chart.js/auto";

/** Keep dataset identities so filtering interpolates from the current plot. */
export function updateChartData(chart: Chart, config: ChartConfiguration) {
  chart.data.labels = config.data.labels;
  chart.data.datasets = config.data.datasets.map((next, index) => {
    const previous = chart.data.datasets[index];
    return previous && previous.label === next.label ? Object.assign(previous, next) : next;
  });
  chart.options = { ...config.options, animations: undefined };
  if (chart.options.animation) chart.options.animation = { ...chart.options.animation, delay: 0, duration: chart.options.animation.duration === 0 ? 0 : 300 };
  chart.config.plugins?.splice(0, chart.config.plugins.length, ...(config.plugins || []));
}

export function useChart(canvasRef: RefObject<HTMLCanvasElement | null>, buildConfig: () => ChartConfiguration) {
  const instance = useRef<Chart | null>(null);
  const signature = useRef("");
  useEffect(() => () => { instance.current?.destroy(); instance.current = null; }, []);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.closest("[hidden]")) return;
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const sync = (force = false) => {
      const config = buildConfig();
      const nextSignature = JSON.stringify(config);
      if (instance.current && (instance.current.config as ChartConfiguration).type !== config.type) {
        instance.current.destroy(); instance.current = null;
      }
      if (!instance.current) {
        const context = canvas.getContext("2d");
        if (!context) return;
        instance.current = new Chart(context, config);
      } else if (force || nextSignature !== signature.current) {
        updateChartData(instance.current, config);
        if (media?.matches) {
          instance.current.stop(); instance.current.options.animation = false;
          instance.current.update("none");
        } else instance.current.update();
      }
      signature.current = nextSignature;
    };
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { sync(); observer?.disconnect(); }
    }, { threshold: 0.1 });
    if (instance.current || !observer) sync(); else observer.observe(canvas);
    const motionChanged = () => sync(true);
    media?.addEventListener?.("change", motionChanged);
    return () => { observer?.disconnect(); media?.removeEventListener?.("change", motionChanged); };
  });
}
