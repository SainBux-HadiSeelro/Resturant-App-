import "server-only";
import { TZ } from "./db";

/**
 * Restaurant ka "din" (Settings: "Day ends at"). Database me waqt UTC me hai; yahan se
 * Pakistan (APP_TZ) ke waqt aur din ke hisaab ki tareekh banti hai.
 */

/** APP_TZ ka UTC se farq, minute me (Pakistan: +300) */
export function tzOffsetMin(at = new Date()): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  const local = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((local - Math.floor(at.getTime() / 1000) * 1000) / 60000);
}

const mods = (end: number) => `'${tzOffsetMin() >= 0 ? "+" : ""}${tzOffsetMin()} minutes', '-${Math.trunc(end)} hours'`;

/** SQL: kisi waqt wale column se din ki tareekh YYYY-MM-DD */
export const daySql = (col: string, end: number) => `date(${col}, ${mods(end)})`;

/** SQL: din ke hisaab se ghanta 0-23 (raat 12 ke baad wale ghante end jod kar 24, 25… bante hain) */
export const hourSql = (col: string, end: number) => `CAST(strftime('%H', ${col}, ${mods(end)}) AS INTEGER)`;

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Din kab shuru hota hai, UTC ISO me (us din raat 12 + end ghante, Pakistan ke waqt) */
export function dayStart(day: string, end: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, end);
  return new Date(guess - tzOffsetMin(new Date(guess)) * 60000).toISOString();
}

/** [from ke shuru, to ke baad wale din ke shuru): bills ki range */
export const span = (from: string, to: string, end: number): [string, string] => [dayStart(from, end), dayStart(addDays(to, 1), end)];

/** Aaj ka din (raat 12 ke baad "Day ends at" tak pichhla din hi) */
export function businessDay(end: number, at = new Date()): string {
  return new Date(at.getTime() + tzOffsetMin(at) * 60000 - end * 3600000).toISOString().slice(0, 10);
}
