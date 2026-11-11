import { Suspense } from "react";
import { StaffAvailabilityChart } from "@/components/staff-availability-chart";
import { Loader2 } from "lucide-react";

export default function SchedulePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Suspense
        fallback={
          <div className="flex items-center justify-center min-h-[40vh] text-zinc-400 gap-2">
            <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
            <span>Loading staff schedule...</span>
          </div>
        }
      >
        <StaffAvailabilityChart />
      </Suspense>
    </div>
  );
}
