/** Wordt één keer uitgevoerd wanneer de server start. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Tijdens `next build` is er geen server en hoeft er niets verwerkt te worden.
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  const { startWorker } = await import("@/server/convert/queue");
  startWorker();
}
