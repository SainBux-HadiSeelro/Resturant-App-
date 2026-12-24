import { execSync } from "node:child_process";

// Build ke waqt ek dafa banta hai. Browser isay dekhta rehta hai: badal jaye to naya version aa gaya, page reload.
export const dynamic = "force-static";

function commit() {
  try {
    return execSync("git rev-parse --short HEAD", { windowsHide: true }).toString().trim();
  } catch {
    return "";
  }
}

const BUILD = { built: new Date().toISOString(), commit: commit() };

export function GET() {
  return Response.json(BUILD);
}
