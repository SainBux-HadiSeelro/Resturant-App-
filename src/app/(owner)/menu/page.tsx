"use client";
import { useRef, useState } from "react";
import { Pencil, Plus, Trash2, Upload, Download } from "lucide-react";
import { saveMenu as saveMenuAction } from "@/server/actions";
import { call, useMenu } from "@/lib/hooks";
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
function parseCsv(text: string): { name: string; category: string; price: number }[] {
  const out: { name: string; category: string; price: number }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split(/[,\t;]/).map((p) => p.trim().replace(/^"|"$/g, ""));
    if (parts.length < 3) continue;
    const [name, category, priceStr] = parts;
    const price = toRupees(priceStr.replace(/[^\d.]/g, ""));
    if (!name || !category || !price) continue; // header row ya ghalat line chhor do
    out.push({ name, category, price });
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

  if (!loaded) return <div className="p-8 text-stone-500">Load ho raha hai…</div>;

  const items = menu.items.filter((i) => cat === "__all" || i.category === cat);

  function addCategory() {
    const c = newCat.trim();
    if (!c || menu.categories.includes(c)) return;
    saveMenu({ ...menu, categories: [...menu.categories, c] });
    setNewCat("");
  }
  function removeCategory(c: string) {
    if (menu.items.some((i) => i.category === c)) {
      alert(`"${c}" me abhi items hain. Pehle items hatayein ya doosri category me dalein.`);
      return;
    }
    saveMenu({ ...menu, categories: menu.categories.filter((x) => x !== c) });
    if (cat === c) setCat("__all");
  }
  function renameCategory(c: string) {
    const n = prompt("Category ka naya naam", c)?.trim();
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
    if (!confirm(`"${it.name}" menu se hatana hai? (Purane bills par asar nahi padega)`)) return;
    saveMenu({ ...menu, items: menu.items.filter((i) => i.id !== it.id) });
  }
  function toggle(it: MenuItem) {
    saveMenu({ ...menu, items: menu.items.map((i) => (i.id === it.id ? { ...i, active: !i.active } : i)) });
  }
  function doImport(text: string) {
    const rows = parseCsv(text);
    if (rows.length === 0) {
      alert("Koi theek line nahi mili. Format: naam, category, price");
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
        items[ex] = { ...items[ex], category: r.category, price: r.price };
        updated++;
      } else {
        items.push({ id: newId(r.name, items), name: r.name, category: r.category, price: r.price, active: true });
        added++;
      }
    }
    saveMenu({ categories: cats, items });
    setImportOpen(false);
    setImportText("");
    alert(`${added} naye items add, ${updated} items ki price/category update.`);
  }
  function exportCsv() {
    const lines = ["name,category,price,active", ...menu.items.map((i) => `"${i.name}","${i.category}",${i.price},${i.active ? "yes" : "no"}`)];
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "menu.csv";
    a.click();
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-semibold">Menu aur prices</h1>
        <Button variant="outline" onClick={() => setImportOpen(true)}>
          <Upload className="h-4 w-4" /> Excel/CSV se import
        </Button>
        <Button variant="outline" onClick={exportCsv}>
          <Download className="h-4 w-4" /> Export
        </Button>
        <Button
          onClick={() => {
            setIsNew(true);
            setEditing({ id: "", name: "", category: cat !== "__all" ? cat : (menu.categories[0] ?? ""), price: 0, active: true });
          }}
        >
          <Plus className="h-4 w-4" /> Naya item
        </Button>
      </div>
      <p className="text-sm text-stone-500">Price badalne se purane bills par asar nahi padta: har bill me us waqt ki price save hoti hai.</p>

      <Card>
        <CardHeader>
          <CardTitle>Categories</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {["__all", ...menu.categories].map((c) => (
              <span
                key={c}
                className={cn("inline-flex items-center gap-1 rounded-full py-1 pl-3 pr-1 text-sm ring-1", cat === c ? "bg-orange-600 text-white ring-orange-600" : "bg-white ring-stone-200")}
              >
                <button onClick={() => setCat(c)}>{c === "__all" ? `Sab (${menu.items.length})` : `${c} (${menu.items.filter((i) => i.category === c).length})`}</button>
                {c !== "__all" && (
                  <>
                    <button aria-label="Naam badlein" className="rounded-full p-1 hover:bg-black/10" onClick={() => renameCategory(c)}>
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button aria-label="Hatayein" className="rounded-full p-1 hover:bg-black/10" onClick={() => removeCategory(c)}>
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </>
                )}
                {c === "__all" && <span className="w-2" />}
              </span>
            ))}
          </div>
          <form
            className="flex max-w-sm gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              addCategory();
            }}
          >
            <Input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Nayi category (jaise BBQ)" />
            <Button type="submit" variant="secondary">
              Add
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <div className="divide-y divide-stone-100">
          {items.length === 0 && <p className="p-4 text-stone-500">Is category me koi item nahi.</p>}
          {items.map((i) => (
            <div key={i.id} className={cn("flex items-center gap-3 px-4 py-2", !i.active && "opacity-50")}>
              <div className="min-w-0 flex-1">
                <div className="font-medium">{i.name}</div>
                <div className="text-xs text-stone-500">{i.category}</div>
              </div>
              <div className="w-24 text-right font-semibold">{rs(i.price)}</div>
              <label className="flex items-center gap-1 text-sm" title="Band item order screen par nahi dikhega">
                <input type="checkbox" checked={i.active} onChange={() => toggle(i)} /> Chalu
              </label>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Edit"
                onClick={() => {
                  setIsNew(false);
                  setEditing(i);
                }}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" aria-label="Delete" onClick={() => deleteItem(i)}>
                <Trash2 className="h-4 w-4 text-red-600" />
              </Button>
            </div>
          ))}
        </div>
      </Card>

      <Dialog open={!!editing} onClose={() => setEditing(null)} title={isNew ? "Naya item" : "Item badlein"}>
        {editing && <ItemForm item={editing} categories={menu.categories} onSave={(it) => saveItem(isNew ? { ...it, id: newId(it.name, menu.items) } : it)} />}
      </Dialog>

      <Dialog open={importOpen} onClose={() => setImportOpen(false)} title="Excel/CSV se menu import" className="max-w-lg">
        <div className="space-y-3 text-sm">
          <p className="text-stone-600">
            Excel me 3 columns banayein: <b>naam, category, price</b>. Phir &quot;Save As &gt; CSV&quot; kar ke file chunein, ya Excel se rows copy kar ke neeche paste karein. Jo item pehle se ho uski price update ho jayegi.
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
          <Textarea rows={8} value={importText} onChange={(e) => setImportText(e.target.value)} placeholder={"Doodh Patti, Chai, 80\nChicken Karahi (Half), Karahi, 1200"} />
          <Button className="w-full" onClick={() => doImport(importText)} disabled={!importText.trim()}>
            Import karein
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
  const finalCat = category === "__new" ? customCat.trim() : category;
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim() || !finalCat || !toRupees(price)) return;
        onSave({ ...item, name: name.trim(), category: finalCat, price: toRupees(price) });
      }}
    >
      <div>
        <Label>Naam</Label>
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
          <option value="__new">+ Nayi category…</option>
        </Select>
        {category === "__new" && <Input className="mt-2" value={customCat} onChange={(e) => setCustomCat(e.target.value)} placeholder="Category ka naam" />}
      </div>
      <div>
        <Label>Price (Rs)</Label>
        <Input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))} required />
      </div>
      <Button type="submit" className="w-full">
        Save
      </Button>
    </form>
  );
}
