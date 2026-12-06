import { createHash, timingSafeEqual } from "node:crypto";
import { clearLoginFailures, countLoginFailures, recordLoginFailure } from "@/lib/catalog-store";
import { visitorIp } from "@/lib/rate-limit";

// Short passwords are easy to guess, so each visitor gets a limited number of tries.
const windowMs = 15 * 60 * 1000;
const maxFailures = 10;

export function samePassword(candidate: string, expected: string) {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(candidate), digest(expected));
}

async function visitorKey(scope: string) {
  return `${scope}:${await visitorIp()}`;
}

/** Runs the password check unless this visitor failed too often recently. */
export async function guardedSignIn(scope: "site" | "panel", check: () => boolean | Promise<boolean>) {
  const key = await visitorKey(scope);
  if (await countLoginFailures(key, Date.now() - windowMs) >= maxFailures) return "locked" as const;
  if (await check()) {
    await clearLoginFailures(key);
    return "ok" as const;
  }
  await recordLoginFailure(key);
  return "wrong" as const;
}
