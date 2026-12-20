import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["src/services/__tests__/setup.js"],
    exclude: ["**/node_modules/**", "**/dist/**"],
    css: false,
  },
});
