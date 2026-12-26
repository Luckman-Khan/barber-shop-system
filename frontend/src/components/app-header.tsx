"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Calendar,
  Scissors,
  Clock,
  LayoutDashboard,
  LogOut,
  Shield,
  Settings,
} from "lucide-react";
import { AuthUser, ensureNotificationPermissionOnce, getAuthUser, isCustomerMode, logoutUser } from "@/lib/api";
import { Button } from "@/components/ui/button";

export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [customerMode, setCustomerMode] = useState<boolean>(false);
  const [istTime, setIstTime] = useState<string>("");

  useEffect(() => {
    setUser(getAuthUser());
    setCustomerMode(isCustomerMode());
    void ensureNotificationPermissionOnce();
    const handleFirstInteraction = () => {
      void ensureNotificationPermissionOnce();
    };
    window.addEventListener("pointerdown", handleFirstInteraction, { once: true });
    const handleAuthChange = () => {
      setUser(getAuthUser());
    };
    const handleCustomerMode = () => {
      setCustomerMode(isCustomerMode());
    };
    window.addEventListener("barber_auth_updated", handleAuthChange);
    window.addEventListener("barber_customer_mode_updated", handleCustomerMode);

    const updateTime = () => {
      const now = new Date();
      const formatted = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Kolkata",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      }).format(now);
      setIstTime(formatted);
    };

    updateTime();
    const timer = setInterval(updateTime, 1000);

    return () => {
      window.removeEventListener("barber_auth_updated", handleAuthChange);
      window.removeEventListener("barber_customer_mode_updated", handleCustomerMode);
      clearInterval(timer);
    };
  }, []);

  const handleLogout = () => {
    logoutUser();
    setUser(null);
    router.push("/");
  };

  const isStaffOrOwner = user?.role === "ADMIN" || user?.role === "STAFF";

  return (
    <header className="sticky top-0 z-50 border-b border-zinc-800/80 bg-[#0d1117]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        {/* Brand: Matching Demo (Circle Scissor Icon + BARBERSHOP) */}
        <Link href={isStaffOrOwner ? "/dashboard" : "/"} className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1c1e24] border border-orange-500/40 text-orange-500 shadow-md group-hover:scale-105 transition-transform">
            <Scissors className="h-4 w-4 rotate-[-45deg]" />
          </div>
          <span className="text-lg font-extrabold tracking-tight text-white font-sans">
            BARBER<span className="text-[#FF5722]">SHOP</span>
          </span>
        </Link>

        {/* Right Section: IST Clock & Staff/Owner Access */}
        <div className="flex items-center gap-3">
          {/* Live clock */}
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900/80 border border-zinc-800 text-[11px] text-zinc-300">
            <Clock className="h-3 w-3 text-orange-400 animate-pulse" />
            <span className="font-mono font-medium text-orange-300">{istTime || "--:--:--"}</span>
          </div>

          {user ? (
            <div className="flex items-center gap-2.5">
              {isStaffOrOwner ? (
                <Link
                  href="/dashboard"
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    pathname === "/dashboard"
                      ? "bg-orange-500/20 text-orange-300 border border-orange-500/40"
                      : "text-zinc-300 hover:text-white hover:bg-zinc-900"
                  }`}
                >
                  <LayoutDashboard className="h-3.5 w-3.5 text-orange-400" />
                  {user.role === "ADMIN" ? "Owner Operations" : "Barber Chair"}
                </Link>
              ) : null}

              {user.role === "ADMIN" && <Link href="/settings" className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${pathname === "/settings" ? "bg-orange-500/20 text-orange-300 border border-orange-500/40" : "text-zinc-300 hover:text-white hover:bg-zinc-900"}`}><Settings className="h-3.5 w-3.5 text-orange-400" />Settings</Link>}

              <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-xs">
                <div className={`h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                  user.role === "ADMIN"
                    ? "bg-amber-500/20 text-amber-400 border border-amber-500/40"
                    : user.role === "STAFF"
                    ? "bg-sky-500/20 text-sky-400 border border-sky-500/40"
                    : "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                }`}>
                  {user.name?.charAt(0)}
                </div>
                <span className="text-zinc-200 font-medium">{user.name}</span>
                <span className="text-[10px] text-zinc-500 font-mono">({user.role})</span>
              </div>

              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                className="h-8 text-xs text-zinc-400 hover:text-rose-300 hover:bg-rose-950/20 gap-1 px-2.5"
                title="Log out from this tab"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </Button>
            </div>
          ) : customerMode ? (
            <div className="flex items-center gap-2">
              <Link
                href="/my-bookings"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  pathname === "/my-bookings"
                    ? "bg-orange-500/20 text-orange-300 border border-orange-500/40"
                    : "text-zinc-300 hover:text-white hover:bg-zinc-900"
                }`}
              >
                <Calendar className="h-3.5 w-3.5 text-orange-400" />
                My Bookings
              </Link>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link href="/login">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 px-3.5 border-zinc-700 hover:border-orange-500 text-zinc-300 hover:text-white bg-transparent text-xs font-semibold rounded-lg gap-1.5 transition-colors"
                >
                  <Shield className="h-3.5 w-3.5 text-orange-400" />
                  <span>Portal Login</span>
                </Button>
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
