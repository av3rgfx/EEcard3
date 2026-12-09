import { defineConfig } from "vitest/config";

// Controlli di velocità delle pagine sull'app costruita (npm run build prima) e sui dati grandi
// (DATABASE_URL verso eecard_grande, dal comando unico npm run ambiente). Un file alla volta: i tempi non si disturbano.
export default defineConfig({
  test: {
    include: ["velocita/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
  },
});
