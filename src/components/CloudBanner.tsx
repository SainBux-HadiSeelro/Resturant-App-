"use client";
import { Globe } from "lucide-react";
import { getCloudInfo } from "@/server/actions";
import { useNow, usePoll } from "@/lib/hooks";
import { fmtDateTime } from "@/lib/dates";

/** Online website par sirf yeh screens (sab sirf dekhne ke liye) */
export const CLOUD_PAGES = ["/dashboard/", "/reports/", "/bills/", "/dues/", "/expenses/"];

function ago(ms: number): string {
  const m = Math.round(ms / 60000);
  if (m < 2) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

/** Online website: sirf dekhna, aur restaurant ka PC aakhri dafa kab online tha */
export function CloudBanner() {
  const { data } = usePoll(getCloudInfo, "cloud-info", 30000);
  const now = useNow(30000);
  const seen = data?.pcSeen ? Date.parse(data.pcSeen) : 0;
  const stale = !!data && (!seen || now - seen > 15 * 60000);
  return (
    <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 text-sm print:hidden ${stale ? "bg-amber-50 text-amber-900" : "bg-sky-50 text-sky-900"}`}>
      <Globe className="h-4 w-4 shrink-0" />
      <b>Online view</b>
      <span>· read only, changes are made on the restaurant PC</span>
      {data && (
        <span className="sm:ml-auto">
          {seen ? `Restaurant PC last online ${now ? ago(now - seen) : ""} (${fmtDateTime(new Date(seen))})` : "The restaurant PC has not sent data yet"}
          {stale && ". Newer bills appear when its internet is back."}
        </span>
      )}
    </div>
  );
}

export function NotOnline() {
  return (
    <div className="mx-auto mt-16 max-w-sm rounded-2xl border border-stone-200 bg-white p-8 text-center text-stone-500 shadow-sm">
      <Globe className="mx-auto mb-3 h-8 w-8 text-stone-300" />
      This screen works only on the restaurant PC. The online view shows the dashboard, reports, bills, dues and expenses.
    </div>
  );
}
