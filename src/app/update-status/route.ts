import { isDev } from "@/server/developer";
import { updateStatus } from "@/server/update";

// Route, server action nahi: update ke baad naye build par bhi purana khula page isay padh sake
export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isDev())) return Response.json({ error: "Developer access required." }, { status: 403 });
  return Response.json(updateStatus());
}
