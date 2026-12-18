// Maps subdomains to panels and builds links between them.
// Imported by the middleware and by client components, so it must not use Node
// APIs or Prisma.
//
// "Internal" path: the real route, with the folder prefix (/patient/store).
// "External" path: what the browser shows on a panel's own host (/store).
//
// When any of the host vars is missing the app runs in path mode: one host,
// prefixed URLs.

export type Panel = "patient" | "wellness" | "dentist" | "admin" | "book";

type HeaderReader = Pick<Headers, "get">;

// Sent by server-side calls to our own API, whose host says nothing about which
// panel the visitor is on. It only selects which session cookie is read.
export const PANEL_HEADER = "x-aspire-panel";

const WELLNESS_PREFIX = "/patient/plan-selection";

// Pages of the wellness flow that live under WELLNESS_PREFIX.
const WELLNESS_PAGES = [
  "/wellness-treatments",
  "/plans",
  "/slot-selection",
  "/appointment-booked",
];

// Patient pages that the wellness host serves itself.
const PATIENT_AUTH_PAGES = ["/login", "/otp-verify", "/register"];

// Served as they are on every host.
const SHARED_PREFIXES = [
  "/api",
  "/go",
  "/access",
  "/403",
  "/api-doc",
  "/_next",
  "/assets",
  "/videos",
];

const LANDING_PATHS: Record<Panel, string> = {
  patient: "/appointments/upcoming",
  wellness: "/wellness-treatments",
  dentist: "/appointments/upcoming",
  admin: "/appointments/upcoming",
  book: "/",
};

// Each variable is written out in full because Next.js only inlines literal
// NEXT_PUBLIC_* references into the browser bundle.
const HOSTS: Record<Panel, string> = {
  patient: normalizeHost(process.env.NEXT_PUBLIC_PATIENT_HOST),
  wellness: normalizeHost(process.env.NEXT_PUBLIC_WELLNESS_HOST),
  dentist: normalizeHost(process.env.NEXT_PUBLIC_DENTIST_HOST),
  admin: normalizeHost(process.env.NEXT_PUBLIC_ADMIN_HOST),
  book: normalizeHost(process.env.NEXT_PUBLIC_BOOK_HOST),
};

const PANELS = Object.keys(HOSTS) as Panel[];

export function normalizeHost(host: string | null | undefined): string {
  return (host ?? "").split(",")[0].trim().toLowerCase();
}

function hasPrefix(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

// A single leading slash, so the result can never be read as "//other-host".
function stripPrefix(path: string, prefix: string): string {
  return `/${path.slice(prefix.length).replace(/^[\\/]+/, "")}`;
}

export function isSubdomainMode(): boolean {
  return PANELS.every((panel) => HOSTS[panel] !== "");
}

export function usesHttps(): boolean {
  return !(process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("http://");
}

export function getRequestHost(headers: HeaderReader): string {
  return normalizeHost(headers.get("x-forwarded-host") || headers.get("host"));
}

export function getPanelForHost(host: string): Panel | null {
  if (!isSubdomainMode()) return null;
  return PANELS.find((panel) => HOSTS[panel] === normalizeHost(host)) ?? null;
}

// The request host wins; the header only counts on a host that is not a panel.
export function resolvePanel(headers: HeaderReader): Panel | null {
  if (!isSubdomainMode()) return null;

  const fromHost = getPanelForHost(getRequestHost(headers));
  if (fromHost) return fromHost;

  const fromHeader = headers.get(PANEL_HEADER);
  return PANELS.find((panel) => panel === fromHeader) ?? null;
}

export function getLandingPath(panel: Panel): string {
  return LANDING_PATHS[panel];
}

export function isSharedPath(path: string): boolean {
  return (
    SHARED_PREFIXES.some((prefix) => hasPrefix(path, prefix)) ||
    /\.[a-z0-9]+$/i.test(path)
  );
}

// Which panel owns a prefixed path, and its URL there. Null when the path has
// no panel prefix. `current` keeps the login pages on the wellness host.
export function toExternal(
  path: string,
  current?: Panel | null,
): { panel: Panel; path: string } | null {
  if (hasPrefix(path, WELLNESS_PREFIX)) {
    return { panel: "wellness", path: stripPrefix(path, WELLNESS_PREFIX) };
  }

  if (hasPrefix(path, "/patient")) {
    const rest = stripPrefix(path, "/patient");
    const staysOnWellness =
      current === "wellness" && PATIENT_AUTH_PAGES.includes(rest);
    return { panel: staysOnWellness ? "wellness" : "patient", path: rest };
  }

  if (hasPrefix(path, "/dentist")) {
    return { panel: "dentist", path: stripPrefix(path, "/dentist") };
  }

  if (hasPrefix(path, "/clinic")) {
    return { panel: "admin", path: stripPrefix(path, "/clinic") };
  }

  return null;
}

// The real route behind a panel URL. Paths that already have a prefix are
// returned unchanged. Takes a pathname, without a query string.
export function toInternalPath(panel: Panel, path: string): string {
  if (panel === "book" || toExternal(path)) return path;

  const rest = path === "/" ? "" : path;

  if (panel === "dentist") return `/dentist${rest}`;
  if (panel === "admin") return `/clinic${rest}`;

  if (
    panel === "wellness" &&
    WELLNESS_PAGES.some((page) => hasPrefix(path, page))
  ) {
    return `${WELLNESS_PREFIX}${rest}`;
  }

  return `/patient${rest}`;
}

export function getPanelOrigin(panel: Panel): string {
  return `${usesHttps() ? "https" : "http"}://${HOSTS[panel]}`;
}

function toPrefixedHref(panel: Panel, href: string): string {
  const queryStart = href.search(/[?#]/);
  if (queryStart === -1) return toInternalPath(panel, href);
  return (
    toInternalPath(panel, href.slice(0, queryStart)) + href.slice(queryStart)
  );
}

// Absolute link, for emails and Stripe. `path` is the clean path on that panel.
// `legacyBase` is the base URL to use in path mode (default NEXT_PUBLIC_APP_URL).
// Built by concatenation: URL() would encode Stripe's {CHECKOUT_SESSION_ID}.
export function panelUrl(
  panel: Panel,
  path: string,
  legacyBase?: string,
): string {
  if (isSubdomainMode()) return `${getPanelOrigin(panel)}${path}`;

  const base = (legacyBase || process.env.NEXT_PUBLIC_APP_URL || "").replace(
    /\/+$/,
    "",
  );
  return `${base}${toPrefixedHref(panel, path)}`;
}

// Link from inside the app to another panel. Relative in path mode, so preview
// deployments stay on their own host.
export function panelHref(panel: Panel, path: string): string {
  return isSubdomainMode()
    ? `${getPanelOrigin(panel)}${path}`
    : toPrefixedHref(panel, path);
}
