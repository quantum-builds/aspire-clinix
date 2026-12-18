import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "@/lib/authToken";
import {
  getLandingPath,
  getPanelForHost,
  getPanelOrigin,
  getRequestHost,
  isSharedPath,
  isSubdomainMode,
  normalizeHost,
  toExternal,
  toInternalPath,
  type Panel,
} from "@/lib/panels";
import {
  PLAN_ACCESS_COOKIE,
  getExpectedToken,
  isAccessGateEnabled,
  safeEqual,
} from "@/lib/planAccess";
import { safeRedirectPath } from "@/lib/safeRedirect";

const secret = process.env.NEXTAUTH_SECRET; // required for getToken

const WELLNESS_HOME = "/patient/plan-selection/wellness-treatments";

// Redirects are temporary (307): browsers cache permanent ones, which would
// make a rollback unreliable.
function redirectToPanel(panel: Panel, path: string, search: string) {
  return NextResponse.redirect(
    new URL(`${path}${search}`, getPanelOrigin(panel)),
  );
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const host = getRequestHost(request.headers);

  // ---- Old production URL: send people to the new hosts ----
  if (isSubdomainMode() && host === normalizeHost(process.env.LEGACY_HOST)) {
    const target = toExternal(pathname);
    if (target) return redirectToPanel(target.panel, target.path, search);
    if (pathname === "/") return redirectToPanel("book", "/", search);
    return NextResponse.next();
  }

  const panel = getPanelForHost(host);

  // Not a panel host (localhost, preview URLs, api.): prefixed paths, as is.
  if (!panel) return authorize(request, pathname, null);

  // ---- Panel hosts ----

  // Prefixed paths go to their clean URL, on this host or another one. This
  // runs before the shared-path check so "/patient/x.png" cannot skip it.
  const prefixed = toExternal(pathname, panel);
  if (prefixed) {
    return prefixed.panel === panel
      ? NextResponse.redirect(new URL(`${prefixed.path}${search}`, request.url))
      : redirectToPanel(prefixed.panel, prefixed.path, search);
  }

  if (panel === "book") return NextResponse.next();

  if (pathname === "/") {
    return NextResponse.redirect(
      new URL(`${getLandingPath(panel)}${search}`, request.url),
    );
  }

  if (isSharedPath(pathname)) return NextResponse.next();

  // A clean path can still belong to another host: /plan-selection/* on the
  // patient host, or a dashboard page on the wellness host.
  const internalPath = toInternalPath(panel, pathname);
  const owner = toExternal(internalPath, panel);
  if (owner && owner.panel !== panel) {
    return redirectToPanel(owner.panel, owner.path, search);
  }

  return authorize(request, internalPath, panel);
}

