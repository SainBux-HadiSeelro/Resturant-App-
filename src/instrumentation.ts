/** Server chalte hi roz ka khudkar backup shuru */
export async function register() {
  // Online website (POS_CLOUD=1 ya Vercel) par backup nahi: wahan data sirf dekhne ke liye hai
  const cloud = ["1", "true", "yes"].includes(String(process.env.POS_CLOUD ?? "").trim().toLowerCase()) || process.env.VERCEL === "1";
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build" && !cloud) {
    const { startBackups } = await import("./server/backup");
    startBackups();
  }
}
