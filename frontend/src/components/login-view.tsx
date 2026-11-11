"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Scissors,
  Crown,
  ArrowRight,
  CheckCircle2,
  Lock,
  Zap,
  Shield,
} from "lucide-react";
import {
  AuthUser,
  demoAccounts,
  getAuthUser,
  logoutUser,
  setAuthUser,
  UserRole,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginView() {
  const router = useRouter();
  const [currentUser, setCurrentUserState] = useState<AuthUser | null>(() => {
    if (typeof window !== "undefined") {
      return getAuthUser();
    }
    return null;
  });
  const [customPhone, setCustomPhone] = useState("+15550201010");
  const [customName, setCustomName] = useState("Ari Stone");
  const [customRole, setCustomRole] = useState<UserRole>("STAFF");
  const [notice, setNotice] = useState<string | null>(null);

  const handleSelectAccount = (account: AuthUser) => {
    setAuthUser(account);
    setCurrentUserState(account);
    setNotice(`Signed in as ${account.name} (${account.role})`);

    setTimeout(() => {
      if (account.role === "CUSTOMER") {
        router.push("/my-bookings");
      } else {
        router.push("/dashboard");
      }
    }, 350);
  };

  const handleCustomLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customPhone.trim() || !customName.trim()) {
      setNotice("Please provide both name and phone number.");
      return;
    }

    const newUser: AuthUser = {
      id: crypto.randomUUID(),
      name: customName.trim(),
      phone_number: customPhone.trim(),
      role: customRole,
    };

    setAuthUser(newUser);
    setCurrentUserState(newUser);
    setNotice(`Signed in as ${newUser.name} (${newUser.role})`);

    setTimeout(() => {
      if (newUser.role === "CUSTOMER") {
        router.push("/my-bookings");
      } else {
        router.push("/dashboard");
      }
    }, 350);
  };

  const handleLogout = () => {
    logoutUser();
    setCurrentUserState(null);
    setNotice("Logged out successfully.");
  };

  return (
    <main className="min-h-screen pb-16 bg-[#0d1117] text-zinc-100">
      {/* Header */}
      <section className="border-b border-zinc-800 bg-[#0d1117] py-12 text-center">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 flex flex-col items-center">
          <div className="h-16 w-16 rounded-full bg-[#1c1e24] border border-orange-500/40 flex items-center justify-center text-orange-500 shadow-xl shadow-orange-500/20 mb-4">
            <Shield className="h-8 w-8 text-orange-400" />
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white uppercase font-sans">
            PORTAL <span className="text-[#FF5722]">AUTHENTICATION</span>
          </h1>

          <p className="mt-2 text-sm sm:text-base text-zinc-400 max-w-lg">
            Sign in to access your designated workspace. Each tab is strictly isolated to its authenticated role.
          </p>

          {currentUser && (
            <div className="mt-5 inline-flex items-center gap-3 px-4 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs">
              <span className="text-zinc-400">Currently active on this tab:</span>
              <strong className="text-orange-400">{currentUser.name}</strong>
              <Badge variant="outline" className="text-[10px] text-zinc-300">
                {currentUser.role}
              </Badge>
              <button
                onClick={handleLogout}
                className="text-xs text-rose-400 hover:text-rose-300 underline ml-2"
              >
                Sign out
              </button>
            </div>
          )}

          {notice && (
            <div className="mt-4 p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="h-4 w-4" />
              <span>{notice}</span>
            </div>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-8">
        {/* Sign-In Personas */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Zap className="h-4 w-4 text-orange-500" />
              Select Your Role to Sign In
            </h2>
            <span className="text-xs text-zinc-500 font-mono">Strict Role Isolation</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Staff Barber 1: Ari Stone */}
            <Card
              onClick={() => handleSelectAccount(demoAccounts[1])}
              className="border-zinc-800 bg-zinc-900/80 hover:border-sky-500/80 hover:bg-zinc-900 transition-all cursor-pointer group shadow-lg flex flex-col justify-between"
            >
              <CardHeader className="p-5 pb-2">
                <div className="flex items-center justify-between">
                  <div className="h-10 w-10 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center font-bold">
                    <Scissors className="h-5 w-5" />
                  </div>
                  <Badge className="bg-sky-500/20 text-sky-300 border-sky-500/40 text-[11px]">
                    Chair 1 Barber
                  </Badge>
                </div>
                <CardTitle className="text-base text-white mt-3 group-hover:text-sky-300 transition-colors">
                  {demoAccounts[1].name}
                </CardTitle>
                <CardDescription className="text-[11px] text-zinc-400 font-mono">
                  {demoAccounts[1].phone_number}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 pt-1">
                <p className="text-xs text-zinc-400 mb-4 leading-relaxed">
                  Private workspace for Ari Stone. Manage queue, accept bookings, set walk-in busy times.
                </p>
                <Button size="sm" className="w-full h-8 text-xs bg-sky-600 hover:bg-sky-500 text-white font-bold gap-1.5 shadow-md">
                  Sign In as Ari <ArrowRight className="h-3 w-3" />
                </Button>
              </CardContent>
            </Card>

            {/* Staff Barber 2: Maya Brooks */}
            <Card
              onClick={() => handleSelectAccount(demoAccounts[2])}
              className="border-zinc-800 bg-zinc-900/80 hover:border-sky-500/80 hover:bg-zinc-900 transition-all cursor-pointer group shadow-lg flex flex-col justify-between"
            >
              <CardHeader className="p-5 pb-2">
                <div className="flex items-center justify-between">
                  <div className="h-10 w-10 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center font-bold">
                    <Scissors className="h-5 w-5" />
                  </div>
                  <Badge className="bg-sky-500/20 text-sky-300 border-sky-500/40 text-[11px]">
                    Chair 2 Barber
                  </Badge>
                </div>
                <CardTitle className="text-base text-white mt-3 group-hover:text-sky-300 transition-colors">
                  {demoAccounts[2].name}
                </CardTitle>
                <CardDescription className="text-[11px] text-zinc-400 font-mono">
                  {demoAccounts[2].phone_number}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 pt-1">
                <p className="text-xs text-zinc-400 mb-4 leading-relaxed">
                  Private workspace for Maya Brooks. Manage queue, accept bookings, set walk-in busy times.
                </p>
                <Button size="sm" className="w-full h-8 text-xs bg-sky-600 hover:bg-sky-500 text-white font-bold gap-1.5 shadow-md">
                  Sign In as Maya <ArrowRight className="h-3 w-3" />
                </Button>
              </CardContent>
            </Card>

            {/* Staff Barber 3: Leo Carter */}
            <Card
              onClick={() => handleSelectAccount(demoAccounts[3])}
              className="border-zinc-800 bg-zinc-900/80 hover:border-sky-500/80 hover:bg-zinc-900 transition-all cursor-pointer group shadow-lg flex flex-col justify-between"
            >
              <CardHeader className="p-5 pb-2">
                <div className="flex items-center justify-between">
                  <div className="h-10 w-10 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center font-bold">
                    <Scissors className="h-5 w-5" />
                  </div>
                  <Badge className="bg-sky-500/20 text-sky-300 border-sky-500/40 text-[11px]">
                    Chair 3 Barber
                  </Badge>
                </div>
                <CardTitle className="text-base text-white mt-3 group-hover:text-sky-300 transition-colors">
                  {demoAccounts[3].name}
                </CardTitle>
                <CardDescription className="text-[11px] text-zinc-400 font-mono">
                  {demoAccounts[3].phone_number}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 pt-1">
                <p className="text-xs text-zinc-400 mb-4 leading-relaxed">
                  Private workspace for Leo Carter. Manage queue, accept bookings, set walk-in busy times.
                </p>
                <Button size="sm" className="w-full h-8 text-xs bg-sky-600 hover:bg-sky-500 text-white font-bold gap-1.5 shadow-md">
                  Sign In as Leo <ArrowRight className="h-3 w-3" />
                </Button>
              </CardContent>
            </Card>

            {/* Shop Owner */}
            <Card
              onClick={() => handleSelectAccount(demoAccounts[0])}
              className="border-zinc-800 bg-zinc-900/80 hover:border-amber-500/80 hover:bg-zinc-900 transition-all cursor-pointer group shadow-lg flex flex-col justify-between"
            >
              <CardHeader className="p-5 pb-2">
                <div className="flex items-center justify-between">
                  <div className="h-10 w-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold">
                    <Crown className="h-5 w-5" />
                  </div>
                  <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40 text-[11px]">
                    Shop Owner
                  </Badge>
                </div>
                <CardTitle className="text-base text-white mt-3 group-hover:text-amber-300 transition-colors">
                  {demoAccounts[0].name}
                </CardTitle>
                <CardDescription className="text-[11px] text-zinc-400 font-mono">
                  {demoAccounts[0].phone_number}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 pt-1">
                <p className="text-xs text-zinc-400 mb-4 leading-relaxed">
                  Real-time visual operations monitor: live chair statuses, metrics & revenue overview.
                </p>
                <Button size="sm" className="w-full h-8 text-xs bg-amber-600 hover:bg-amber-500 text-white font-bold gap-1.5 shadow-md">
                  Sign In as Owner <ArrowRight className="h-3 w-3" />
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Custom Staff Credentials Form */}
        <Card className="border-zinc-800 bg-zinc-900/50 max-w-lg mx-auto">
          <CardHeader className="p-6 pb-3">
            <CardTitle className="text-base text-white flex items-center gap-2">
              <Lock className="h-4 w-4 text-orange-500" />
              Staff / Admin Sign-in Form
            </CardTitle>
            <CardDescription className="text-xs text-zinc-400">
              Enter staff name and phone number to sign into the system.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6 pt-2">
            <form onSubmit={handleCustomLogin} className="space-y-4">
              <div>
                <Label className="text-xs text-zinc-300 block mb-1">Staff Name</Label>
                <Input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. Ari Stone"
                  className="bg-zinc-950 border-zinc-800 text-zinc-100"
                  required
                />
              </div>

              <div>
                <Label className="text-xs text-zinc-300 block mb-1">Phone Number</Label>
                <Input
                  type="tel"
                  value={customPhone}
                  onChange={(e) => setCustomPhone(e.target.value)}
                  placeholder="+15550201010"
                  className="bg-zinc-950 border-zinc-800 text-zinc-100 font-mono"
                  required
                />
              </div>

              <div>
                <Label className="text-xs text-zinc-300 block mb-1">Role Permission</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(["STAFF", "ADMIN"] as UserRole[]).map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setCustomRole(role)}
                      className={`p-2.5 rounded-lg border text-xs font-semibold transition-all ${
                        customRole === role
                          ? "bg-orange-500/20 border-orange-500 text-orange-300"
                          : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {role === "ADMIN" ? "Shop Owner (Admin)" : "Staff Barber"}
                    </button>
                  ))}
                </div>
              </div>

              <Button
                type="submit"
                className="w-full h-10 bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold text-xs shadow-lg shadow-orange-500/25 mt-2"
              >
                Sign In to Dashboard
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
