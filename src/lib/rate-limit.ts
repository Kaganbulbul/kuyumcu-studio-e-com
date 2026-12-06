import { headers } from "next/headers";

/**
 * The visitor's address as the host reports it. Netlify's own header cannot be set by the
 * visitor; Vercel sets x-forwarded-for itself. Locally there is no proxy in front.
 */
export async function visitorIp() {
  const list = await headers();
  return list.get("x-nf-client-connection-ip")?.trim()
    || list.get("x-forwarded-for")?.split(",")[0]?.trim() || list.get("x-real-ip") || "local";
}

/**
 * A sliding-window limit kept in memory: enough to stop one visitor flooding an endpoint.
 * On serverless hosts each instance counts on its own, so treat it as a brake, not a quota.
 */
export function rateLimiter({ windowMs, perVisitor, overall = Infinity }: { windowMs: number; perVisitor: number; overall?: number }) {
  const recent: { visitor: string; at: number }[] = [];
  return (visitor: string) => {
    const now = Date.now();
    while (recent.length && now - recent[0].at > windowMs) recent.shift();
    if (recent.length >= overall || recent.filter((item) => item.visitor === visitor).length >= perVisitor) return false;
    recent.push({ visitor, at: now });
    return true;
  };
}
