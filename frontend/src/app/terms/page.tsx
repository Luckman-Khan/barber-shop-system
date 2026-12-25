import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";

export default function TermsOfServicePage() {
  return (
    <main className="min-h-screen bg-[#0d1117] px-4 py-12 text-zinc-100 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-8">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-orange-400 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Home
        </Link>

        <header className="space-y-3 border-b border-zinc-800 pb-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1 text-xs font-bold text-orange-400">
            <FileText className="h-3.5 w-3.5" />
            Terms of Service
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white">
            Terms of Service
          </h1>
          <p className="text-xs text-zinc-400">Last updated: December 25, 2026</p>
        </header>

        <section className="space-y-6 text-sm leading-relaxed text-zinc-300">
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-white">1. Appointments &amp; Confirmation</h2>
            <p>
              Online booking requests are marked <strong>Pending</strong> until accepted by your
              selected barber. Unaccepted requests automatically expire after the shop&apos;s
              configured expiry window. When multiple customers request the same slot, the first
              request accepted by the barber is confirmed.
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="text-lg font-bold text-white">2. Cancellations &amp; Arrivals</h2>
            <p>
              Please arrive on time for your confirmed appointment. If you cannot attend, cancel
              your booking in advance through <strong>My Bookings</strong> so the slot can be
              offered to other customers.
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="text-lg font-bold text-white">3. Pricing &amp; Services</h2>
            <p>
              Listed prices and durations are estimates for standard services. Final pricing for
              consultations or custom requests is confirmed at the shop with your barber.
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="text-lg font-bold text-white">4. Contact</h2>
            <p>
              For questions about these terms, contact{" "}
              <a
                href="mailto:luckmankhan005@gmail.com"
                className="text-orange-400 underline hover:text-orange-300"
              >
                luckmankhan005@gmail.com
              </a>
              .
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
