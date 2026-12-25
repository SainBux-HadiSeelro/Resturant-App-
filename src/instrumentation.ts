/** Server chalte hi roz ka khudkar backup shuru */
export async function register() {
  // Online website (POS_CLOUD=1) par backup nahi: wahan data sirf dekhne ke liye hai
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build" && process.env.POS_CLOUD !== "1") {
    const { startBackups } = await import("./server/backup");
    startBackups();
  }
}
