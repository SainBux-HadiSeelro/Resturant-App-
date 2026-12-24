/** Server chalte hi roz ka khudkar backup shuru */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { startBackups } = await import("./server/backup");
    startBackups();
  }
}
