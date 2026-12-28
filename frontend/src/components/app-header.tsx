"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BellOff,
  Calendar,
  Scissors,
  Clock,
  LayoutDashboard,
  LogOut,
  Shield,
  Settings,
} from "lucide-react";
import { AuthUser, getAuthUser, isCustomerMode, logoutUser } from "@/lib/api";
import {
  getBrowserNotificationPermission,
  syncExistingPushSubscription,
  triggerTestAlert,
  type PushPermissionState,
} from "@/lib/push";
import { Button } from "@/components/ui/button";

export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [customerMode, setCustomerMode] = useState<boolean>(false);
  const [istTime, setIstTime] = useState<string>("");
  const [notifPermission, setNotifPermission] = useState<PushPermissionState>("default");
  const [alertStatusMsg, setAlertStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const initialUser = getAuthUser();
    setUser(initialUser);
    setCustomerMode(isCustomerMode());
    setNotifPermission(getBrowserNotificationPermission());
    if (initialUser) {
      void syncExistingPushSubscription(initialUser.phone_number);
    }

    const handleAuthChange = () => {
      const updatedUser = getAuthUser();
      setUser(updatedUser);
      if (updatedUser) {
        void syncExistingPushSubscription(updatedUser.phone_number);
      }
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

  const handleEnableOrTestAlerts = async () => {
    const res = await triggerTestAlert(user?.phone_number);
    setNotifPermission(getBrowserNotificationPermission());
    setAlertStatusMsg(res.message);
    window.setTimeout(() => {
      setAlertStatusMsg((prev) => (prev === res.message ? null : prev));
    }, 5000);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-zinc-800/80 bg-[#0d1117]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3">
        {/* Brand: Matching Demo (Circle Scissor Icon + BARBERSHOP) */}
        <Link href={isStaffOrOwner ? "/dashboard" : "/"} className="flex shrink-0 items-center gap-1.5 sm:gap-2.5 group">
          <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-[#1c1e24] border border-orange-500/40 text-orange-500 shadow-md group-hover:scale-105 transition-transform">
            <Scissors className="h-3.5 w-3.5 sm:h-4 sm:w-4 rotate-[-45deg]" />
          </div>
          <span className="text-sm sm:text-lg font-extrabold tracking-tight text-white font-sans">
            BARBER<span className="text-[#FF5722]">SHOP</span>
          </span>
        </Link>

        {/* Right Section: IST Clock & Staff/Owner Access */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
          {/* Live clock */}
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900/80 border border-zinc-800 text-[11px] text-zinc-300">
            <Clock className="h-3 w-3 text-orange-400 animate-pulse" />
            <span className="font-mono font-medium text-orange-300">{istTime || "--:--:--"}</span>
          </div>

          {(notifPermission === "default" || notifPermission === "denied") && (
            <button
              type="button"
              onClick={handleEnableOrTestAlerts}
              title={
                notifPermission === "denied"
                  ? "Notifications blocked — allow them in your browser site settings"
                  : "Click to enable pop-up booking alerts"
              }
              className={`flex shrink-0 items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                notifPermission === "denied"
                  ? "border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                  : "border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
              }`}
            >
              {notifPermission === "denied" ? (
                <BellOff className="h-3.5 w-3.5" />
              ) : (
                <Bell className="h-3.5 w-3.5 animate-pulse" />
              )}
              <span className="hidden md:inline">
                {notifPermission === "denied" ? "Alerts Blocked" : "Enable Alerts"}
              </span>
            </button>
          )}

          {user ? (
            <div className="flex items-center gap-1 sm:gap-2.5">
              {isStaffOrOwner ? (
                <Link
                  href="/dashboard"
                  className={`flex shrink-0 items-center gap-1 sm:gap-1.5 whitespace-nowrap px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors ${
                    pathname === "/dashboard"
                      ? "bg-orange-500/20 text-orange-300 border border-orange-500/40"
                      : "text-zinc-300 hover:text-white hover:bg-zinc-900"
                  }`}
                >
                  <LayoutDashboard className="h-3.5 w-3.5 shrink-0 text-orange-400" />
                  {user.role === "ADMIN" ? (
                    <span>Admin<span className="hidden sm:inline"> Operations</span></span>
                  ) : (
                    <span><span className="hidden sm:inline">Barber </span>Chair</span>
                  )}
                </Link>
              ) : null}

              {user.role === "ADMIN" && (
                <Link
                  href="/settings"
                  title="Settings"
                  aria-label="Settings"
                  className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors ${
                    pathname === "/settings"
                      ? "bg-orange-500/20 text-orange-300 border border-orange-500/40"
                      : "text-zinc-300 hover:text-white hover:bg-zinc-900"
                  }`}
                >
                  <Settings className="h-3.5 w-3.5 shrink-0 text-orange-400" />
                  <span className="hidden sm:inline">Settings</span>
                </Link>
              )}

              <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-xs">
                <div className={`h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                  user.role === "ADMIN"
                    ? "bg-amber-500/20 text-amber-400 border border-amber-500/40"
                    : user.role === "STAFF"
                    ? "bg-sky-500/20 text-sky-400 border border-sky-500/40"
                    : "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                }`}>
                  {user.role === "ADMIN" ? "A" : user.name?.charAt(0)}
                </div>
                <span className="text-zinc-200 font-medium">
                  {user.role === "ADMIN" ? "Admin" : user.name}
                </span>
                {user.role !== "ADMIN" && (
                  <span className="text-[10px] text-zinc-500 font-mono">({user.role})</span>
                )}
              </div>

              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                className="h-8 shrink-0 text-xs text-zinc-400 hover:text-rose-300 hover:bg-rose-950/20 gap-1 px-2 sm:px-2.5"
                title="Log out from this tab"
                aria-label="Logout"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {customerMode && (
                <Link
                  href="/my-bookings"
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    pathname === "/my-bookings"
                      ? "bg-orange-500/20 text-orange-300 border border-orange-500/40"
                      : "text-zinc-300 hover:text-white hover:bg-zinc-900"
                  }`}
                >
                  <Calendar className="h-3.5 w-3.5 text-orange-400" />
                  <span className="hidden sm:inline">My Bookings</span>
                </Link>
              )}
              <Link href="/login">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 px-3 border-zinc-700 hover:border-orange-500 text-zinc-300 hover:text-white bg-transparent text-xs font-semibold rounded-lg gap-1.5 transition-colors"
                >
                  <Shield className="h-3.5 w-3.5 text-orange-400" />
                  <span>Portal Login</span>
                </Button>
              </Link>
            </div>
          )}
        </div>
      </div>
      {alertStatusMsg && (
        <div className="border-t border-zinc-800/80 bg-zinc-950/90 px-4 py-1.5 text-center text-[11px] text-zinc-200">
          {alertStatusMsg}
        </div>
      )}
    </header>
  );
}
