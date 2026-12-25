import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { NOW, nowPlus, q } from "./db";

/**
 * Developer screen ka code. Sirf is PC ki .env me (DEV_CODE_HASH), GitHub par nahi.
 * App ke andar se koi (maalik bhi) isay dekh ya badal nahi sakta. Banane ka tareeqa: npm run dev:code
 */
const COOKIE = "pos_dev";
const HOURS = 2;
const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export class DevError extends Error {}

/** .env har dafa file se: code badalne ke baad app restart ki zaroorat nahi */
function codeHash(): string | null {
  try {
    const env = fs.readFileSync(path.join(/*turbopackIgnore: true*/ process.cwd(), ".env"), "utf8");
    const m = /^\s*DEV_CODE_HASH\s*=\s*"?([0-9a-f]+:[0-9a-f]+)"?\s*$/m.exec(env);
    if (m) return m[1];
  } catch {}
  return process.env.DEV_CODE_HASH || null;
}

const tagOf = (hash: string) => createHash("sha256").update(hash).digest("hex").slice(0, 16);

export function devCodeSet(): boolean {
  return !!codeHash();
}

export async function devLogin(code: string): Promise<void> {
  const hash = codeHash();
  if (!hash) throw new DevError("The developer code is not set on this PC. Run: npm run dev:code");
  if (!code) throw new DevError("Enter the developer code.");
  // Compare se pehle ginti, taake ek saath bahut si koshishein bhi had se bahar na jayein
  const t = await q(
    `UPDATE dev_guard SET
       fails = CASE WHEN locked_until IS NULL THEN fails + 1 ELSE 1 END,
       locked_until = CASE WHEN locked_until IS NULL AND fails + 1 >= 5 THEN ${nowPlus("+15 minutes")} END
     WHERE id = 1 AND (locked_until IS NULL OR locked_until <= ${NOW}) RETURNING id`,
  );
  if (!t[0]) throw new DevError("Too many wrong codes. Try again in 15 minutes.");
  const [salt, want] = hash.split(":");
  const got = await scryptAsync(code, Buffer.from(salt, "hex"), want.length / 2);
  if (!timingSafeEqual(got, Buffer.from(want, "hex"))) throw new DevError("Wrong developer code.");
  await q("UPDATE dev_guard SET fails = 0, locked_until = NULL WHERE id = 1");
  const token = randomBytes(32).toString("hex");
  await q(`DELETE FROM dev_sessions WHERE expires_at < ${NOW}`);
  await q("INSERT INTO dev_sessions(token, code_tag, expires_at) VALUES ($1, $2, $3)", [token, tagOf(hash), new Date(Date.now() + HOURS * 3600_000).toISOString()]);
  // maxAge nahi: browser band hote hi cookie khatam (server par bhi 2 ghante ki had)
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "strict", path: "/" });
}

export async function isDev(): Promise<boolean> {
  const hash = codeHash();
  const token = (await cookies()).get(COOKIE)?.value;
  if (!hash || !token) return false;
  const r = await q(`SELECT 1 FROM dev_sessions WHERE token = $1 AND code_tag = $2 AND expires_at > ${NOW}`, [token, tagOf(hash)]);
  return r.length > 0;
}

export async function requireDev(): Promise<void> {
  if (!(await isDev())) throw new DevError("Developer access required. Open the Developer screen and enter the code.");
}

export async function devLogout(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await q("DELETE FROM dev_sessions WHERE token = $1", [token]);
  jar.delete(COOKIE);
}
