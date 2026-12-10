"use client";
import { useState } from "react";
import { Pencil, UserPlus } from "lucide-react";
import { createUser, listUsers, updateUser } from "@/server/actions";
import { call, usePoll } from "@/lib/hooks";
import { RequirePerm } from "@/components/AppShell";
import { useProfile } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge, Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { PERMISSIONS, type Permission, type Perms, type Role, type UserProfile } from "@/lib/types";
import { cn } from "@/lib/cn";

export default function UsersPage() {
  return (
    <RequirePerm ownerOnly>
      <Users />
    </RequirePerm>
  );
}

const CASHIER_DEFAULT: Perms = {};

function Users() {
  const me = useProfile();
  const { data, refresh } = usePoll(listUsers, "users", 15000);
  const users = data ?? [];
  const [editing, setEditing] = useState<UserProfile | null>(null);
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4">
      <div className="flex items-center gap-2">
        <h1 className="mr-auto text-xl font-semibold">Users aur access</h1>
        <Button onClick={() => setAdding(true)}>
          <UserPlus className="h-4 w-4" /> Naya user
        </Button>
      </div>
      <p className="text-sm text-stone-500">
        Har user order le sakta hai aur bill print kar sakta hai. Baqi kaam ki ijazat yahan se dein. Maalik (owner) ke paas sab ijazat hoti hai.
      </p>
      {msg && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{msg}</p>}
      <Card className="divide-y divide-stone-100">
        {users.map((u) => (
          <div key={u.uid} className={cn("flex flex-wrap items-center gap-3 px-4 py-3", !u.active && "opacity-50")}>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 font-medium">
                {u.name || "(naam nahi)"}
                <Badge className={u.role === "owner" ? "bg-orange-100 text-orange-800" : "bg-stone-100 text-stone-700"}>{u.role === "owner" ? "Maalik" : "Staff"}</Badge>
                {!u.active && <Badge className="bg-red-100 text-red-800">Band</Badge>}
              </div>
              <div className="text-sm text-stone-500">@{u.username}</div>
              {u.role !== "owner" && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {(Object.keys(PERMISSIONS) as Permission[])
                    .filter((p) => u.perms?.[p])
                    .map((p) => (
                      <Badge key={p} className="bg-sky-50 text-sky-800">
                        {PERMISSIONS[p]}
                      </Badge>
                    ))}
                  {!Object.values(u.perms ?? {}).some(Boolean) && <span className="text-xs text-stone-400">Sirf orders aur bill</span>}
                </div>
              )}
            </div>
            <Button variant="outline" size="sm" onClick={() => setEditing(u)}>
              <Pencil className="h-4 w-4" /> Access
            </Button>
          </div>
        ))}
      </Card>

      <Dialog open={!!editing} onClose={() => setEditing(null)} title={`${editing?.name ?? ""}: access`}>
        {editing && (
          <UserForm
            initial={editing}
            isSelf={editing.uid === me?.uid}
            onSubmit={async (v) => {
              const r = await call(() => updateUser(editing.uid, { name: v.name, role: v.role, active: v.active, perms: v.perms, password: v.password || undefined }));
              if (!r.ok) throw new Error(r.error);
              setEditing(null);
              setMsg(v.password ? `${v.name} ka naya password set ho gaya.` : "Save ho gaya.");
              refresh();
            }}
          />
        )}
      </Dialog>

      <Dialog open={adding} onClose={() => setAdding(false)} title="Naya user">
        {adding && (
          <UserForm
            initial={{ uid: "", name: "", username: "", role: "cashier", active: true, perms: CASHIER_DEFAULT }}
            isNew
            onSubmit={async (v) => {
              const r = await call(() => createUser({ name: v.name, username: v.username, password: v.password, role: v.role, perms: v.perms }));
              if (!r.ok) throw new Error(r.error);
              setAdding(false);
              setMsg(`${v.username} ka account ban gaya. Ab woh login kar sakta hai.`);
              refresh();
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

type FormValue = { name: string; username: string; password: string; role: Role; active: boolean; perms: Perms };

function UserForm({
  initial,
  isNew,
  isSelf,
  onSubmit,
}: {
  initial: UserProfile;
  isNew?: boolean;
  isSelf?: boolean;
  onSubmit: (v: FormValue) => Promise<void>;
}) {
  const [v, setV] = useState<FormValue>({ name: initial.name, username: initial.username, password: "", role: initial.role, active: initial.active, perms: initial.perms ?? {} });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const togglePerm = (p: Permission) => setV((x) => ({ ...x, perms: { ...x.perms, [p]: !x.perms[p] } }));

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setErr(null);
        if ((isNew || v.password) && v.password.length < 6) {
          setErr("Password kam az kam 6 huroof.");
          return;
        }
        setBusy(true);
        try {
          await onSubmit(v);
        } catch (e2) {
          setErr((e2 as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <div>
        <Label>Naam</Label>
        <Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} required />
      </div>
      {isNew && (
        <div>
          <Label>Username (login ke liye)</Label>
          <Input autoCapitalize="none" value={v.username} onChange={(e) => setV({ ...v, username: e.target.value })} placeholder="jaise: ali" required />
        </div>
      )}
      <div>
        <Label>{isNew ? "Password" : "Naya password (sirf badalna ho to)"}</Label>
        <Input type="text" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} required={isNew} />
      </div>
      <div>
        <Label>Role</Label>
        <Select value={v.role} disabled={isSelf} onChange={(e) => setV({ ...v, role: e.target.value as Role })}>
          <option value="cashier">Staff / Cashier</option>
          <option value="owner">Maalik (sab ijazat)</option>
        </Select>
      </div>
      {v.role !== "owner" && (
        <div>
          <Label>Kya kya kar sakta hai?</Label>
          <div className="space-y-2 rounded-lg border border-stone-200 p-3">
            <label className="flex items-center gap-2 text-sm text-stone-500">
              <input type="checkbox" checked disabled /> Orders lena, takeaway, bill print (hamesha)
            </label>
            {(Object.keys(PERMISSIONS) as Permission[]).map((p) => (
              <label key={p} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={!!v.perms[p]} onChange={() => togglePerm(p)} /> {PERMISSIONS[p]}
              </label>
            ))}
          </div>
        </div>
      )}
      {!isNew && !isSelf && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} /> Account chalu (band karne se login ke baad kuch nahi kar sakega)
        </label>
      )}
      {err && <p className="text-sm text-red-600">{err}</p>}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? "Save ho raha hai…" : isNew ? "Account banayein" : "Save"}
      </Button>
    </form>
  );
}
