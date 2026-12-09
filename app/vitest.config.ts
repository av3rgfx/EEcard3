import { defineConfig } from "vitest/config";
import { AMBIENTE_DELLA_PROVA } from "./prova/ambiente-app.ts";

// Senza il plugin di React Router: le prove delle regole girano su Node, con PostgreSQL 17.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    env: { ...AMBIENTE_DELLA_PROVA },
  },
});
