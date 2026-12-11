import { Skeleton } from "@/components/ui/skeleton";

// Mirrors TreatmentCard: same padding, and the footer stacks on mobile with a
// full-width button, side by side from `sm` up.
export function TreatmentCardSkeleton() {
  return (
    <div className="flex flex-col rounded-[28px] border border-white/15 bg-[#56493A73] px-6 py-8 sm:px-8 sm:py-9">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <Skeleton className="h-8 w-3/5 rounded bg-white/15 sm:h-10 sm:w-2/3" />
        <Skeleton className="h-8 w-16 rounded bg-white/15 sm:h-10 sm:w-20" />
      </div>

      <div className="mt-6 flex flex-col gap-3">
        <Skeleton className="h-4 w-full rounded bg-white/15" />
        <Skeleton className="h-4 w-full rounded bg-white/15" />
        <Skeleton className="h-4 w-4/5 rounded bg-white/15 sm:w-5/6" />
      </div>

      <div className="mt-8 h-px w-full bg-white/10" />

      <div className="mt-8 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-5 w-48 max-w-full rounded bg-white/15 sm:w-56" />
          <Skeleton className="h-5 w-44 max-w-full rounded bg-white/15 sm:w-52" />
        </div>
        <Skeleton className="h-9 w-full rounded-full bg-white/15 sm:w-[163.5px]" />
      </div>
    </div>
  );
}

export function TreatmentGridSkeleton() {
  return (
    <div className="grid gap-6 text-left">
      {Array.from({ length: 2 }).map((_, index) => (
        <TreatmentCardSkeleton key={index} />
      ))}
    </div>
  );
}
