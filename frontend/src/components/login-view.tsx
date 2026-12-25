"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, KeyRound, Lock, Shield } from "lucide-react";

import {
  api,
  getAuthUser,
  logoutUser,
  setAuthenticatedSession,
  type AuthUser,
  type PINStatusResponse,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type LoginStep = "phone" | "setup" | "login";

export function LoginView() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => getAuthUser());
  const [step, setStep] = useState<LoginStep>("phone");
  const [staffStatus, setStaffStatus] = useState<PINStatusResponse | null>(null);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handlePhoneCheck(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const trimmedPhone = phoneNumber.trim();
    if (!trimmedPhone) {
      setError("Enter your registered staff or owner phone number.");
      return;
    }

    setIsSubmitting(true);
    try {
      const status = await api.checkPinStatus(trimmedPhone);
      if (!status.exists) {
        setError("No staff or owner account found for this phone number. Customers do not need an account.");
        return;
      }
      setStaffStatus(status);
      setPin("");
      setConfirmPin("");
      setInviteCode("");
      setStep(status.has_pin ? "login" : "setup");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to verify phone number.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handlePinSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!/^\d{4}$/.test(pin)) {
      setError("Enter a 4-digit numeric PIN.");
      return;
    }

    if (step === "setup" && pin !== confirmPin) {
      setError("PINs do not match. Please re-enter the same 4-digit PIN.");
      return;
    }

    if (step === "setup" && staffStatus?.requires_invite && !/^\d{6}$/.test(inviteCode.trim())) {
      setError("Enter the 6-digit invite code provided by the shop owner.");
      return;
    }

    setIsSubmitting(true);
    try {
      const session =
        step === "setup"
          ? await api.setupPin(phoneNumber.trim(), pin, inviteCode.trim() || undefined)
          : await api.pinLogin(phoneNumber.trim(), pin);
      setAuthenticatedSession(session.user, session.access_token);
      setCurrentUser(session.user);
      router.push("/dashboard");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to sign in.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleBackToPhone() {
    setStep("phone");
    setStaffStatus(null);
    setPin("");
    setConfirmPin("");
    setError(null);
  }

  function handleLogout() {
    logoutUser();
    setCurrentUser(null);
    handleBackToPhone();
  }

  return (
    <main className="min-h-screen bg-[#0d1117] pb-16 text-zinc-100">
      <section className="border-b border-zinc-800 bg-[#0d1117] py-12 text-center">
        <div className="mx-auto flex max-w-4xl flex-col items-center px-4 sm:px-6">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-orange-500/40 bg-[#1c1e24] text-orange-500 shadow-xl shadow-orange-500/20">
            <Shield className="h-8 w-8 text-orange-400" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            STAFF <span className="text-[#FF5722]">PORTAL</span>
          </h1>
          <p className="mt-2 max-w-lg text-sm text-zinc-400 sm:text-base">
            Shop owners and barbers can sign in with their registered phone number and four-digit PIN.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-md px-4 py-10 sm:px-6">
        {currentUser ? (
          <Card className="border-zinc-800 bg-zinc-900/70">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-white">
                <CheckCircle2 className="h-5 w-5 text-emerald-400" /> Signed in
              </CardTitle>
              <CardDescription>You stay signed in on this browser until you log out or your session expires.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/50 p-4 text-sm">
                <p className="font-semibold text-zinc-100">{currentUser.name}</p>
                <p className="mt-1 font-mono text-xs text-zinc-400">{currentUser.phone_number}</p>
                <Badge className="mt-3 bg-orange-500/15 text-orange-300">{currentUser.role}</Badge>
              </div>
              <div className="flex gap-3">
                <Button
                  className="flex-1 bg-[#FF5722] hover:bg-[#F4511E]"
                  onClick={() => router.push(currentUser.role === "CUSTOMER" ? "/my-bookings" : "/dashboard")}
                >
                  {currentUser.role === "CUSTOMER" ? "My bookings" : "Open dashboard"}
                </Button>
                <Button className="flex-1" variant="outline" onClick={handleLogout}>Log out</Button>
              </div>
            </CardContent>
          </Card>
        ) : step === "phone" ? (
          <Card className="border-zinc-800 bg-zinc-900/70">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-white"><Lock className="h-5 w-5 text-orange-400" /> Sign in</CardTitle>
              <CardDescription>Continue with Google (customers, barbers &amp; owner) or sign in with your registered staff phone and PIN.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <GoogleSignInButton
                onSuccess={(user) => {
                  setCurrentUser(user);
                  router.push(user.role === "CUSTOMER" ? "/my-bookings" : "/dashboard");
                }}
                onError={(msg) => setError(msg)}
              />

              <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-zinc-500">
                <span className="h-px flex-1 bg-zinc-800" />
                <span>or staff phone &amp; PIN</span>
                <span className="h-px flex-1 bg-zinc-800" />
              </div>

              <form className="space-y-5" onSubmit={handlePhoneCheck}>
                <div>
                  <Label htmlFor="phone-number">Registered mobile number</Label>
                  <Input id="phone-number" type="tel" autoComplete="tel" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} placeholder="Enter registered mobile number" className="mt-2 bg-zinc-950" required />
                </div>
                {error && <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">{error}</p>}
                <Button type="submit" disabled={isSubmitting} className="w-full bg-[#FF5722] font-bold hover:bg-[#F4511E]">
                  {isSubmitting ? "Checking…" : "Continue"}
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-zinc-800 bg-zinc-900/70">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-white">
                  {step === "setup" ? (
                    <>
                      <KeyRound className="h-5 w-5 text-amber-400" /> Set up your PIN
                    </>
                  ) : (
                    <>
                      <Lock className="h-5 w-5 text-orange-400" /> Enter your PIN
                    </>
                  )}
                </CardTitle>
                {staffStatus?.role && (
                  <Badge className="bg-orange-500/15 text-orange-300">{staffStatus.role}</Badge>
                )}
              </div>
              <CardDescription>
                {step === "setup"
                  ? `Welcome, ${staffStatus?.name ?? "team member"}! Choose a 4-digit PIN for your future logins.`
                  : `Welcome back, ${staffStatus?.name ?? "team member"}. Enter your 4-digit PIN for ${phoneNumber}.`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form className="space-y-5" onSubmit={handlePinSubmit}>
                <div>
                  <Label htmlFor="staff-pin">
                    {step === "setup" ? "Create 4-digit PIN" : "Four-digit PIN"}
                  </Label>
                  <Input
                    id="staff-pin"
                    type="password"
                    inputMode="numeric"
                    autoComplete={step === "setup" ? "new-password" : "current-password"}
                    maxLength={4}
                    value={pin}
                    onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
                    placeholder="••••"
                    className="mt-2 bg-zinc-950 text-center text-lg tracking-[0.5em]"
                    autoFocus
                    required
                  />
                </div>
                {step === "setup" && staffStatus?.requires_invite && (
                  <div>
                    <Label htmlFor="invite-code">6-digit owner invite code</Label>
                    <Input
                      id="invite-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={inviteCode}
                      onChange={(event) => setInviteCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="123456"
                      className="mt-2 bg-zinc-950 text-center font-mono text-lg tracking-[0.35em]"
                      required
                    />
                  </div>
                )}
                {step === "setup" && (
                  <div>
                    <Label htmlFor="confirm-staff-pin">Confirm 4-digit PIN</Label>
                    <Input
                      id="confirm-staff-pin"
                      type="password"
                      inputMode="numeric"
                      autoComplete="new-password"
                      maxLength={4}
                      value={confirmPin}
                      onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
                      placeholder="••••"
                      className="mt-2 bg-zinc-950 text-center text-lg tracking-[0.5em]"
                      required
                    />
                  </div>
                )}
                {error && <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">{error}</p>}
                <div className="space-y-2">
                  <Button type="submit" disabled={isSubmitting} className="w-full bg-[#FF5722] font-bold hover:bg-[#F4511E]">
                    {isSubmitting
                      ? step === "setup"
                        ? "Saving PIN…"
                        : "Signing in…"
                      : step === "setup"
                        ? "Save PIN & sign in"
                        : "Sign in to dashboard"}
                  </Button>
                  <Button type="button" variant="ghost" onClick={handleBackToPhone} className="w-full text-xs text-zinc-400 hover:text-white">
                    <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                    Use a different phone number
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  );
}
