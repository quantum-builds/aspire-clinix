"use client";

import TreatmentCard from "@/app/(dashboards)/components/custom-components/TreatmentCard";
import { getPlanAllowanceKind } from "@/lib/member-discount";
import { useGetTreatments } from "@/services/treatments/treatmentQuery";
import { TreatmentGridSkeleton } from "./skeletons/TreatmentGridSkeleton";

interface DbTreatmentGridProps {
  // "exclude": every admin treatment except Breathwork.
  // "only": just Breathwork, listed after the Contrast Sessions.
  breathwork?: "exclude" | "only";
}

export default function DbTreatmentGrid({
  breathwork = "exclude",
}: DbTreatmentGridProps) {
  const { data: treatments, isLoading, isError } = useGetTreatments();

  if (isLoading) {
    // One skeleton is enough: the "only" grid stays empty while loading.
    return breathwork === "exclude" ? <TreatmentGridSkeleton /> : null;
  }

  const activeTreatments = (treatments ?? []).filter(
    (treatment) =>
      treatment.isActive &&
      (getPlanAllowanceKind(treatment.id, treatment.name) === "breathwork") ===
        (breathwork === "only"),
  );

  if (isError || activeTreatments.length === 0) {
    return null;
  }

  return (
    <div className="grid gap-6 text-left">
      {activeTreatments.map((treatment) => (
        <TreatmentCard
          key={treatment.id}
          treatment={{
            id: treatment.id,
            name: treatment.name,
            description: treatment.description,
            price: treatment.price,
          }}
          slotsHref={`/patient/plan-selection/wellness-treatments/${treatment.id}/slots`}
          activeTime={treatment.activeTime}
          totalTime={treatment.totalExperienceTime}
        />
      ))}
    </div>
  );
}
