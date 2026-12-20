import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
export const token = () => randomBytes(32).toString("hex");
export const digest = (secret: string) =>
  createHash("sha256").update(secret).digest("hex");
export const equal = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)));
export function hashPassword(password: string, salt = token()) {
  const hash = scryptSync(password, salt, 32, {
    N: 16384,
    r: 8,
    p: 5,
    maxmem: 33554432,
  });
  return ["s1", salt, hash.toString("hex")].join("$");
}
export function verify(password: string, record: string) {
  const [version, salt] = record.split("$");
  return version === "s1" && equal(hashPassword(password, salt), record);
}
