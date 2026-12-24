import { currentUser } from "@/server/auth";
import { updateStatus } from "@/server/update";

// Route, server action nahi: update ke baad naye build par bhi purana khula page isay padh sake
export const dynamic = "force-dynamic";

export async function GET() {
  const u = await currentUser();
  if (u?.role !== "owner") return Response.json({ error: "Only the owner can see updates." }, { status: 403 });
  return Response.json(updateStatus());
}
