import { join } from "node:path";
import react from "@vitejs/plugin-react";
import autoprefixer from "autoprefixer";
import tailwindcss from "tailwindcss";
import { defineConfig } from "vite";

export default defineConfig({
  base: "",
  root: "./src/ui",
  build: { outDir: join(import.meta.dirname, ".ntli/site/static/ui") },
  plugins: [react()],
  server: { strictPort: true },
  css: { postcss: { plugins: [autoprefixer, tailwindcss] } },
});
