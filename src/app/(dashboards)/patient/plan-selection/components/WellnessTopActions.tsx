"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { usePanelPathname } from "@/hooks/usePanelPathname";

const TREATMENTS_PATH = "/patient/plan-selection/wellness-treatments";
const PLANS_PATH = "/patient/plan-selection/plans";

// Treatment page links to the plan page; every other wellness page links back
// to treatments.
function getSecondaryAction(pathname: string) {
  return pathname === TREATMENTS_PATH
    ? { label: "View plans", href: PLANS_PATH }
    : { label: "View Treatments", href: TREATMENTS_PATH };
}

function getLoginHref(pathname: string, search: string) {
  const returnTo = search ? `${pathname}?${search}` : pathname;
  return `/patient/login?redirectTo=${encodeURIComponent(returnTo)}`;
}

function TopActions({ search }: { search: string }) {
  const { status } = useSession();
  const pathname = usePanelPathname("wellness");
  const isAuthenticated = status === "authenticated";
  const loginHref = getLoginHref(pathname, search);
  const secondaryAction = getSecondaryAction(pathname);

  return (
    <div className="relative z-20 w-full border-b border-white/5">
      <div className="mx-auto flex w-full max-w-[1400px] flex-col items-center gap-3 px-4 py-3 sm:px-6 lg:flex-row justify-end lg:gap-4 lg:px-8">
        {!isAuthenticated && (
          <>
            <p className="flex items-center gap-2.5 font-gillSans text-xs text-[#A8A196] sm:text-sm">
              <span
                aria-hidden
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#8A7458]"
              />
              <span>Already have a plan?</span>
              <Link
                href={loginHref}
                className="text-[var(--wt-amount)] hover:underline decoration-[var(--wt-amount)]/50 underline-offset-4 transition hover:decoration-[var(--wt-amount)]"
              >
                Sign in to access your plan prices.
              </Link>
            </p>

            <span
              aria-hidden
              className="hidden h-5 w-px bg-white/15 lg:block"
            />
          </>
        )}

        <div className="flex items-center gap-3">
          {!isAuthenticated && (
            <Link
              href={loginHref}
              className="flex h-9 items-center justify-center rounded-full border border-white/15 px-5 font-gillSans text-xs font-medium uppercase leading-none tracking-wide text-[var(--wt-name)] transition hover:border-[var(--wt-amount)] sm:text-sm"
            >
              <span className="mt-1">Sign in</span>
            </Link>
          )}
          <Link
            href={secondaryAction.href}
            className="flex h-9 items-center justify-center rounded-full bg-[var(--wt-amount)] px-5 font-gillSans text-xs font-medium uppercase leading-none tracking-wide text-[#0B0A08] transition hover:opacity-90 sm:text-sm"
          >
            <span className="mt-1">{secondaryAction.label}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

function TopActionsWithSearch() {
  const searchParams = useSearchParams();
  return <TopActions search={searchParams.toString()} />;
}

export default function WellnessTopActions() {
  // useSearchParams needs a Suspense boundary; the fallback renders the same
  // header without the query string until it resolves.
  return (
    <Suspense fallback={<TopActions search="" />}>
      <TopActionsWithSearch />
    </Suspense>
  );
}
