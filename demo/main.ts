import { MemoryStorage } from "./memory-storage.ts";
if (!import.meta.env.DEV || import.meta.env.VITE_DASHBOARD_DEMO !== "1") {
  document.getElementById("root")!.textContent = "Lancez npm run dev:demo pour ouvrir la démonstration isolée.";
} else {
  Object.defineProperty(window, "localStorage", { value: new MemoryStorage(), configurable: true });
  Object.defineProperty(window, "sessionStorage", { value: new MemoryStorage(), configurable: true });
  import("./workspace.tsx").catch(() => {
    document.getElementById("root")!.textContent = "Impossible d’ouvrir la démonstration. Consultez le terminal du serveur de démo.";
  });
}
