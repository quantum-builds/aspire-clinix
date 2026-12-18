"use client";

import Button from "@/app/(dashboards)/components/Button";
import { TreatmentCardSkeleton } from "@/app/(dashboards)/patient/plan-selection/wellness-treatments/component/skeletons/TreatmentGridSkeleton";
import { getCurrentMembership } from "@/services/membership/membershipQuery";
import {
  applyMemberDiscount,
  getPlanAllowanceCost,
  getPlanAllowanceKind,
  isPlanAllowanceUsed,
} from "@/lib/member-discount";
import {
  parseTreatmentTimes,
  stripTreatmentTimes,
} from "@/lib/treatment-times";
import { panelHref } from "@/lib/panels";
import { TTreatment } from "@/types/common";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { Clock } from "lucide-react";

interface TreatmentCardProps {
  treatment: Omit<TTreatment, "id"> & { id: number | string };
  practitionerId?: string | null;
  slotsHref?: string;
  // Admin treatments store these; Dentally ones carry them in the description.
  activeTime?: number | null;
  totalTime?: number | null;
}

export default function TreatmentCard({
  treatment,
  practitionerId,
  slotsHref,
  activeTime: activeTimeProp,
  totalTime: totalTimeProp,
}: TreatmentCardProps) {
  const searchParams = useSearchParams();
  const type = searchParams.get("type");
  const parsedTimes = parseTreatmentTimes(treatment.description);
  const displayDescription = stripTreatmentTimes(treatment.description);
  const activeTime = activeTimeProp ?? parsedTimes.activeTime;
  const totalTime = totalTimeProp ?? parsedTimes.totalTime;

  const { status: sessionStatus } = useSession();
  const isPatient = sessionStatus === "authenticated";

  const { data: membershipData, isFetched: membershipFetched } = useQuery({
    queryKey: ["currentMembership"],
    queryFn: getCurrentMembership,
    enabled: isPatient,
  });

  if (sessionStatus === "loading" || (isPatient && !membershipFetched)) {
    return <TreatmentCardSkeleton />;
  }

  const membership = membershipData?.data;
  const plan = membership?.plan;

  let showPrice = false;
  // Set when an Essentials/Perform member has to pay for this treatment.
  let discountPercent: number | null = null;

  if (!membership || !plan || membership.status !== "ACTIVE") {
    showPrice = true;
  } else {
    // Each allowance controls its own treatments: Breathwork only its own
    // limit, Hyperbaric its limit or the treatment limit, others the
    // treatment limit. Same rule as the checkout.
    const kind = getPlanAllowanceKind(treatment.id, treatment.name);

    showPrice = isPlanAllowanceUsed(
      kind,
      getPlanAllowanceCost(treatment.id),
      membership,
      plan,
    );

    // Breathwork is never discounted: shown and charged at the original price.
    if (showPrice && kind !== "breathwork") {
      discountPercent = membership.memberDiscountPercent ?? null;
    }
  }

  // Practitioner and duration are worked out by the slots API, not the URL.
  const bookHref = practitionerId
    ? panelHref(
        "wellness",
        `/slot-selection?treatmentId=${treatment.id}${
          type ? `&type=${type}` : ""
        }`,
      )
    : null;

  return (
    <div className="flex flex-col rounded-[28px] border border-white/15 bg-[#56493A73] opacity-0.82 px-6 py-8 text-left  transition hover:border-[var(--wt-amount)]/40 sm:px-8 sm:py-9">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h2 className="min-w-0 font-[family-name:var(--font-cormorant)] text-[30px] font-normal leading-[36px] tracking-[0.9px] text-[var(--wt-name)] sm:text-[36px] sm:leading-[40px]">
          {treatment.name}
        </h2>

        {showPrice && (treatment.price || treatment.code) && (
          <div className="flex flex-col items-end gap-1 text-right">
            {treatment.price && discountPercent ? (
              <>
                <span className="font-gillSans text-base text-[var(--wt-desc)] line-through">
                  £{treatment.price}
                </span>
                <span className="font-[family-name:var(--font-cormorant)] text-[36px] font-normal leading-none text-[var(--wt-amount)] sm:text-[44px]">
                  £{applyMemberDiscount(treatment.price, discountPercent)}
                </span>
                <span className="mt-1 rounded-full border border-[var(--wt-amount)]/50 px-3 py-1 font-gillSans text-xs uppercase tracking-wide text-[var(--wt-amount)]">
                  {discountPercent}% member price
                </span>
              </>
            ) : (
              treatment.price && (
                <span className="font-[family-name:var(--font-cormorant)] text-[36px] font-normal leading-none text-[var(--wt-amount)] sm:text-[44px]">
                  £{treatment.price}
                </span>
              )
            )}
          </div>
        )}
      </div>

      {displayDescription && (
        <div
          className="mt-6 font-gillSans text-base leading-7 text-[var(--wt-desc)] sm:text-lg sm:leading-8 [&_p]:m-0 [&_strong]:text-[var(--wt-name)]"
          dangerouslySetInnerHTML={{ __html: displayDescription }}
        />
      )}

      <div className="mt-8 h-px w-full bg-white/10" />

      <div className="mt-8 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        {activeTime || totalTime ? (
          <div className="flex flex-col gap-2">
            {activeTime ? (
              <div className="flex items-center gap-3 font-gillSans text-sm text-[var(--wt-desc)] sm:text-base">
                <Clock
                  className="h-5 w-5 shrink-0 text-[var(--wt-name)]"
                  strokeWidth={1.5}
                />
                <span>
                  Active treatment time:{" "}
                  <span className="font-medium text-[var(--wt-name)]">
                    {activeTime} minutes
                  </span>
                </span>
              </div>
            ) : null}
            {totalTime ? (
              <div className="flex items-center gap-3 font-gillSans text-sm text-[var(--wt-desc)] sm:text-base">
                <Clock
                  className="h-5 w-5 shrink-0 text-[var(--wt-name)]"
                  strokeWidth={1.5}
                />
                <span>
                  Total experience time:{" "}
                  <span className="font-medium text-[var(--wt-name)]">
                    {totalTime} minutes
                  </span>
                </span>
              </div>
            ) : null}
          </div>
        ) : treatment.duration ? (
          <div className="flex items-center gap-3 font-gillSans text-sm text-[var(--wt-desc)] sm:text-base">
            <Clock
              className="h-5 w-5 shrink-0 text-[var(--wt-name)]"
              strokeWidth={1.5}
            />
            <span>
              Duration:{" "}
              <span className="font-medium text-[var(--wt-name)]">
                {treatment.duration} minutes
              </span>
            </span>
          </div>
        ) : (
          <span />
        )}

        {slotsHref || practitionerId ? (
          <Button
            text="Book Treatment"
            className="!h-9 !w-full !rounded-full !bg-[var(--wt-btn)] !px-2 !py-[10px] text-[12px] !font-medium !uppercase !tracking-wide !text-[#0b0a08] hover:!opacity-90 sm:!w-[163.5px]"
            href={slotsHref ?? bookHref!}
          />
        ) : (
          <button
            type="button"
            disabled
            title="No practitioner is currently assigned to this treatment."
            className="flex h-9 w-full cursor-not-allowed items-center justify-center rounded-full bg-[var(--wt-btn)] px-2 py-[10px] text-[12px] font-medium uppercase tracking-wide text-[#0b0a08] opacity-50 sm:w-[163.5px]"
          >
            Practitioner unavailable
          </button>
        )}
      </div>
    </div>
  );
}
