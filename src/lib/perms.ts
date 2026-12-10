import type { Permission, UserProfile } from "./types";

export function can(u: UserProfile | null | undefined, p: Permission): boolean {
  if (!u || !u.active) return false;
  return u.role === "owner" || u.perms?.[p] === true;
}
