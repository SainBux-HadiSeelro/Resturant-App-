import "server-only";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { q } from "./db";
import { can } from "@/lib/perms";
import type { Permission, UserProfile } from "@/lib/types";

export const SESSION_COOKIE = "pos_session";
const SESSION_HOURS = 12;

type UserRow = { id: number; name: string; username: string; role: "owner" | "cashier"; active: boolean; perms: Record<string, boolean> };

export function toProfile(r: UserRow): UserProfile {
  return { uid: String(r.id), name: r.name, username: r.username, role: r.role, active: r.active, perms: r.perms ?? {} };
}

export async function createSession(userId: number) {
  const token = randomBytes(32).toString("hex");
  await q("INSERT INTO sessions(token, user_id, expires_at) VALUES ($1, $2, now() + make_interval(hours => $3))", [token, userId, SESSION_HOURS]);
  await q("DELETE FROM sessions WHERE expires_at < now()");
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_HOURS * 3600 });
}

export async function destroySession() {
  const jar = await cookies();
  const t = jar.get(SESSION_COOKIE)?.value;
  if (t) await q("DELETE FROM sessions WHERE token = $1", [t]);
  jar.delete(SESSION_COOKIE);
}

export async function currentUser(): Promise<UserProfile | null> {
  const jar = await cookies();
  const t = jar.get(SESSION_COOKIE)?.value;
  if (!t) return null;
  const rows = await q<UserRow>(
    `SELECT u.id, u.name, u.username, u.role, u.active, u.perms
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = $1 AND s.expires_at > now()`,
    [t],
  );
  const r = rows[0];
  if (!r || !r.active) return null;
  return toProfile(r);
}

export class AuthError extends Error {}

/** Har server action ke shuru me: login aur ijazat server par check hoti hai, browser se koi tod nahi sakta. */
export async function requireUser(perm?: Permission | "owner"): Promise<UserProfile> {
  const u = await currentUser();
  if (!u) throw new AuthError("Login required");
  if (perm === "owner" && u.role !== "owner") throw new AuthError("Only the owner can do this");
  if (perm && perm !== "owner" && !can(u, perm)) throw new AuthError("You don't have permission for this");
  return u;
}
