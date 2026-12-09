import type { Config } from "@react-router/dev/config";

// Pagine fatte dal server (ARCHITECTURE.md, «Linguaggio, framework e componenti»).
// La costruzione di prova (CONNETTO_PROVA=1) va in una cartella sua, così quella di produzione resta pulita.
export default {
  appDirectory: "src",
  ssr: true,
  buildDirectory: process.env.CONNETTO_PROVA === "1" ? "build-prova" : "build",
} satisfies Config;
