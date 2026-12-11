"use client";
import { useRef, useState } from "react";
import { Download, Eye, EyeOff, FileDown, Info, LayoutGrid, Pencil, Plus, Tags, Trash2, Upload, UtensilsCrossed } from "lucide-react";
import { iconFor } from "@/lib/itemIcon";
import { PageTitle } from "@/components/PageHeader";
import { saveMenu as saveMenuAction } from "@/server/actions";
import { call, useMenu, useSettings } from "@/lib/hooks";
import { exportMenuPdf } from "@/lib/pdf";
import { showError } from "@/lib/toast";
import { rs, toRupees } from "@/lib/money";
import { RequirePerm } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import type { Menu, MenuItem } from "@/lib/types";
import { cn } from "@/lib/cn";


function slug(s: string) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 30) || "item"
  );
}

function newId(name: string, existing: MenuItem[]) {
  let id = slug(name);
  while (existing.some((i) => i.id === id)) id = `${slug(name)}-${Math.random().toString(36).slice(2, 6)}`;
  return id;
}

/** CSV: name,category,price (Excel me "Save as CSV") */
function parseCsv(text: string): { name: string; category: string; price: number; cost?: number }[] {
  const out: { name: string; category: string; price: number; cost?: number }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split(/[,\t;]/).map((p) => p.trim().replace(/^"|"$/g, ""));
    if (parts.length < 3) continue;
    const [name, category, priceStr] = parts;
    const price = toRupees(priceStr.replace(/[^\d.]/g, ""));
    if (!name || !category || !price) continue; // header row ya ghalat line chhor do
    const costStr = parts[3] ?? "";
    const cost = /\d/.test(costStr) ? toRupees(costStr.replace(/[^\d.]/g, "")) : undefined;
    out.push({ name, category, price, cost });
  }
  return out;
}

export default function MenuPage() {
  return (
    <RequirePerm perm="menu">
      <MenuEditor />
    </RequirePerm>
  );
}

