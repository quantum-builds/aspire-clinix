import { getToken as getNextAuthToken } from "next-auth/jwt";
import type { JWT } from "next-auth/jwt";
import type { NextRequest } from "next/server";
import { resolvePanel, usesHttps, type Panel } from "@/lib/panels";

// Also used by the middleware, so this file must stay edge-safe.

const DEFAULT_COOKIE = "next-auth.session-token";
const DEFAULT_PATIENT_COOKIE = "aspire-patient.session-token";

export interface SessionCookieConfig {
  name: string;
  secure: boolean;
  domain?: string;
}

// Patient and wellness share one cookie on the parent domain. It has its own
// name, so the dentist and admin hosts never read it even though the browser
// sends it to them. Null means "use the NextAuth defaults".
export function getSessionCookieConfig(
  panel: Panel | null,
): SessionCookieConfig | null {
  const domain = process.env.AUTH_COOKIE_DOMAIN;
  if (!panel || panel === "book" || !domain) return null;

  const secure = usesHttps();
  const prefix = secure ? "__Secure-" : "";

  if (panel === "patient" || panel === "wellness") {
    const name = process.env.AUTH_PATIENT_COOKIE_NAME || DEFAULT_PATIENT_COOKIE;
    return { name: `${prefix}${name}`, secure, domain };
  }

  return { name: `${prefix}${DEFAULT_COOKIE}`, secure };
}

// Use this instead of getToken from "next-auth/jwt", which only knows the
// default cookie name and would miss patient sessions.
export async function getToken({
  req,
  secret,
}: {
  req: NextRequest;
  secret?: string;
}): Promise<JWT | null> {
  const cookie = getSessionCookieConfig(resolvePanel(req.headers));

  return getNextAuthToken({
    req,
    ...(secret ? { secret } : {}),
    ...(cookie ? { cookieName: cookie.name, secureCookie: cookie.secure } : {}),
  });
}
