import { defineConfig } from "drizzle-kit";

// Migrazioni generate dalla descrizione dei dati e conservate nel repository (ARCHITECTURE.md, «Verifica operativa»).
// Nuova migrazione: npm run migrazione. Migrazione scritta a mano (trigger, vincoli speciali): npm run migrazione -- --custom.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
});
