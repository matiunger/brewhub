import { NextResponse, type NextRequest } from "next/server";
import { createRemoteJWKSet, jwtVerify } from "jose";

/**
 * Cloudflare Access guard.
 *
 * The app is public behind Cloudflare (proxied DNS → nginx → Next). Access only
 * protects traffic that goes through Cloudflare, so every request must carry a
 * valid Access JWT; otherwise someone hitting the VPS IP directly would bypass login.
 *
 * Env (production):
 *   CF_ACCESS_TEAM_DOMAIN  https://<team>.cloudflareaccess.com
 *   CF_ACCESS_AUD          Application Audience (AUD) tag of the Access app
 *   CF_ACCESS_EMAILS       optional, comma-separated allow-list (defense in depth)
 *
 * With no config: allowed in dev, rejected (503) in production — fail closed.
 */

const TEAM = process.env.CF_ACCESS_TEAM_DOMAIN?.replace(/\/$/, "");
const AUD = process.env.CF_ACCESS_AUD;
const EMAILS = (process.env.CF_ACCESS_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

const JWKS = TEAM ? createRemoteJWKSet(new URL(`${TEAM}/cdn-cgi/access/certs`)) : null;

const deny = (status: number, msg: string) => new NextResponse(msg, { status });

export async function proxy(req: NextRequest) {
  if (!TEAM || !AUD || !JWKS) {
    return process.env.NODE_ENV === "production"
      ? deny(503, "Cloudflare Access not configured")
      : NextResponse.next();
  }

  const token =
    req.headers.get("cf-access-jwt-assertion") ?? req.cookies.get("CF_Authorization")?.value;
  if (!token) return deny(403, "Forbidden");

  try {
    const { payload } = await jwtVerify(token, JWKS, { issuer: TEAM, audience: AUD });
    const email = typeof payload.email === "string" ? payload.email.toLowerCase() : "";
    if (EMAILS.length && !EMAILS.includes(email)) return deny(403, "Forbidden");
  } catch {
    return deny(403, "Forbidden");
  }

  return NextResponse.next();
}

export const config = {
  // Build assets are public and non-sensitive; everything else (pages, API, server actions) is guarded.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
