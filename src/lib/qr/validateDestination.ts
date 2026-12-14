import { QR_LIMITS } from "@/constants/qrCode";

type Result = { ok: true; url: string } | { ok: false; error: string };

// eslint-disable-next-line no-control-regex
const CONTROL_OR_SPACE = /[\u0000-\u001F\u007F\s]/;
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

function getAllowedDomains(): string[] {
  return (process.env.QR_ALLOWED_DOMAINS || "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
}

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/**
 * Validates and normalises a QR destination.
 * Allowed: site-relative paths ("/offer") or https URLs on the app's own
 * domain or a domain listed in QR_ALLOWED_DOMAINS.
 * Relative paths are stored relative; absolute URLs are stored normalised.
 */
export function validateDestination(input: string, appUrl: string): Result {
  const value = (input ?? "").trim();

  if (!value) return { ok: false, error: "Destination is required" };
  if (value.length > QR_LIMITS.URL_MAX) {
    return { ok: false, error: `Destination must be at most ${QR_LIMITS.URL_MAX} characters` };
  }
  if (CONTROL_OR_SPACE.test(value)) {
    return { ok: false, error: "Destination must not contain spaces or control characters" };
  }

  const app = new URL(appUrl);

  // Site-relative path
  if (value.startsWith("/")) {
    if (value.startsWith("//") || value.startsWith("/\\")) {
      return { ok: false, error: "Invalid path" };
    }
    let resolved: URL;
    try {
      resolved = new URL(value, app.origin);
    } catch {
      return { ok: false, error: "Invalid path" };
    }
    if (resolved.origin !== app.origin) {
      return { ok: false, error: "Invalid path" };
    }
    return { ok: true, url: `${resolved.pathname}${resolved.search}${resolved.hash}` };
  }

  // Absolute URL
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return { ok: false, error: "Enter a valid https:// URL or a path starting with /" };
  }

  if (parsed.protocol !== "https:") {
    return { ok: false, error: "Only https:// links are allowed" };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "Links with credentials are not allowed" };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    IPV4.test(host) ||
    host.startsWith("[") ||
    !host.includes(".")
  ) {
    return { ok: false, error: "This host is not allowed" };
  }

  const appHost = app.hostname.toLowerCase();
  const allowed =
    hostMatches(host, appHost) ||
    hostMatches(host, appHost.replace(/^www\./, "")) ||
    getAllowedDomains().some((d) => hostMatches(host, d));

  if (!allowed) {
    return {
      ok: false,
      error: `Domain "${host}" is not on the allowed list (QR_ALLOWED_DOMAINS)`,
    };
  }

  return { ok: true, url: parsed.toString() };
}
