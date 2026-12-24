import { devLogout } from "@/server/developer";

// Developer screen chhodte hi (tab band, back, doosri screen) browser yahan beacon bhejta hai
export const dynamic = "force-dynamic";

export async function POST() {
  await devLogout();
  return new Response(null, { status: 204 });
}
