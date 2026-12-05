import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The app is hosted on Firebase Hosting (see firebase.json), which serves it at the domain root
// (https://<project>.web.app/), so assets are referenced from "/".
export default defineConfig({
  base: "/",
  plugins: [react()],
  build: {
    rollupOptions: {
      onwarn(warning, warn) {
        if (warning.code === "INEFFECTIVE_DYNAMIC_IMPORT") return;
        warn(warning);
      }
    }
  }
});
