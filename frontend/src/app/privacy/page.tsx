import Link from "next/link";
import { ArrowLeft, Shield } from "lucide-react";

export default function PrivacyPolicyPage() {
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
            <Shield className="h-3.5 w-3.5" />
            Privacy Policy
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white">
            Privacy Policy
          </h1>
          <p className="text-xs text-zinc-400">Last updated: December 25, 2026</p>
        </header>

        <section className="space-y-6 text-sm leading-relaxed text-zinc-300">
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-white">1. Information We Collect</h2>
            <p>
              When you book an appointment or sign in with Google, we collect only the basic
              information needed to manage your haircut and grooming appointments:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-zinc-400">
              <li>Your name and verified Google email address (when signing in with Google).</li>
              <li>Your mobile phone number (for booking identification and shop contact).</li>
              <li>Appointment details (selected services, barber, date/time, and optional notes).</li>
            </ul>
          </div>

          <div className="space-y-2">
            <h2 className="text-lg font-bold text-white">2. How We Use Your Information</h2>
            <p>We use this information solely to:</p>
            <ul className="list-disc pl-5 space-y-1 text-zinc-400">
              <li>Confirm, manage, or cancel your barber shop appointments.</li>
              <li>Prevent duplicate or spam bookings and protect available time slots.</li>
              <li>Sync your booking history across devices when signed in with Google.</li>
            </ul>
          </div>

          <div className="space-y-2">
            <h2 className="text-lg font-bold text-white">3. Data Sharing &amp; Storage</h2>
            <p>
              We do <strong>not</strong> sell, rent, or share your personal information with
              third-party advertisers. Your data is stored securely in our application database
              and is only visible to you and authorized shop staff/owner for appointment
              fulfillment.
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="text-lg font-bold text-white">4. Account &amp; Data Deletion</h2>
            <p>
              You may request deletion of your account or booking records at any time by
              contacting us at{" "}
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
