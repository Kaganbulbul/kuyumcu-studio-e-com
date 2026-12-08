import { NextResponse, type NextRequest } from "next/server";
import { hasSiteAccess, siteCookie } from "@/lib/site-gate";

export function proxy(request: NextRequest) {
  if (hasSiteAccess(request.cookies.get(siteCookie)?.value)) return NextResponse.next();
  const target = new URL("/giris", request.url);
  const back = request.nextUrl.pathname + request.nextUrl.search;
  if (back !== "/") target.searchParams.set("sonra", back);
  return NextResponse.redirect(target);
}

// The panel has its own password, and the price refresh and health check are called by machines.
// Product photos check site or panel access themselves, so panel images load without the site password.
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|giris|panel|urun-fotografi|api/kur-yenile|api/health|favicon\\.ico|.*\\.(?:webp|png|jpe?g|svg|ico|woff2?|txt|xml)$).*)",
  ],
};
