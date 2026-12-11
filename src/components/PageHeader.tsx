import type { LucideIcon } from "lucide-react";

/** Har screen ka upar wala title, icon ke sath */
export function PageHeader({ icon: Icon, title, sub, children }: { icon: LucideIcon; title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/30">
        <Icon className="h-6 w-6" />
      </span>
      <div className="mr-auto">
        <h1 className="text-xl font-bold tracking-tight text-stone-900">{title}</h1>
        {sub && <div className="text-sm text-stone-500">{sub}</div>}
      </div>
      {children}
    </div>
  );
}

/** Sirf icon + title (jab buttons pehle se ek row me hon) */
export function PageTitle({ icon: Icon, title, sub }: { icon: LucideIcon; title: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="mr-auto flex items-center gap-3">
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/30">
        <Icon className="h-6 w-6" />
      </span>
      <div>
        <h1 className="text-xl font-bold tracking-tight text-stone-900">{title}</h1>
        {sub && <div className="text-sm text-stone-500">{sub}</div>}
      </div>
    </div>
  );
}
