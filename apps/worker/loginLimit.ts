import { digest } from "../../packages/auth";
import { fail, query, type C } from "./service";

const windowMs = 600000;
const maximum = 8;
const bucket = (email: string) =>
  digest("flow:password-login:" + email.toLowerCase());

// Reserve before password or second-factor verification. A failed attempt keeps
// its slot. Blocked requests never extend the deadline.
export async function reserveLogin(c: C, email: string) {
  const key = bucket(email),
    now = Date.now();
  const row = await query(
    c,
    `INSERT INTO attempts(key,count,until) VALUES(?,1,?)
 ON CONFLICT(key) DO UPDATE SET
 count=CASE WHEN until<=? OR count=0 THEN 1 ELSE count+1 END,
 until=CASE WHEN until<=? OR count=0 THEN excluded.until ELSE until END
 WHERE until<=? OR count<?
 RETURNING until`,
    key,
    now + windowMs,
    now,
    now,
    now,
    maximum,
  ).first<{ until: number }>();
  if (!row) {
    const until = await query(
      c,
      "SELECT until FROM attempts WHERE key=?",
      key,
    ).first<number>("until");
    const seconds = Math.max(1, Math.ceil(((until ?? now) - now) / 1000));
    c.header("Retry-After", String(seconds));
    fail(
      429,
      "Too many sign-in attempts. Try again in " +
        seconds +
        " seconds or use another sign-in method.",
    );
  }
  // Match this window so a late success cannot debit a newer window.
  return query(
    c,
    "UPDATE attempts SET count=max(0,count-1) WHERE key=? AND until=?",
    key,
    row.until,
  );
}
export function resetLogin(c: C, email: string) {
  return query(c, "DELETE FROM attempts WHERE key=?", bucket(email));
}
