"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";

import {
  Calendar,
  Clock,
  User,
  CheckCircle2,
  XCircle,
  Sparkles,
  ArrowRight,
  RefreshCw,
  Scissors,
  BellRing,
} from "lucide-react";
import {
  api,
  Appointment,
  AuthUser,
  formatDateTime,
  formatMoney,
  getAppointmentDuration,
  getAppointmentPrice,
  getAppointmentTitle,
  getAuthUser,
  getLastCustomerPhone,
  getServiceImageUrl,
  logoutUser,
  type Staff,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { GoogleSignInButton } from "@/components/google-sign-in-button";
import {
  enableAndSubscribeWebPush,
  getBrowserNotificationPermission,
  syncExistingPushSubscription,
} from "@/lib/push";

export function CustomerPortal() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [lookupPhone, setLookupPhone] = useState<string>("");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [canPromptAlerts, setCanPromptAlerts] = useState(false);

  const loadCustomerData = async () => {
    const activeUser = getAuthUser();
    setUser(activeUser);

    const savedPhone = getLastCustomerPhone() ?? "";
    const isGoogleCustomer = Boolean(activeUser && activeUser.role === "CUSTOMER");
    const displayPhone =
      activeUser?.phone_number && !activeUser.phone_number.startsWith("google-")
        ? activeUser.phone_number
        : savedPhone;
    setLookupPhone(displayPhone);
    setCanPromptAlerts(getBrowserNotificationPermission() === "default");
    void syncExistingPushSubscription(displayPhone || undefined);

    try {
      const [list, staff] = await Promise.all([
        isGoogleCustomer
          ? api.myAppointments()
          : displayPhone
            ? api.customerAppointments(displayPhone)
            : Promise.resolve([]),
        api.staff(),
      ]);
      setAppointments(list);
      setStaffList(staff);
    } catch {
      setAppointments([]);
    }
  };

  useEffect(() => {
    void loadCustomerData();
    const handleDataUpdate = () => {
      void loadCustomerData();
    };

    window.addEventListener("barber_data_updated", handleDataUpdate);
    window.addEventListener("barber_auth_updated", handleDataUpdate);

    return () => {
      window.removeEventListener("barber_data_updated", handleDataUpdate);
      window.removeEventListener("barber_auth_updated", handleDataUpdate);
    };
  }, []);

  const handleCancelAppointment = async (appointmentId: string) => {
    try {
      const phone = user?.role === "CUSTOMER"
        ? (lookupPhone && !lookupPhone.startsWith("google-") ? lookupPhone : undefined)
        : (lookupPhone || getLastCustomerPhone() || "");
      await api.cancelCustomerAppointment(appointmentId, phone);
      setActionNotice("Appointment cancelled successfully.");
      await loadCustomerData();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : "Failed to cancel appointment.");
    }
  };

  const getStatusBadge = (status: Appointment["status"]) => {
    switch (status) {
      case "PENDING":
        return (
          <Badge variant="outline" className="border-amber-500/50 bg-amber-500/10 text-amber-300">
            Pending Staff Approval
          </Badge>
        );
      case "CONFIRMED":
        return (
          <Badge variant="outline" className="border-emerald-500/50 bg-emerald-500/10 text-emerald-300">
            Confirmed & Scheduled
          </Badge>
        );
      case "COMPLETED":
        return (
          <Badge variant="outline" className="border-sky-500/50 bg-sky-500/10 text-sky-300">
            Completed
          </Badge>
        );
      case "DECLINED":
        return (
          <Badge variant="outline" className="border-rose-500/50 bg-rose-500/10 text-rose-300">
            Declined by Staff
          </Badge>
        );
      case "CANCELLED":
        return (
          <Badge variant="outline" className="border-zinc-700 bg-zinc-800 text-zinc-400">
            Cancelled
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  if (user?.role === "STAFF" || user?.role === "ADMIN") {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <Card className="border-zinc-800 bg-zinc-900/90 text-center p-6 shadow-2xl space-y-4">
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-white">Customer Portal Restricted</h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              You are signed in as <strong className="text-zinc-200">{user.name}</strong> ({user.role}). Log out first to access customer bookings.
            </p>
          </div>
          <div className="space-y-2.5 pt-2">
            <Link href="/dashboard" className="block">
              <Button className="w-full bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold text-xs h-10">
                Go to Dashboard
              </Button>
            </Link>
            <Button
              variant="outline"
              onClick={() => {
                logoutUser();
                setUser(null);
              }}
              className="w-full border-zinc-700 bg-zinc-950 text-zinc-300 hover:text-white text-xs h-10"
            >
              Log Out
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
      {/* Title & Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-orange-500/40 bg-orange-500/10 text-orange-400 font-bold">
              Customer Portal
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-sans mt-1">
            My Haircut Appointments
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
            {user?.role === "CUSTOMER"
              ? <>Signed in as <strong className="text-zinc-200">{user.email ?? user.name}</strong> — synced across all your devices.</>
              : lookupPhone
                ? <>Bookings made on this device for <strong className="text-zinc-200 font-mono">{lookupPhone}</strong></>
                : "Bookings you make on this device will appear here automatically."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadCustomerData()}
            className="h-9 text-xs gap-1.5 border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Link href="/">
            <Button size="sm" className="h-9 text-xs gap-1.5 bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold shadow-md shadow-orange-500/20">
              <Sparkles className="h-3.5 w-3.5" />
              Book New Haircut
            </Button>
          </Link>
        </div>
      </div>

      {canPromptAlerts && (
        <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-amber-200">
            Turn on pop-up alerts so you get notified the moment your barber confirms.
          </span>
          <Button
            size="sm"
            onClick={async () => {
              const res = await enableAndSubscribeWebPush(lookupPhone || user?.phone_number);
              setCanPromptAlerts(getBrowserNotificationPermission() === "default");
              if (res.permission === "granted") {
                setActionNotice("Pop-up alerts enabled for your bookings.");
              } else if (res.error) {
                setActionNotice(res.error);
              }
            }}
            className="h-8 text-xs bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold gap-1.5"
          >
            <BellRing className="h-3.5 w-3.5" />
            Enable Pop-Up Alerts
          </Button>
        </div>
      )}

      {!user && (
        <Card className="border-zinc-800 bg-zinc-900/60">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-zinc-100">Optional: Sign in with Google</p>
              <p className="text-xs text-zinc-400 mt-0.5">
                Link your bookings to your Google account so you can check them from any device.
              </p>
            </div>
            <div className="shrink-0">
              <GoogleSignInButton
                onSuccess={(signedIn) => {
                  setUser(signedIn);
                  setActionNotice(`Signed in as ${signedIn.email ?? signedIn.name}.`);
                  void loadCustomerData();
                }}
                onError={(msg) => setActionNotice(msg)}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {actionNotice && (
        <div className="p-4 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-200 text-sm flex items-center justify-between animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-orange-400" />
            <span>{actionNotice}</span>
          </div>
          <button onClick={() => setActionNotice(null)} className="text-xs text-orange-300/70 hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      {/* Appointments List */}
      <div className="space-y-4">
        {appointments.length === 0 ? (
          <Card className="border-zinc-800 bg-zinc-900/40 text-center py-12 px-4">
            <CardContent className="space-y-4">
              <div className="h-12 w-12 rounded-full bg-zinc-800 flex items-center justify-center mx-auto text-zinc-400">
                <Calendar className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-200">No appointments found</h3>
                <p className="text-xs text-zinc-400 max-w-sm mx-auto mt-1">
                  You haven&apos;t scheduled any haircut appointments yet. Choose your preferred barber and time slot for the next 6 days.
                </p>
              </div>
              <Link href="/">
                <Button className="bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold text-xs gap-1.5 shadow-md shadow-orange-500/20 mt-2">
                  Book Your First Cut
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          appointments.map((appt) => (
            <Card key={appt.id} className="border-zinc-800 bg-zinc-900/60 backdrop-blur-md overflow-hidden">
              <CardContent className="p-5">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div className="flex items-start gap-4">
                    {(() => {
                      const imgUrl = getServiceImageUrl(appt.service);
                      return imgUrl ? (
                        <div className="relative aspect-[3/4] w-14 rounded-xl overflow-hidden border border-zinc-700 shrink-0 hidden sm:block bg-zinc-950">
                          <Image
                            src={imgUrl}
                            alt={appt.service.name}
                            fill
                            unoptimized
                            className="object-cover object-center"
                          />
                        </div>
                      ) : (
                        <div className="aspect-[3/4] w-14 rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-600 shrink-0 hidden sm:flex items-center justify-center">
                          <Scissors className="h-5 w-5" />
                        </div>
                      );
                    })()}

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-bold text-base text-zinc-100">{getAppointmentTitle(appt)}</span>
                        <span className="text-xs font-mono font-semibold text-orange-400 font-bold">
                          {formatMoney(String(getAppointmentPrice(appt)))}
                        </span>
                        {getStatusBadge(appt.status)}
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400">
                        <div className="flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-orange-400" />
                          <span className="text-zinc-200 font-mono">{formatDateTime(appt.start_time)}</span>
                          <span>({getAppointmentDuration(appt)} mins)</span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <User className="h-3.5 w-3.5 text-sky-400" />
                          <span>{staffList.find((s) => s.id === appt.staff_id)?.user.name ?? "Barber"}</span>
                        </div>
                      </div>

                      {appt.notes && (
                        <p className="text-xs text-zinc-400 italic bg-zinc-950/40 px-3 py-1.5 rounded-md border border-zinc-800/60 max-w-xl">
                          &ldquo;{appt.notes}&rdquo;
                        </p>
                      )}
                    </div>
                  </div>


                  {/* Actions */}
                  <div className="flex items-center gap-2 self-end md:self-center">
                    {(appt.status === "PENDING" || appt.status === "CONFIRMED") && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleCancelAppointment(appt.id)}
                        className="h-8 text-xs border-rose-900/50 bg-rose-950/20 text-rose-300 hover:bg-rose-950/40 hover:text-rose-200"
                      >
                        <XCircle className="h-3.5 w-3.5 mr-1" />
                        Cancel Appointment
                      </Button>
                    )}

                    {appt.status === "COMPLETED" && (
                      <Link href={`/?service=${appt.service.id}`}>
                        <Button
                          size="sm"
                          className="h-8 text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                        >
                          Book Again
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
