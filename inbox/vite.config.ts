import { defineConfig } from "vite-plus";

export default defineConfig({
  build: { outDir: "dist/client" },
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
