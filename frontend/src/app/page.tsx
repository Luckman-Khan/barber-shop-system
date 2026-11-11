import { Suspense } from "react";
import { CustomerBooking } from "@/components/customer-booking";
import { Loader2 } from "lucide-react";

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-[60vh] text-zinc-400 gap-2">
          <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
          <span>Loading booking studio...</span>
        </div>
      }
    >
      <CustomerBooking />
    </Suspense>
  );
}
