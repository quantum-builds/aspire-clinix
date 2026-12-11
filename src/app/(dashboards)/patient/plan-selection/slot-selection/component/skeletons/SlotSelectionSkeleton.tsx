import { Skeleton } from "@/components/ui/skeleton";

// Mirrors the slot rows: a day heading (wraps to two lines on small phones)
// and a wrapping row of time chips.
export function SlotSelectionSkeleton() {
  return (
    <div className="flex w-full flex-col gap-6">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="text-left">
          <Skeleton className="mb-3 h-6 w-4/5 max-w-[320px] rounded bg-white/15 sm:h-7" />
          <div className="flex flex-wrap gap-3">
            {Array.from({ length: 6 }).map((_, chipIndex) => (
              <Skeleton
                key={chipIndex}
                className="h-9 w-[60px] rounded-full bg-white/15 sm:w-16"
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
