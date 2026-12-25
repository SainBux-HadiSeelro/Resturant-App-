import "server-only";
import { cookies } from "next/headers";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { CLOUD, NOW, q } from "./db";
import { can } from "@/lib/perms";
import type { Permission, UserProfile } from "@/lib/types";

export const SESSION_COOKIE = "pos_session";
const SESSION_HOURS = 12;

type UserRow = { id: number; name: string; username: string; role: "owner" | "cashier"; active: boolean | number; perms: Record<string, boolean> | string };

export function toProfile(r: UserRow): UserProfile {
  let perms = r.perms ?? {};
  if (typeof perms === "string") {
    try {
      perms = JSON.parse(perms) as Record<string, boolean>;
    } catch {
      perms = {};
    }
  }
  return { uid: String(r.id), name: r.name, username: r.username, role: r.role, active: !!r.active, perms, ...(CLOUD ? { cloud: true } : {}) };
}

/**
 * Online website par sessions database me nahi likhe jate (wahan sirf dekhna hai): cookie khud
 * dastakhat-shuda hoti hai. Password badle to purani cookie khud bekaar.
 */
const cloudKey = () => createHash("sha256").update(`pos-cloud-session:${process.env.POS_SESSION_SECRET || process.env.TURSO_AUTH_TOKEN || ""}`).digest();
const pwTag = (hash: string) => createHash("sha256").update(hash).digest("hex").slice(0, 16);
const sign = (body: string) => createHmac("sha256", cloudKey()).update(body).digest("hex");

async function cloudToken(userId: number): Promise<string> {
  const r = await q<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = $1", [userId]);
  const body = `${userId}.${Date.now() + SESSION_HOURS * 3600_000}.${pwTag(r[0]?.password_hash ?? "")}`;
  return `${body}.${sign(body)}`;
}

async function cloudUser(token: string): Promise<UserProfile | null> {
  const [id, exp, tag, sig] = token.split(".");
  if (!sig) return null;
  const want = Buffer.from(sign(`${id}.${exp}.${tag}`), "hex");
  const got = Buffer.from(sig, "hex");
  if (got.length !== want.length || !timingSafeEqual(got, want) || Number(exp) < Date.now()) return null;
  const rows = await q<UserRow & { password_hash: string }>("SELECT id, name, username, role, active, perms, password_hash FROM users WHERE id = $1", [Number(id)]);
  const r = rows[0];
  if (!r || !r.active || pwTag(r.password_hash) !== tag) return null;
  return toProfile(r);
}

export async function createSession(userId: number) {
  if (CLOUD) {
    (await cookies()).set(SESSION_COOKIE, await cloudToken(userId), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: SESSION_HOURS * 3600 });
    return;
  }
  const token = randomBytes(32).toString("hex");
  await q("INSERT INTO sessions(token, user_id, expires_at) VALUES ($1, $2, $3)", [token, userId, new Date(Date.now() + SESSION_HOURS * 3600_000).toISOString()]);
  await q(`DELETE FROM sessions WHERE expires_at < ${NOW}`);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_HOURS * 3600 });
}

export async function destroySession() {
  const jar = await cookies();
  const t = jar.get(SESSION_COOKIE)?.value;
  if (t && !CLOUD) await q("DELETE FROM sessions WHERE token = $1", [t]);
  jar.delete(SESSION_COOKIE);
}

export async function currentUser(): Promise<UserProfile | null> {
  const jar = await cookies();
  const t = jar.get(SESSION_COOKIE)?.value;
  if (!t) return null;
  if (CLOUD) return cloudUser(t);
  const rows = await q<UserRow>(
    `SELECT u.id, u.name, u.username, u.role, u.active, u.perms
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = $1 AND s.expires_at > ${NOW}`,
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
