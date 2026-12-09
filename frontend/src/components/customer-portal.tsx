"use client";

import { FormEvent, useEffect, useState } from "react";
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
  Phone,
  Search,
} from "lucide-react";
import {
  api,
  Appointment,
  AuthUser,
  formatDateTime,
  formatMoney,
  getAuthUser,
  getLastCustomerPhone,
  normalizeIndianMobileNumber,
  setLastCustomerPhone,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function CustomerPortal() {
  const [user, setUser] = useState<AuthUser | null>(() => {
    if (typeof window !== "undefined") {
      return getAuthUser();
    }
    return null;
  });
  const [lookupPhone, setLookupPhone] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return getAuthUser()?.phone_number ?? getLastCustomerPhone() ?? "";
    }
    return "";
  });
  const [phoneInput, setPhoneInput] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return getAuthUser()?.phone_number ?? getLastCustomerPhone() ?? "";
    }
    return "";
  });
  const [appointments, setAppointments] = useState<Appointment[]>(() => {
    if (typeof window !== "undefined") {
      const phone = getAuthUser()?.phone_number ?? getLastCustomerPhone();
      if (phone) {
        return api.customerAppointments(phone);
      }
    }
    return [];
  });
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const loadCustomerData = (overridePhone?: string) => {
    const activeUser = getAuthUser();
    setUser(activeUser);

    const activePhone = overridePhone ?? activeUser?.phone_number ?? getLastCustomerPhone() ?? lookupPhone;
    if (activePhone) {
      setLookupPhone(activePhone);
      const list = api.customerAppointments(activePhone);
      setAppointments(list);
    } else {
      setAppointments([]);
    }
  };

  useEffect(() => {
    const handleDataUpdate = () => {
      loadCustomerData();
    };

    window.addEventListener("barber_data_updated", handleDataUpdate);
    window.addEventListener("barber_auth_updated", handleDataUpdate);

    return () => {
      window.removeEventListener("barber_data_updated", handleDataUpdate);
      window.removeEventListener("barber_auth_updated", handleDataUpdate);
    };
  }, [lookupPhone]);

  const handlePhoneLookup = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLookupError(null);
    try {
      const normalized = normalizeIndianMobileNumber(phoneInput);
      setLastCustomerPhone(normalized);
      setPhoneInput(normalized);
      loadCustomerData(normalized);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : "Enter a valid Indian mobile number.");
    }
  };

  const handleCancelAppointment = async (appointmentId: string) => {
    try {
      await api.updateAppointmentStatus(appointmentId, "CANCELLED");
      setActionNotice("Appointment cancelled successfully.");
      loadCustomerData();
    } catch {
      setActionNotice("Failed to cancel appointment.");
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
            {lookupPhone
              ? <>Showing bookings for <strong className="text-zinc-200 font-mono">{lookupPhone}</strong></>
              : "Enter your Indian mobile number below to view your bookings."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadCustomerData()}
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

      {/* Phone Lookup Bar */}
      <form onSubmit={handlePhoneLookup} className="flex flex-col sm:flex-row gap-2 p-4 rounded-xl border border-zinc-800 bg-zinc-900/50">
        <div className="relative flex-1">
          <Phone className="h-4 w-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            type="tel"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="Enter your mobile number (e.g. +91 98765 43210)"
            className="pl-9 bg-zinc-950 border-zinc-800 text-sm"
          />
        </div>
        <Button type="submit" size="sm" className="h-11 px-5 bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold gap-1.5">
          <Search className="h-3.5 w-3.5" />
          Find My Bookings
        </Button>
      </form>
      {lookupError && (
        <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          {lookupError}
        </p>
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
                    {appt.service.image_url && (
                      <div className="relative aspect-[3/4] w-14 rounded-xl overflow-hidden border border-zinc-700 shrink-0 hidden sm:block bg-zinc-950">
                        <Image
                          src={appt.service.image_url}
                          alt={appt.service.name}
                          fill
                          unoptimized
                          className="object-cover object-center"
                        />
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="flex items-center gap-2.5">
                        <span className="font-bold text-base text-zinc-100">{appt.service.name}</span>
                        <span className="text-xs font-mono font-semibold text-orange-400 font-bold">
                          {formatMoney(appt.service.price)}
                        </span>
                        {getStatusBadge(appt.status)}
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400">
                        <div className="flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-orange-400" />
                          <span className="text-zinc-200 font-mono">{formatDateTime(appt.start_time)}</span>
                          <span>({appt.service.duration_minutes} mins)</span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <User className="h-3.5 w-3.5 text-sky-400" />
                          <span>Barber Staff</span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-zinc-500" />
                          <span className="font-mono">{appt.customer.phone_number}</span>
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