function MenuEditor() {
  const { menu, loaded, setMenu, refresh } = useMenu();
  const { settings } = useSettings();
  // Foran screen par badlo, phir server par save
  function saveMenu(m: Menu) {
    setMenu(m);
    call(() => saveMenuAction(m)).then((r) => {
      if (!r.ok) {
        showError(r.error);
        refresh();
      }
    });
  }
  const [cat, setCat] = useState<string>("__all");
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [newCat, setNewCat] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  if (!loaded) return <div className="p-8 text-stone-500">Loading…</div>;

  const items = menu.items.filter((i) => cat === "__all" || i.category === cat);

  function addCategory() {
    const c = newCat.trim();
    if (!c || menu.categories.includes(c)) return;
    saveMenu({ ...menu, categories: [...menu.categories, c] });
    setNewCat("");
  }
  function removeCategory(c: string) {
    if (menu.items.some((i) => i.category === c)) {
      alert(`"${c}" still has items. Remove them or move them to another category first.`);
      return;
    }
    saveMenu({ ...menu, categories: menu.categories.filter((x) => x !== c) });
    if (cat === c) setCat("__all");
  }
  function renameCategory(c: string) {
    const n = prompt("New category name", c)?.trim();
    if (!n || n === c || menu.categories.includes(n)) return;
    saveMenu({
      categories: menu.categories.map((x) => (x === c ? n : x)),
      items: menu.items.map((i) => (i.category === c ? { ...i, category: n } : i)),
    });
    if (cat === c) setCat(n);
  }
  function saveItem(it: MenuItem) {
    const cats = menu.categories.includes(it.category) ? menu.categories : [...menu.categories, it.category];
    const exists = menu.items.some((i) => i.id === it.id);
    saveMenu({ categories: cats, items: exists ? menu.items.map((i) => (i.id === it.id ? it : i)) : [...menu.items, it] });
    setEditing(null);
  }
  function deleteItem(it: MenuItem) {
    if (!confirm(`"${it.name}" from the menu? (Old bills are not affected)`)) return;
    saveMenu({ ...menu, items: menu.items.filter((i) => i.id !== it.id) });
  }
  function toggle(it: MenuItem) {
    saveMenu({ ...menu, items: menu.items.map((i) => (i.id === it.id ? { ...i, active: !i.active } : i)) });
  }
  function doImport(text: string) {
    const rows = parseCsv(text);
    if (rows.length === 0) {
      alert("No valid lines found. Format: name, category, price");
      return;
    }
    const items = menu.items.slice();
    const cats = menu.categories.slice();
    let added = 0,
      updated = 0;
    for (const r of rows) {
      if (!cats.includes(r.category)) cats.push(r.category);
      const ex = items.findIndex((i) => i.name.toLowerCase() === r.name.toLowerCase());
      if (ex >= 0) {
        items[ex] = { ...items[ex], category: r.category, price: r.price, ...(r.cost !== undefined ? { cost: r.cost } : {}) };
        updated++;
      } else {
        items.push({ id: newId(r.name, items), name: r.name, category: r.category, price: r.price, cost: r.cost ?? 0, active: true });
        added++;
      }
    }
    saveMenu({ categories: cats, items });
    setImportOpen(false);
    setImportText("");
    alert(`${added} new items added, ${updated} items updated.`);
  }
  function exportCsv() {
    const lines = ["name,category,price,cost,active", ...menu.items.map((i) => `"${i.name}","${i.category}",${i.price},${i.cost ?? 0},${i.active ? "yes" : "no"}`)];
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "menu.csv";
    a.click();
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <PageTitle icon={UtensilsCrossed} title="Menu and prices" sub={`${menu.items.length} items · ${menu.categories.length} categories`} />
        <Button variant="outline" onClick={() => setImportOpen(true)}>
          <Upload className="h-4 w-4" /> Import from Excel/CSV
        </Button>
        <Button variant="outline" onClick={exportCsv}>
          <Download className="h-4 w-4" /> Export CSV
        </Button>
        <Button
          variant="outline"
          onClick={() => exportMenuPdf({ restaurant: settings.name, address: settings.address, phone: settings.phone, categories: menu.categories, items: menu.items })}
        >
          <FileDown className="h-4 w-4" /> Export PDF
        </Button>
        <Button
          onClick={() => {
            setIsNew(true);
            setEditing({ id: "", name: "", category: cat !== "__all" ? cat : (menu.categories[0] ?? ""), price: 0, active: true });
          }}
        >
          <Plus className="h-4 w-4" /> New item
        </Button>
      </div>
      <p className="flex items-center gap-2 rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-900 ring-1 ring-sky-200"><Info className="h-5 w-5 shrink-0" /> Changing a price does not affect old bills: each bill stores the price at that time.</p>

      <Card>
        <CardHeader>
          <CardTitle><Tags className="h-5 w-5 text-orange-500" /> Categories</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {["__all", ...menu.categories].map((c) => {
              const CatIcon = c === "__all" ? LayoutGrid : iconFor(c);
              const active = cat === c;
              return (
                <span
                  key={c}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-2xl py-1.5 pl-1.5 pr-1.5 text-sm font-medium transition-all",
                    active ? "bg-gradient-to-b from-orange-500 to-orange-600 text-white shadow-md shadow-orange-500/30" : "bg-white ring-1 ring-stone-200 hover:ring-orange-300",
                  )}
                >
                  <button className="flex items-center gap-2 pr-1" onClick={() => setCat(c)}>
                    <span className={cn("grid h-9 w-9 place-items-center rounded-xl", active ? "bg-white/20" : "bg-orange-50 text-orange-600")}>
                      <CatIcon className="h-5 w-5" />
                    </span>
                    {c === "__all" ? "All" : c}
                    <span className={cn("rounded-full px-2 py-0.5 text-xs", active ? "bg-white/25" : "bg-stone-100 text-stone-600")}>
                      {c === "__all" ? menu.items.length : menu.items.filter((i) => i.category === c).length}
                    </span>
                  </button>
                  {c !== "__all" && (
                    <>
                      <button aria-label="Rename" title="Rename" className="rounded-lg p-1.5 hover:bg-black/10" onClick={() => renameCategory(c)}>
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button aria-label="Remove" title="Remove" className="rounded-lg p-1.5 hover:bg-black/10" onClick={() => removeCategory(c)}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </span>
              );
            })}
          </div>
          <form
            className="flex max-w-sm gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              addCategory();
            }}
          >
            <Input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="New category (e.g. BBQ)" />
            <Button type="submit" variant="secondary">
              <Plus className="h-4 w-4" /> Add
            </Button>
          </form>
        </CardContent>
      </Card>

      {items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white/60 p-10 text-center text-stone-500">
          <UtensilsCrossed className="mx-auto mb-3 h-12 w-12 text-stone-300" />
          No items in this category.
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((i) => {
          const Icon = iconFor(i.name, i.category);
          return (
            <div
              key={i.id}
              className={cn(
                "group flex flex-col rounded-2xl border bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg",
                i.active ? "border-stone-200/80 hover:border-orange-300" : "border-dashed border-stone-300 bg-stone-50",
              )}
            >
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    "grid h-14 w-14 shrink-0 place-items-center rounded-2xl transition-colors",
                    i.active ? "bg-gradient-to-br from-orange-100 to-amber-100 text-orange-600 group-hover:from-orange-500 group-hover:to-amber-500 group-hover:text-white" : "bg-stone-200 text-stone-400",
                  )}
                >
                  <Icon className="h-8 w-8" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className={cn("font-semibold leading-tight", !i.active && "text-stone-400 line-through")}>{i.name}</div>
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-600">
                    <Tags className="h-3.5 w-3.5" /> {i.category}
                  </span>
                </div>
                <div className="text-right text-lg font-bold text-orange-700">{rs(i.price)}</div>
              </div>
              {i.cost ? (
                <div className="mt-3 flex items-center justify-between rounded-xl bg-stone-50 px-3 py-1.5 text-sm">
                  <span className="text-stone-500">Cost {rs(i.cost)}</span>
                  <span className={i.price - i.cost >= 0 ? "font-semibold text-emerald-700" : "font-semibold text-red-600"}>
                    Profit {rs(i.price - i.cost)} ({i.price ? Math.round(((i.price - i.cost) / i.price) * 100) : 0}%)
                  </span>
                </div>
              ) : (
                <div className="mt-3 rounded-xl bg-amber-50 px-3 py-1.5 text-sm text-amber-700">No cost price set: tap ✎ to add</div>
              )}
              <div className="mt-4 flex items-center gap-2 border-t border-stone-100 pt-3">
                <button
                  role="switch"
                  aria-checked={i.active}
                  aria-label="Active"
                  title="Inactive items are hidden on the order screen"
                  onClick={() => toggle(i)}
                  className="flex items-center gap-2 text-sm font-medium text-stone-600"
                >
                  <span className={cn("relative h-6 w-11 rounded-full transition-colors", i.active ? "bg-emerald-500" : "bg-stone-300")}>
                    <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", i.active ? "left-[22px]" : "left-0.5")} />
                  </span>
                  {i.active ? <><Eye className="h-5 w-5 text-emerald-600" /> On menu</> : <><EyeOff className="h-5 w-5 text-stone-400" /> Hidden</>}
                </button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="ml-auto"
                  aria-label="Edit"
                  title="Edit"
                  onClick={() => {
                    setIsNew(false);
                    setEditing(i);
                  }}
                >
                  <Pencil className="h-5 w-5" />
                </Button>
                <Button variant="ghost" size="icon" aria-label="Delete" title="Delete" onClick={() => deleteItem(i)}>
                  <Trash2 className="h-5 w-5 text-red-600" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <Dialog open={!!editing} onClose={() => setEditing(null)} title={isNew ? "New item" : "Edit item"}>
        {editing && <ItemForm item={editing} categories={menu.categories} onSave={(it) => saveItem(isNew ? { ...it, id: newId(it.name, menu.items) } : it)} />}
      </Dialog>

      <Dialog open={importOpen} onClose={() => setImportOpen(false)} title="Import menu from Excel/CSV" className="max-w-lg">
        <div className="space-y-3 text-sm">
          <p className="text-stone-600">
            Make columns in Excel: <b>name, category, price</b> and optionally <b>cost</b>. Then &quot;Save As &gt; CSV&quot; and choose the file, or copy rows from Excel and paste below. Existing items get their price updated.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.txt"
            className="block w-full text-sm"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setImportText(await f.text());
            }}
          />
          <Textarea rows={8} value={importText} onChange={(e) => setImportText(e.target.value)} placeholder={"Doodh Patti, Chai, 80, 45\nChicken Karahi (Half), Karahi, 1200, 750"} />
          <Button className="w-full" onClick={() => doImport(importText)} disabled={!importText.trim()}>
            Import
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function ItemForm({ item, categories, onSave }: { item: MenuItem; categories: string[]; onSave: (i: MenuItem) => void }) {
  const [name, setName] = useState(item.name);
  const [category, setCategory] = useState(item.category || categories[0] || "");
  const [customCat, setCustomCat] = useState("");
  const [price, setPrice] = useState(item.price ? String(item.price) : "");
  const [cost, setCost] = useState(item.cost ? String(item.cost) : "");
  const margin = toRupees(price) - toRupees(cost);
  const finalCat = category === "__new" ? customCat.trim() : category;
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim() || !finalCat || !toRupees(price)) return;
        onSave({ ...item, name: name.trim(), category: finalCat, price: toRupees(price), cost: toRupees(cost) });
      }}
    >
      <div>
        <Label>Name</Label>
        <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} required />
      </div>
      <div>
        <Label>Category</Label>
        <Select value={category} onChange={(e) => setCategory(e.target.value)}>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
          <option value="__new">+ New category…</option>
        </Select>
        {category === "__new" && <Input className="mt-2" value={customCat} onChange={(e) => setCustomCat(e.target.value)} placeholder="Category name" />}
      </div>
      <div>
        <Label>Price (Rs)</Label>
        <Input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))} required />
      </div>
      <div>
        <Label>Cost price (Rs): what it costs you to make</Label>
        <Input inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value.replace(/[^\d]/g, ""))} placeholder="0" />
        {toRupees(cost) > 0 && toRupees(price) > 0 && (
          <p className={margin >= 0 ? "mt-1 text-sm text-emerald-700" : "mt-1 text-sm text-red-600"}>
            Profit per item: Rs {margin.toLocaleString("en-PK")} ({Math.round((margin / toRupees(price)) * 100)}%)
          </p>
        )}
      </div>
      <Button type="submit" className="w-full">
        Save
      </Button>
    </form>
  );
}
