import { fileURLToPath } from "node:url";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { strumentiDelTelefono } from "./strumenti-del-telefono.ts";

export default defineConfig({
  plugins: [tailwindcss(), reactRouter(), strumentiDelTelefono()],
  resolve: {
    // scanic ha anche un rilevatore «intelligente», che non si usa e che scaricherebbe il suo modello da un altro sito: nell'app non entra.
    alias: [{ find: "./scanic-mlDetector.js", replacement: fileURLToPath(new URL("src/lavoro/scanic-senza-rilevatore.ts", import.meta.url)) }],
  },
  // Le licenze di ciò che il telefono scarica, in /licenze.md. Quelle dei file serviti così come sono le aggiunge «strumentiDelTelefono».
  build: { license: { fileName: "licenze.md" } },
});