// Auth and role rules. `pathname` is always the internal (prefixed) path;
// `panel` is null in path mode.
async function authorize(
  request: NextRequest,
  pathname: string,
  panel: Panel | null,
) {
  const { search } = request.nextUrl;

  // Serve the page: on a panel host the URL has no prefix, so rewrite to it.
  const serve = () => {
    if (!panel) return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    return NextResponse.rewrite(url);
  };

  // Redirect to an internal path, using the clean URL on panel hosts.
  const redirectTo = (target: string) => {
    const url = new URL(target, request.url);
    const external = panel ? toExternal(url.pathname, panel) : null;
    if (external && external.panel !== panel) {
      return redirectToPanel(external.panel, external.path, url.search);
    }
    const path = external ? external.path : url.pathname;
    return NextResponse.redirect(new URL(`${path}${url.search}`, request.url));
  };

  const currentPath = panel
    ? (toExternal(pathname, panel)?.path ?? pathname)
    : pathname;

  const redirectToLogin = (loginPath: string) =>
    redirectTo(`${loginPath}?redirectTo=${encodeURIComponent(currentPath)}`);

  // ---- Wellness booking flow ----
  // Public (no login required) so visitors can book from the landing page
  // or dashboard. The module is still under development, so the access
  // password gate stays in place for everyone.
  if (pathname.startsWith("/patient/plan-selection")) {
    if (isAccessGateEnabled()) {
      const accessCookie = request.cookies.get(PLAN_ACCESS_COOKIE)?.value ?? "";
      const hasAccess =
        accessCookie !== "" &&
        safeEqual(accessCookie, await getExpectedToken());

      if (!hasAccess) {
        return redirectTo(
          `/access?next=${encodeURIComponent(currentPath + search)}`,
        );
      }
    }

    return serve();
  }

  // Define public routes
  const patientPublic = [
    "/patient/login",
    "/patient/otp-verify",
    "/patient/register",
  ];
  const dentistPublic = [
    "/dentist/login",
    "/dentist/otp-verify",
    "/dentist/register",
  ];
  const clinicPublic = [
    "/clinic/login",
    "/clinic/register",
    "/clinic/otp-verify",
  ];

  // Dentist role-based route permissions
  const dentistAllowedRoutes: Record<string, string[]> = {
    DENTALLY_PRACTITIONER: [
      "/dentist/appointments",
      "/dentist/appointments/upcoming",
      "/dentist/appointments/past",
      "/dentist/referral-request",
      "/dentist/profile",
      "/dentist/referral-history",
    ],
    REFERRING_DENTIST: [
      "/dentist/appointments",
      "/dentist/referral-history",
      "/dentist/loyalty-points",
      "/dentist/profile",
    ],
  };

  // Get token
  const token = await getToken({ req: request, secret });
  // ---- 1. If no token ----
  if (!token) {
    if (pathname.startsWith("/patient") && !patientPublic.includes(pathname)) {
      return redirectToLogin("/patient/login");
    }

    if (pathname.startsWith("/dentist") && !dentistPublic.includes(pathname)) {
      return redirectToLogin("/dentist/login");
    }

    if (pathname.startsWith("/clinic") && !clinicPublic.includes(pathname)) {
      return redirectToLogin("/clinic/login");
    }

    return serve();
  }

  // =========================================================
  // 2. USER IS LOGGED IN
  // =========================================================

  const role = token.role as string;

  // Already logged-in patient should not see login/register/otp pages
  if (patientPublic.includes(pathname) && role === "PATIENT") {
    return redirectTo(
      safeRedirectPath(
        request.nextUrl.searchParams.get("redirectTo"),
        panel === "wellness" ? WELLNESS_HOME : "/patient",
      ),
    );
  }

  // Already logged-in dentist should not see login/register/otp pages
  if (
    dentistPublic.includes(pathname) &&
    (role === "DENTALLY_PRACTITIONER" || role === "REFERRING_DENTIST")
  ) {
    return redirectTo("/dentist");
  }
  if (clinicPublic.includes(pathname) && role === "ADMIN") {
    return redirectTo("/clinic");
  }

  // ---- 3. Protect role-based paths ----
  if (
    pathname.startsWith("/patient") &&
    !patientPublic.includes(pathname) &&
    role !== "PATIENT"
  ) {
    return redirectToLogin("/patient/login");
  }

  // Dentist routes
  if (
    pathname.startsWith("/dentist") &&
    !dentistPublic.includes(pathname) &&
    !(role === "DENTALLY_PRACTITIONER" || role === "REFERRING_DENTIST")
  ) {
    return redirectToLogin("/dentist/login");
  }

  // Clinic/Admin routes
  if (
    pathname.startsWith("/clinic") &&
    !clinicPublic.includes(pathname) &&
    role !== "ADMIN"
  ) {
    return redirectToLogin("/clinic/login");
  }

  // ---- 4. Dentist role-specific restrictions ----

  if (
    role === "REFERRING_DENTIST" &&
    pathname.startsWith("/dentist/appointments/upcoming")
  ) {
    return redirectTo("/dentist/referral-history");
  }

  if (
    pathname.startsWith("/dentist") &&
    (role === "DENTALLY_PRACTITIONER" || role === "REFERRING_DENTIST")
  ) {
    const allowedRoutes = dentistAllowedRoutes[role] || [];

    const isAllowed = allowedRoutes.some((route) => pathname.startsWith(route));

    if (!isAllowed) {
      return redirectTo("/403");
    }
  }

  return serve();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/).*)"],
};
