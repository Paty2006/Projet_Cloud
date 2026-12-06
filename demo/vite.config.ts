import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { dirname, resolve, normalize } from "node:path";
const root = fileURLToPath(new URL("../", import.meta.url));
const realDb = normalize(resolve(root, "src/state/db.ts"));
export default defineConfig(({ command }) => {
  if (command !== "serve") throw new Error("La démonstration est réservée au serveur de développement.");
  return {
    root,
    appType: "mpa",
    define: { "import.meta.env.VITE_LOCAL_ONLY": JSON.stringify("1"), "import.meta.env.VITE_DASHBOARD_DEMO": JSON.stringify("1") },
    plugins: [
      {
        name: "isolated-dashboard-demo",
        enforce: "pre",
        resolveId(source, importer) {
          if (importer && source.startsWith(".") && normalize(resolve(dirname(importer.split("?")[0]), source)) === realDb)
            return resolve(root, "demo/memory-db.ts");
        },
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            if (req.url === "/" || req.url === "/index.html") {
              res.statusCode = 302;
              res.setHeader("Location", "/demo/index.html");
              res.end();
              return;
            }
            next();
          });
        }
      },
      react()
    ],
    server: { host: "127.0.0.1", port: 5174, strictPort: true },
    cacheDir: "node_modules/.vite-demo"
  };
});
