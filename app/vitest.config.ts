import { defineConfig } from "vitest/config";

// Senza il plugin di React Router: le prove delle regole girano su Node, con PostgreSQL 17.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
  },
});
