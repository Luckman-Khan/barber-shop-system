"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";

import Image from "next/image";
import Link from "next/link";
import {
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  Loader2,
  Scissors,
  Sparkles,
  UserRound,
  CheckCircle2,
  AlertCircle,
  Search,
  Maximize2,
  X,
  Tag,
  Shield,
  MessageSquare,
  Lock,
  BellRing,
} from "lucide-react";

import {
  api,
  calculateAvailableSlots,
  clearLastBookingId,
  CONSULTATION_SERVICE,
  defaultShopSettings,
  enableCustomerMode,
  formatMoney,
  formatTime,
  formatDateTime,
  getAppointmentDuration,
  getAppointmentPrice,
  getAppointmentTitle,
  getAuthUser,
  getAvailableDateOptions,
  getLastCustomerPhone,
  getRestoredActiveBooking,
  getServiceImageUrl,
  hasBeenReminded,
  isBeardService,
  isCustomerMode,
  loadStore,
  logoutUser,
  markAsReminded,
  mockServices,
  mockStaff,
  playNotificationChime,
  saveCustomerSession,
  sendBrowserNotification,
  type Appointment,
  type AuthUser,
  type RealtimeEvent,
  type Service,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import {
  enableAndSubscribeWebPush,
  getBrowserNotificationPermission,
  syncExistingPushSubscription,
  type PushPermissionState,
} from "@/lib/push";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { BarberAvatar } from "@/components/ui/barber-avatar";
import { GoogleSignInButton } from "@/components/google-sign-in-button";

const steps = [
  { label: "Services", icon: Scissors },
  { label: "Barber", icon: UserRound },
  { label: "Time Slot", icon: CalendarDays },
  { label: "Confirm", icon: Check },
];

function normalizeIndianMobileNumber(value: string): string | null {
  const compact = value.replace(/[\s()-]/g, "");
  const nationalNumber = compact.startsWith("+91")
    ? compact.slice(3)
    : compact.startsWith("91") && compact.length === 12
      ? compact.slice(2)
      : compact;
  return /^[6-9]\d{9}$/.test(nationalNumber) ? `+91${nationalNumber}` : null;
}

export function CustomerBooking() {
  const searchParams = useSearchParams();

  const queryClient = useQueryClient();

  const dateOptions = useMemo(() => getAvailableDateOptions(), []);

  const paramStaff = searchParams.get("staff");
  const paramDate = searchParams.get("date");
  const paramTime = searchParams.get("time");
  const paramService = searchParams.get("service");

  const [step, setStep] = useState<number>(() => (paramTime ? 3 : 0));
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(() => paramService);
  const [selectedBeardId, setSelectedBeardId] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<"hairstyles" | "beards">("hairstyles");
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(() => paramStaff);
  const [selectedDate, setSelectedDate] = useState<string>(() => paramDate || dateOptions[0].date);
  const [slot, setSlot] = useState<string | null>(() => paramTime);

  // Hairstyle filter & search
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [previewHairstyle, setPreviewHairstyle] = useState<Service | null>(null);

  const [customer, setCustomer] = useState({
    name: "",
    phone: "",
    notes: "",
  });
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [customerMode, setCustomerMode] = useState<boolean>(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [notifPermission, setNotifPermission] = useState<PushPermissionState>("default");

  // Restore active booking, auth user, customer mode & remembered phone after browser refresh
  useEffect(() => {
    setNotifPermission(getBrowserNotificationPermission());
    setCustomerMode(isCustomerMode());
    const syncAuth = () => {
      const current = getAuthUser();
      setAuthUser(current);
      if (current?.role === "CUSTOMER") {
        setCustomer((prev) => ({
          ...prev,
          name: prev.name || current.name || "",
          phone:
            prev.phone ||
            (current.phone_number && !current.phone_number.startsWith("google-")
              ? current.phone_number
              : ""),
        }));
      }
    };
    syncAuth();
    const handleCustomerMode = () => setCustomerMode(isCustomerMode());
    window.addEventListener("barber_customer_mode_updated", handleCustomerMode);
    window.addEventListener("barber_auth_updated", syncAuth);

    const savedPhone = getLastCustomerPhone();
    if (savedPhone) {
      setCustomer((prev) => ({ ...prev, phone: prev.phone || savedPhone }));
    }
    if (!paramTime) {
      const restored = getRestoredActiveBooking();
      if (restored) {
        setAppointment(restored);
        setStep(4);
      }
    }
    return () => {
      window.removeEventListener("barber_customer_mode_updated", handleCustomerMode);
      window.removeEventListener("barber_auth_updated", syncAuth);
    };
  }, [paramTime]);

  // Real-time synchronization: listen for barber accepting/confirming this booking
  useEffect(() => {
    if (!appointment) return;

    const handleRealtime = (e: Event) => {
      const customEvt = e as CustomEvent<RealtimeEvent>;
      const detail = customEvt.detail;
      if (!detail) return;

      if (detail.type === "APPOINTMENT_UPDATED" && detail.appointment.id === appointment.id) {
        setAppointment(detail.appointment);
        if (detail.appointment.status === "CONFIRMED") {
          playNotificationChime();
        }
      }
    };

    const syncLatestStatus = async () => {
      try {
        const hasCustomerToken =
          typeof window !== "undefined" &&
          Boolean(window.sessionStorage.getItem("barber_customer_token"));
        const list = hasCustomerToken
          ? await api.myAppointments()
          : await api.customerAppointments(appointment.customer.phone_number);
        const latest = list.find((a) => a.id === appointment.id);
        if (latest && latest.status !== appointment.status) {
          setAppointment(latest);
          if (latest.status === "CONFIRMED") {
            playNotificationChime();
            sendBrowserNotification(
              "Booking Confirmed!",
              `Your ${getAppointmentTitle(latest)} at ${formatTime(latest.start_time)} is confirmed.`,
              `cust-conf-${latest.id}`,
            );
          } else if (latest.status === "DECLINED") {
            sendBrowserNotification(
              "Slot Taken — Booking Declined",
              "Another booking was confirmed for this time. Please pick another slot.",
              `cust-dec-${latest.id}`,
            );
          }
        }
      } catch {
        /* ignore transient fetch error */
      }
    };

    const handleDataUpdate = () => {
      // Immediately check the live API on SSE updates (plus local mock store when offline/mocking)
      const store = loadStore();
      const updated = store.find((a) => a.id === appointment.id);
      if (updated && updated.status !== appointment.status) {
        setAppointment(updated);
        if (updated.status === "CONFIRMED") {
          playNotificationChime();
        }
      }
      void syncLatestStatus();
    };

    window.addEventListener("barber_realtime_event", handleRealtime);
    window.addEventListener("barber_data_updated", handleDataUpdate);

    // Poll backend every 15s while waiting for barber response across separate devices
    const pollTimer =
      appointment.status === "PENDING"
        ? setInterval(() => {
            void syncLatestStatus();
          }, 15000)
        : null;

    const checkCustomerReminder = () => {
      if (appointment.status !== "CONFIRMED") return;
      const diffMin = Math.round((new Date(appointment.start_time).getTime() - Date.now()) / 60000);
      if (diffMin > 0 && diffMin <= 10) {
        const remKey = `cust-rem-${appointment.id}`;
        if (!hasBeenReminded(remKey)) {
          markAsReminded(remKey);
          playNotificationChime();
          sendBrowserNotification(
            `Haircut in ${diffMin} min`,
            `Your ${getAppointmentTitle(appointment)} starts at ${formatTime(appointment.start_time)}.`,
            remKey,
          );
        }
      }
    };
    checkCustomerReminder();
    const reminderTimer = setInterval(checkCustomerReminder, 30_000);

    return () => {
      window.removeEventListener("barber_realtime_event", handleRealtime);
      window.removeEventListener("barber_data_updated", handleDataUpdate);
      if (pollTimer) clearInterval(pollTimer);
      clearInterval(reminderTimer);
    };
  }, [appointment]);

  const services = useQuery({
    queryKey: ["services"],
    queryFn: api.services,
    initialData: mockServices,
  });

  const staffMembers = useQuery({
    queryKey: ["staff"],
    queryFn: api.staff,
    initialData: mockStaff,
  });

  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: api.settings,
    initialData: defaultShopSettings,
    refetchInterval: 30_000,
  });
  const shopSettings = settingsQuery.data ?? defaultShopSettings;
  const isShopOpen = Boolean(shopSettings.is_shop_open);

  const activeServicesList = useMemo(() => {
    const rawList = services.data && services.data.length > 0 ? services.data : mockServices;
    // Ensure default beard styles are always available even if backend/localStorage didn't seed them yet
    const hasBeards = rawList.some((s) => isBeardService(s));
    if (hasBeards) return rawList;
    return [...rawList, ...mockServices.filter((s) => isBeardService(s))];
  }, [services.data]);

  const hairstyleServices = useMemo(
    () => activeServicesList.filter((s) => !isBeardService(s)),
    [activeServicesList],
  );

  const beardServices = useMemo(
    () => activeServicesList.filter((s) => isBeardService(s)),
    [activeServicesList],
  );

  const activeStaffList = useMemo(() => {
    if (staffMembers.data && staffMembers.data.length > 0) return staffMembers.data;
    return mockStaff;
  }, [staffMembers.data]);

  const isConsultation = selectedServiceId === CONSULTATION_SERVICE.id && !selectedBeardId;

  const selectedHairstyle = useMemo(() => {
    if (!selectedServiceId || selectedServiceId === CONSULTATION_SERVICE.id) return null;
    return hairstyleServices.find((s) => s.id === selectedServiceId)
      ?? activeServicesList.find((s) => s.id === selectedServiceId)
      ?? null;
  }, [hairstyleServices, activeServicesList, selectedServiceId]);

  const selectedBeard = useMemo(() => {
    if (!selectedBeardId) return null;
    return beardServices.find((s) => s.id === selectedBeardId) ?? null;
  }, [beardServices, selectedBeardId]);

  const selectedServices = useMemo<Service[]>(() => {
    if (isConsultation) return [CONSULTATION_SERVICE];
    const items: Service[] = [];
    if (selectedHairstyle) items.push(selectedHairstyle);
    if (selectedBeard) items.push(selectedBeard);
    return items;
  }, [isConsultation, selectedHairstyle, selectedBeard]);

  const totalDurationMinutes = useMemo(() => {
    if (selectedServices.length === 0) return 30;
    return selectedServices.reduce((sum, s) => sum + s.duration_minutes, 0);
  }, [selectedServices]);

  const totalPrice = useMemo(() => {
    return selectedServices.reduce((sum, s) => sum + Number(s.price), 0);
  }, [selectedServices]);

  const combinedServiceLabel = useMemo(() => {
    if (isConsultation) return "Consultation — Discuss at Shop";
    if (selectedServices.length === 0) return "";
    return selectedServices.map((s) => s.name).join(" + ");
  }, [isConsultation, selectedServices]);

  const service = useMemo(() => {
    if (isConsultation) return CONSULTATION_SERVICE;
    return selectedServices[0] ?? activeServicesList[0] ?? null;
  }, [isConsultation, selectedServices, activeServicesList]);

  const staff = useMemo(() => {
    if (selectedStaffId) {
      return activeStaffList.find((s) => s.id === selectedStaffId) ?? activeStaffList[0];
    }
    return activeStaffList[0] ?? null;
  }, [activeStaffList, selectedStaffId]);

  const currentStaffId = selectedStaffId || activeStaffList[0]?.id;
  const currentServiceId = service?.id || activeServicesList[0]?.id;

  // Availability slots from backend API using combined duration of all selected services
  const effectiveServiceId = currentServiceId || CONSULTATION_SERVICE.id;
  const selectedServiceIds = selectedServices.map((s) => s.id);
  const availabilityQuery = useQuery({
    queryKey: ["availability", currentStaffId, effectiveServiceId, selectedDate, totalDurationMinutes, selectedServiceIds.join(",")],
    queryFn: () => api.availability(currentStaffId!, effectiveServiceId, selectedDate, totalDurationMinutes, selectedServiceIds),
    enabled: Boolean(currentStaffId && selectedDate),
    refetchInterval: 30_000,
  });
  const availableSlots = availabilityQuery.data ?? [];

  const categories = useMemo(() => {
    const cats = new Set<string>();
    hairstyleServices.forEach((s) => {
      if (s.category) cats.add(s.category);
    });
    return ["All", ...Array.from(cats)];
  }, [hairstyleServices]);

  const filteredServices = useMemo(() => {
    const source = activeSection === "beards" ? beardServices : hairstyleServices;
    const query = searchQuery.trim().toLowerCase();
    return source.filter((item) => {
      const matchesCategory =
        activeSection === "beards" ||
        activeCategory === "All" ||
        item.category === activeCategory;
      const matchesSearch =
        !query ||
        item.name.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        (item.category && item.category.toLowerCase().includes(query)) ||
        item.tags?.some((t) => t.toLowerCase().includes(query));
      return Boolean(matchesCategory && matchesSearch);
    });
  }, [activeSection, beardServices, hairstyleServices, activeCategory, searchQuery]);

  const booking = useMutation({
    mutationFn: api.book,
    onSuccess: (created) => {
      saveCustomerSession(created.id, created.customer.phone_number, created.customer_token);
      void syncExistingPushSubscription(created.customer.phone_number);
      setAppointment(created);
      setErrorMessage(null);
      setStep(4);
      queryClient.invalidateQueries({ queryKey: ["availability"] });
    },
    onError: (err: Error) => {
      setErrorMessage(err.message || "Failed to complete booking. Please try another slot.");
    },
  });

  const submitBooking = () => {
    const activeService = service || activeServicesList[0];
    const activeStaffMember = staff || activeStaffList[0];
    if (!slot || !customer.name.trim() || !customer.phone.trim()) return;
    const phoneNumber = normalizeIndianMobileNumber(customer.phone);
    if (!phoneNumber) {
      setErrorMessage("Enter a valid Indian mobile number");
      return;
    }
    setErrorMessage(null);
    const chosenIds = isConsultation
      ? [CONSULTATION_SERVICE.id]
      : selectedServices.length > 0
        ? selectedServices.map((s) => s.id)
        : [activeService.id];
    booking.mutate({
      name: customer.name.trim(),
      phone: phoneNumber,
      service_id: chosenIds[0],
      service_ids: chosenIds,
      staff_id: activeStaffMember.id,
      start_time: slot,
      notes: isConsultation
        ? (customer.notes.trim() ? `[Consultation] ${customer.notes.trim()}` : "Consultation — service to be discussed at the shop")
        : (customer.notes.trim() || undefined),
    });
  };

  return (
    authUser?.role === "STAFF" || authUser?.role === "ADMIN" ? (
      <main className="min-h-screen bg-[#0d1117] text-zinc-100 flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-zinc-800 bg-zinc-900/90 text-center p-6 shadow-2xl space-y-4">
          <div className="mx-auto h-14 w-14 rounded-full bg-orange-500/20 border border-orange-500/40 text-orange-400 flex items-center justify-center">
            <Lock className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-white">Customer Booking Restricted</h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              You are signed in as <strong className="text-zinc-200">{authUser.name}</strong> ({authUser.role}). The customer booking page is unavailable while logged in as staff or owner — please log out first to access it.
            </p>
          </div>
          <div className="space-y-2.5 pt-2">
            <Link href="/dashboard" className="block">
              <Button className="w-full bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold text-xs h-10 shadow-lg shadow-orange-500/20">
                Go to {authUser.role === "ADMIN" ? "Owner Dashboard" : "Barber Chair Dashboard"}
              </Button>
            </Link>
            <Button
              variant="outline"
              onClick={() => {
                logoutUser();
                setAuthUser(null);
              }}
              className="w-full border-zinc-700 bg-zinc-950 text-zinc-300 hover:text-white text-xs h-10"
            >
              Log Out &amp; Access Booking Page
            </Button>
          </div>
        </Card>
      </main>
    ) : (
    <main className="min-h-screen pb-16">
      {/* ─── Hero Section (Matching Demo Design) ─── */}
      <section className="relative overflow-hidden border-b border-zinc-800 bg-[#0d1117] py-14 sm:py-20 text-center">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 flex flex-col items-center">
          {/* Circular Scissors Emblem */}
          <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-full bg-[#1c1e24] border-2 border-orange-500/30 flex items-center justify-center text-orange-500 shadow-2xl shadow-orange-500/20 mb-6">
            <Scissors className="h-10 w-10 sm:h-12 sm:w-12 rotate-[-45deg]" />
          </div>

          {/* Big Bold Headline */}
          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white uppercase font-sans">
            BARBER<span className="text-[#FF5722]">SHOP</span>
          </h1>

          {/* Subtitles */}
          <p className="mt-3 text-sm sm:text-base text-zinc-400 font-medium tracking-wide">
            Get the Best Haircut Here
          </p>

          <p className="mt-1 text-base sm:text-xl font-semibold text-zinc-200 max-w-lg">
            Professional grooming services tailored just for you
          </p>

          {/* Hero CTAs */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Button
              onClick={() => {
                enableCustomerMode();
                setCustomerMode(true);
                setStep(0);
                const el = document.getElementById("booking-wizard");
                el?.scrollIntoView({ behavior: "smooth" });
              }}
              className="h-12 px-8 bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold text-sm rounded-xl shadow-lg shadow-orange-500/30 transition-transform active:scale-95"
            >
              Book Now
            </Button>
          </div>
        </div>
      </section>

      {/* ─── Booking Flow ─── */}
      <div id="booking-wizard" className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        {/* Step Progress Bar */}
        {step < 4 && (
          <div className="mb-10 flex items-center justify-between max-w-2xl mx-auto px-2">
            {steps.map((s, index) => {
              const StepIcon = s.icon;
              const isCompleted = index < step;
              const isActive = index === step;

              return (
                <div key={s.label} className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={index > step}
                    onClick={() => index < step && setStep(index)}
                    className={`flex items-center gap-2 text-xs font-semibold transition-all ${
                      isActive
                        ? "text-orange-400"
                        : isCompleted
                        ? "text-zinc-300 hover:text-white cursor-pointer"
                        : "text-zinc-600 cursor-not-allowed"
                    }`}
                  >
                    <div
                      className={`h-9 w-9 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                        isActive
                          ? "bg-[#FF5722] text-white ring-4 ring-orange-500/20 shadow-md shadow-orange-500/30"
                          : isCompleted
                          ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-300"
                          : "bg-zinc-900 border border-zinc-800 text-zinc-600"
                      }`}
                    >
                      {isCompleted ? <Check className="h-4 w-4" /> : <StepIcon className="h-4 w-4" />}
                    </div>
                    <span className="hidden sm:inline">{s.label}</span>
                  </button>
                  {index < steps.length - 1 && (
                    <div
                      className={`h-0.5 w-6 sm:w-12 mx-1 transition-colors ${
                        index < step ? "bg-emerald-500/50" : "bg-zinc-800"
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {step < 4 && !isShopOpen && (
          <div className="mb-6 p-4 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-200 text-sm flex items-center gap-3">
            <Lock className="h-5 w-5 text-amber-400 shrink-0" />
            <div>
              <p className="font-bold text-amber-100">Shop is Currently Closed</p>
              <p className="text-xs text-amber-200/80 mt-0.5">
                Already have a booking?{" "}
                <Link href="/my-bookings" className="underline font-semibold text-amber-100 hover:text-white">
                  Monitor it in My Bookings
                </Link>
                .
              </p>
            </div>
          </div>
        )}
        {step < 4 && isShopOpen && (
          <div className="mb-6 px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-medium">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              Shop is Open Now
            </span>
            {shopSettings.planned_close_at && (
              <span className="font-mono text-emerald-300">
                Bookings open until {formatTime(shopSettings.planned_close_at)}
              </span>
            )}
          </div>
        )}

        {errorMessage && (
          <div className="mb-6 p-4 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-sm flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
            <button onClick={() => setErrorMessage(null)} className="text-xs text-rose-300/70 hover:text-white">
              Dismiss
            </button>
          </div>
        )}

        {/* Step 0: Choose Hairstyle & Beard */}
        {step === 0 && (
          <div className="space-y-6 pb-24">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-zinc-100 font-sans">
                  Choose Hairstyle &amp; Beard
                </h2>
              </div>

              {/* Search bar */}
              <div className="relative w-full md:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={activeSection === "beards" ? "Search goatee, balbo, stubble..." : "Search fade, crop, mullet, wolf..."}
                  className="w-full h-10 pl-9 pr-4 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-hidden focus:border-orange-500"
                />
              </div>
            </div>

            {/* Primary Section Tabs: Hairstyles | Beards */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setActiveSection("hairstyles");
                  setSearchQuery("");
                }}
                className={`px-5 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition-all border ${
                  activeSection === "hairstyles"
                    ? "bg-[#FF5722] border-orange-400 text-white shadow-lg shadow-orange-500/25"
                    : "bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800"
                }`}
              >
                <Scissors className="h-4 w-4" />
                <span>Hairstyles</span>
                {selectedHairstyle && (
                  <span className="ml-1 inline-flex items-center justify-center h-5 w-5 rounded-full bg-emerald-500 text-zinc-950 text-[10px] font-black">
                    <Check className="h-3 w-3" />
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveSection("beards");
                  setSearchQuery("");
                }}
                className={`px-5 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition-all border ${
                  activeSection === "beards"
                    ? "bg-[#FF5722] border-orange-400 text-white shadow-lg shadow-orange-500/25"
                    : "bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800"
                }`}
              >
                <Sparkles className="h-4 w-4" />
                <span>Beards</span>
                {selectedBeard && (
                  <span className="ml-1 inline-flex items-center justify-center h-5 w-5 rounded-full bg-emerald-500 text-zinc-950 text-[10px] font-black">
                    <Check className="h-3 w-3" />
                  </span>
                )}
              </button>
            </div>

            {/* Category Filter Pills (Hairstyles only) */}
            {activeSection === "hairstyles" && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                      activeCategory === cat
                        ? "bg-orange-500/20 border border-orange-500/60 text-orange-300 font-bold"
                        : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            {/* Services Grid */}
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
              {/* Skip Service — Consultation Card (shown on Hairstyles tab) */}
              {activeSection === "hairstyles" && (
                <button
                  type="button"
                  onClick={() => {
                    enableCustomerMode();
                    setCustomerMode(true);
                    setSelectedServiceId(CONSULTATION_SERVICE.id);
                    setSelectedBeardId(null);
                    setStep(1);
                  }}
                  className={`group rounded-xl sm:rounded-2xl border overflow-hidden transition-all duration-200 flex flex-col justify-between relative text-left ${
                    isConsultation
                      ? "border-violet-500 ring-2 ring-violet-500/50 shadow-xl shadow-violet-500/15 bg-violet-950/30"
                      : "border-dashed border-zinc-700 hover:border-violet-500/60 hover:bg-violet-950/10 bg-zinc-900/40"
                  }`}
                >
                  <div className="relative aspect-[3/4] w-full bg-gradient-to-br from-violet-950/60 via-zinc-950 to-zinc-900 overflow-hidden flex flex-col items-center justify-center gap-2 sm:gap-3 p-3 sm:p-6">
                    <div className="h-11 w-11 sm:h-16 sm:w-16 rounded-xl sm:rounded-2xl bg-violet-500/20 border-2 border-violet-500/40 flex items-center justify-center text-violet-400 shadow-xl">
                      <MessageSquare className="h-5 w-5 sm:h-8 sm:w-8" />
                    </div>
                    <div className="text-center space-y-0.5 sm:space-y-1">
                      <span className="text-sm sm:text-lg font-bold text-violet-300 block">Skip Selection</span>
                      <span className="text-[10px] sm:text-xs text-zinc-400 block leading-snug sm:leading-relaxed max-w-[200px]">
                        I&apos;ll discuss my desired hairstyle &amp; beard with the barber at the shop
                      </span>
                    </div>
                    <Badge className="bg-violet-500/20 text-violet-300 border-violet-500/40 text-[9px] sm:text-[10px] font-bold mt-1 sm:mt-2">
                      <MessageSquare className="h-2.5 w-2.5 mr-1" />
                      Open Consultation
                    </Badge>
                  </div>
                  <div className="p-2.5 sm:p-4 space-y-2 sm:space-y-3">
                    <h3 className="font-bold text-xs sm:text-base text-violet-300 truncate">
                      Consultation — Discuss with Barber
                    </h3>
                    <div className="pt-1.5 sm:pt-2 border-t border-zinc-800/80 flex items-center justify-between text-[11px] sm:text-xs">
                      <div className="flex items-center gap-1 sm:gap-1.5 text-zinc-400 font-medium">
                        <Clock3 className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-violet-400" />
                        <span>30 min<span className="hidden sm:inline"> slot</span></span>
                      </div>
                      <span className="text-violet-400 font-semibold flex items-center gap-0.5 sm:gap-1">
                        {isConsultation ? "Selected" : "Choose"}
                        <ChevronRight className="h-3 w-3" />
                      </span>
                    </div>
                  </div>
                </button>
              )}

              {filteredServices.map((item) => {
                const isItemBeard = isBeardService(item);
                const isSelected = isItemBeard
                  ? selectedBeardId === item.id
                  : selectedServiceId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`group rounded-xl sm:rounded-2xl border overflow-hidden transition-all duration-200 flex flex-col justify-between relative bg-zinc-900/70 hover:shadow-xl ${
                      isSelected
                        ? "border-orange-500 ring-2 ring-orange-500/50 shadow-xl shadow-orange-500/15 scale-[1.01]"
                        : "border-zinc-800 hover:border-zinc-700 hover:bg-zinc-900/95"
                    }`}
                  >
                    {/* Image Preview Container (Standardized 3:4 Portrait Framing) */}
                    <div
                      className={`relative aspect-[3/4] w-full overflow-hidden cursor-pointer ${
                        isItemBeard ? "bg-zinc-100" : "bg-zinc-950"
                      }`}
                      onClick={() => setPreviewHairstyle(item)}
                    >
                      {item.image_url ? (
                        <Image
                          src={item.image_url}
                          alt={item.name}
                          fill
                          unoptimized
                          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 25vw"
                          className="object-cover object-center group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-zinc-600 bg-zinc-900">
                          <Scissors className="h-8 w-8 sm:h-10 sm:w-10" />
                        </div>
                      )}

                      {/* Top & Bottom Gradient for Clean Contrast */}
                      <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-transparent to-black/30 pointer-events-none" />

                      {/* Category Badge & Expand Button */}
                      <div className="absolute top-2 left-2 right-2 sm:top-2.5 sm:left-2.5 sm:right-2.5 flex items-center justify-between gap-1 pointer-events-none">
                        {item.category && (
                          <Badge className="bg-zinc-950/85 backdrop-blur-md text-orange-400 border-zinc-800 text-[9px] sm:text-[10px] px-1.5 sm:px-2.5 max-w-[72%] truncate pointer-events-auto">
                            {item.category}
                          </Badge>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewHairstyle(item);
                          }}
                          className="h-7 w-7 sm:h-8 sm:w-8 shrink-0 rounded-full bg-zinc-950/85 backdrop-blur-md text-zinc-300 hover:text-white hover:bg-orange-500 flex items-center justify-center transition-all pointer-events-auto shadow-lg"
                          title="Expand full photo & details"
                        >
                          <Maximize2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                        </button>
                      </div>

                      {/* Selected Pill */}
                      {isSelected && (
                        <div className="absolute bottom-2 left-2 sm:bottom-2.5 sm:left-2.5 bg-emerald-500 text-zinc-950 text-[9px] sm:text-[10px] font-black uppercase px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-md sm:rounded-lg flex items-center gap-0.5 sm:gap-1 shadow-md">
                          <Check className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                          Added
                        </div>
                      )}

                      {/* Price Tag Overlay */}
                      <div className="absolute bottom-2 right-2 sm:bottom-2.5 sm:right-2.5 font-mono text-xs sm:text-sm font-bold bg-zinc-950/90 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md sm:rounded-lg text-orange-400 border border-zinc-800 shadow-md">
                        {formatMoney(item.price)}
                      </div>
                    </div>

                    {/* Card Details: Name, Time, and Toggle Action */}
                    <div className="p-2.5 sm:p-4 space-y-2 sm:space-y-3">
                      <div className="flex items-center justify-between gap-1 sm:gap-2">
                        <h3
                          onClick={() => setPreviewHairstyle(item)}
                          className="font-bold text-xs sm:text-base text-zinc-100 group-hover:text-orange-400 transition-colors truncate cursor-pointer"
                          title={item.name}
                        >
                          {item.name}
                        </h3>
                      </div>

                      <div className="pt-1.5 sm:pt-2 border-t border-zinc-800/80 flex items-center justify-between gap-1 text-[11px] sm:text-xs">
                        <div className="flex items-center gap-1 sm:gap-1.5 text-zinc-400 font-medium whitespace-nowrap">
                          <Clock3 className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-orange-400" />
                          <span>{item.duration_minutes}<span className="hidden sm:inline"> mins</span><span className="sm:hidden">m</span></span>
                        </div>

                        <Button
                          size="sm"
                          onClick={() => {
                            enableCustomerMode();
                            setCustomerMode(true);
                            setSlot(null);
                            if (isItemBeard) {
                              setSelectedBeardId((prev) => (prev === item.id ? null : item.id));
                              if (selectedServiceId === CONSULTATION_SERVICE.id) {
                                setSelectedServiceId(null);
                              }
                            } else {
                              setSelectedServiceId((prev) => (prev === item.id ? null : item.id));
                            }
                          }}
                          className={`h-7 sm:h-8 text-[11px] sm:text-xs font-bold gap-0.5 sm:gap-1 px-2 sm:px-3.5 ${
                            isSelected
                              ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-500/20"
                              : "bg-[#FF5722] hover:bg-[#F4511E] text-white shadow-md shadow-orange-500/20"
                          }`}
                        >
                          {isSelected ? (
                            <>
                              <Check className="h-3 w-3" />
                              Selected
                            </>
                          ) : (
                            <>
                              Add
                              <ChevronRight className="h-3 w-3" />
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Sticky Selection Summary Bar */}
            {selectedServices.length > 0 && !isConsultation && (
              <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[94%] max-w-4xl">
                <div className="rounded-2xl border border-orange-500/50 bg-zinc-950/95 backdrop-blur-md p-3.5 sm:p-4 shadow-2xl shadow-orange-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {selectedHairstyle && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-500/15 border border-orange-500/40 text-orange-200 text-xs font-semibold">
                        <Scissors className="h-3 w-3 text-orange-400" />
                        <span className="truncate max-w-[150px]">{selectedHairstyle.name}</span>
                        <button
                          type="button"
                          onClick={() => setSelectedServiceId(null)}
                          className="hover:text-white"
                          aria-label={`Remove ${selectedHairstyle.name}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    )}
                    {selectedBeard && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-semibold">
                        <Sparkles className="h-3 w-3 text-emerald-400" />
                        <span className="truncate max-w-[150px]">{selectedBeard.name}</span>
                        <button
                          type="button"
                          onClick={() => setSelectedBeardId(null)}
                          className="hover:text-white"
                          aria-label={`Remove ${selectedBeard.name}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    )}
                    {!selectedBeard && activeSection === "hairstyles" && (
                      <button
                        type="button"
                        onClick={() => setActiveSection("beards")}
                        className="text-xs font-semibold text-zinc-400 hover:text-orange-400 underline underline-offset-2"
                      >
                        + Add Beard?
                      </button>
                    )}
                    {!selectedHairstyle && activeSection === "beards" && (
                      <button
                        type="button"
                        onClick={() => setActiveSection("hairstyles")}
                        className="text-xs font-semibold text-zinc-400 hover:text-orange-400 underline underline-offset-2"
                      >
                        + Add Hairstyle?
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="text-right leading-tight">
                      <div className="text-sm font-mono font-bold text-orange-400">
                        {formatMoney(String(totalPrice))}
                      </div>
                      <div className="text-[11px] text-zinc-400 font-medium">
                        {totalDurationMinutes} mins total
                      </div>
                    </div>
                    <Button
                      onClick={() => setStep(1)}
                      className="h-10 px-5 bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold text-xs gap-1.5 rounded-xl shadow-lg shadow-orange-500/25"
                    >
                      Continue to Barber
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 1: Choose Barber */}
        {step === 1 && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-zinc-100 font-sans">Select Barber</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {isConsultation ? (
                    <>Chosen: <strong className="text-violet-400">Consultation — Discuss at Shop</strong> (30 min slot • Price TBD)</>
                  ) : (
                    <>Chosen: <strong className="text-orange-400">{combinedServiceLabel}</strong> ({totalDurationMinutes} mins • {formatMoney(String(totalPrice))})</>
                  )}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setStep(0)} className="text-xs text-zinc-400">
                Change Services
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {activeStaffList.map((item) => {
                const isSelected = staff?.id === item.id;
                const isAvailable = isShopOpen && item.is_available_today !== false;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!isAvailable}
                    onClick={() => {
                      if (!isAvailable) return;
                      setSelectedStaffId(item.id);
                      setStep(2);
                    }}
                    className={`p-5 rounded-2xl border text-left transition-all duration-200 flex flex-col justify-between group relative ${
                      !isAvailable
                        ? "bg-zinc-900/30 border-zinc-800/60 opacity-55 cursor-not-allowed"
                        : isSelected
                          ? "bg-orange-500/15 border-orange-500 ring-2 ring-orange-500/40 shadow-xl shadow-orange-500/10"
                          : "bg-zinc-900/60 border-zinc-800 hover:bg-zinc-900 hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <BarberAvatar
                        src={item.photo_url}
                        alt={item.user.name}
                        size="lg"
                      />
                      <div>
                        <span className="font-bold text-base text-zinc-100 group-hover:text-orange-400 transition-colors block">
                          {item.user.name}
                        </span>
                        <Badge variant="outline" className="border-zinc-700 text-[10px] text-zinc-400 mt-1">
                          Barber
                        </Badge>
                      </div>
                    </div>

                    <p className="text-xs text-zinc-400 mt-3 leading-relaxed">
                      {item.bio}
                    </p>

                    <div className="mt-4 pt-3 border-t border-zinc-800/80 flex items-center justify-between text-xs">
                      {isAvailable ? (
                        <>
                          <span className="text-emerald-400 font-medium">Available today</span>
                          <span className="text-orange-400 font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                            Choose <ChevronRight className="h-3 w-3" />
                          </span>
                        </>
                      ) : (
                        <span className="text-zinc-500 font-medium">
                          {!isShopOpen
                            ? "Shop is currently closed"
                            : item.checked_out_today
                              ? "Checked out for today"
                              : "Offline — Not checked in"}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 2: Pick Time (Today Only) */}
        {step === 2 && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-zinc-100 font-sans">Pick Time</h2>
                <p className="text-xs text-zinc-400">
                  With <strong className="text-zinc-200">{staff?.user.name}</strong> for{" "}
                  {isConsultation ? (
                    <strong className="text-violet-400">Consultation — Discuss at Shop</strong>
                  ) : (
                    <strong className="text-orange-400">{combinedServiceLabel}</strong>
                  )}{" "}
                  <span className="text-zinc-500">({totalDurationMinutes} min total)</span>
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setStep(1)} className="text-xs text-zinc-400 self-start sm:self-auto">
                Change Barber
              </Button>
            </div>

            {/* Slots Grid (Today) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Open Slots Today ({selectedDate})
                </label>
                <span className="text-xs text-zinc-500 font-mono">
                  {availableSlots.length} slots available
                </span>
              </div>

              {availableSlots.length > 0 ? (
                <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-4 sm:gap-2.5 md:grid-cols-6">
                  {availableSlots.map((item) => {
                    const isSelected = slot === item.start_time;
                    const formatted = formatTime(item.start_time);
                    const [timePart, periodPart] = formatted.split(" ");
                    return (
                      <button
                        key={item.start_time}
                        type="button"
                        onClick={() => setSlot(item.start_time)}
                        className={`px-0.5 py-2 sm:p-3 rounded-lg sm:rounded-xl border text-center transition-all font-mono text-[10px] sm:text-xs font-semibold flex flex-col items-center justify-center gap-0.5 sm:gap-1 ${
                          isSelected
                            ? "bg-[#FF5722] text-white border-orange-400 shadow-lg shadow-orange-500/30 ring-2 ring-orange-400 scale-[1.02]"
                            : "bg-emerald-950/40 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500 hover:text-zinc-950 hover:border-emerald-400"
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row items-center sm:gap-1 leading-tight">
                          <Clock3 className="hidden sm:block h-3.5 w-3.5" />
                          <span className="sm:hidden">{timePart}</span>
                          <span className="sm:hidden text-[9px] opacity-80">{periodPart}</span>
                          <span className="hidden sm:inline">{formatted}</span>
                        </div>
                        <span className="hidden sm:inline text-[10px] opacity-80 font-sans">
                          {totalDurationMinutes}m slot
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <Card className="border-zinc-800 bg-zinc-900/40 text-center py-8">
                  <CardContent className="space-y-2">
                    <AlertCircle className="h-6 w-6 text-zinc-500 mx-auto" />
                    <p className="text-sm font-semibold text-zinc-300">
                      No open slots remaining for {staff?.user.name} on this day.
                    </p>
                    <p className="text-xs text-zinc-500">
                      Earlier slots are in the past or booked. Please choose another date or barber.
                    </p>
                  </CardContent>
                </Card>
              )}
            </div>

            {slot && (
              <div className="flex justify-end pt-4 border-t border-zinc-800">
                <Button
                  onClick={() => setStep(3)}
                  className="bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold text-xs gap-1.5 px-6 shadow-md shadow-orange-500/20"
                >
                  Continue to Details
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Step 3: Customer Details & Confirmation + 1-Click Test Autofill */}
        {step === 3 && (
          <div className="space-y-6 max-w-2xl mx-auto">
            <div>
              <h2 className="text-xl font-bold text-zinc-100 font-sans">Confirm Booking</h2>
            </div>

            {/* Summary Card with Hairstyle Preview */}
            <Card className={`border-orange-500/40 bg-gradient-to-br shadow-xl overflow-hidden ${
              isConsultation
                ? "from-zinc-900 via-zinc-900 to-violet-950/20 border-violet-500/40"
                : "from-zinc-900 via-zinc-900 to-orange-950/20"
            }`}>
              <CardContent className="p-5 space-y-4">
                <div className="flex items-center gap-4 pb-4 border-b border-zinc-800">
                  {isConsultation ? (
                    <div className="h-16 w-16 rounded-xl bg-violet-500/20 border border-violet-500/40 flex items-center justify-center text-violet-400 shrink-0">
                      <MessageSquare className="h-7 w-7" />
                    </div>
                  ) : getServiceImageUrl(service) ? (
                    <div className="relative h-16 w-16 rounded-xl overflow-hidden border border-zinc-700 shrink-0">
                      <Image
                        src={getServiceImageUrl(service)!}
                        alt={service?.name ?? "Service"}
                        fill
                        unoptimized
                        className="object-cover"
                      />
                    </div>
                  ) : null}

                  <div className="flex-1 min-w-0">
                    <div className={`text-xs font-semibold uppercase tracking-wider ${
                      isConsultation ? "text-violet-400" : "text-orange-400"
                    }`}>
                      {isConsultation
                        ? "Open Consultation"
                        : selectedServices.length > 1
                          ? "Selected Combo"
                          : "Selected Service"}
                    </div>
                    <div className="text-lg font-bold text-zinc-100 truncate">{combinedServiceLabel}</div>
                    <div className="text-xs text-zinc-400">
                      {isConsultation
                        ? "Service to be discussed at the shop • 30 min slot"
                        : `${totalDurationMinutes} mins total`}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-zinc-400">Total Price</div>
                    <div className={`text-lg font-mono font-bold ${
                      isConsultation ? "text-violet-400" : "text-orange-400"
                    }`}>
                      {isConsultation ? "TBD" : formatMoney(String(totalPrice))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-zinc-400 block">Barber</span>
                    <span className="font-semibold text-zinc-200">{staff?.user.name}</span>
                  </div>
                  <div>
                    <span className="text-zinc-400 block">Date & Time</span>
                    <span className="font-semibold text-zinc-200 font-mono">
                      {slot ? formatDateTime(slot) : ""}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Google Sign-In Gate (when required by shop settings) */}
            {shopSettings.require_google_for_booking !== false && authUser?.role !== "CUSTOMER" && (
              <div className="p-5 rounded-2xl border border-orange-500/40 bg-orange-500/10 space-y-3 text-center">
                <div className="flex items-center justify-center gap-2 text-sm font-bold text-orange-200">
                  <Lock className="h-4 w-4 text-orange-400" />
                  <span>Sign in with Google to Confirm Booking</span>
                </div>
                <p className="text-xs text-zinc-300 max-w-md mx-auto">
                  We verify bookings with Google to stop fake/spam slots and sync your appointment across all your devices.
                </p>
                <GoogleSignInButton
                  onSuccess={(signedIn) => {
                    setAuthUser(signedIn);
                    setErrorMessage(null);
                    setCustomer((prev) => ({
                      ...prev,
                      name: prev.name || signedIn.name || "",
                      phone:
                        prev.phone ||
                        (signedIn.phone_number && !signedIn.phone_number.startsWith("google-")
                          ? signedIn.phone_number
                          : ""),
                    }));
                  }}
                  onError={(msg) => setErrorMessage(msg)}
                />
              </div>
            )}

            {/* Input Details */}
            <div className="space-y-4 bg-zinc-900/50 p-5 rounded-2xl border border-zinc-800">
              <div>
                <Label className="text-xs text-zinc-300 block mb-1">Your Full Name</Label>
                <Input
                  type="text"
                  value={customer.name}
                  onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                  placeholder="Enter your full name"
                  className="bg-zinc-950 border-zinc-800 text-zinc-100"
                  required
                />
              </div>

              <div>
                <Label className="text-xs text-zinc-300 block mb-1">Phone Number</Label>
                <Input
                  type="tel"
                  value={customer.phone}
                  onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="bg-zinc-950 border-zinc-800 text-zinc-100 font-mono"
                  required
                />
              </div>

              <div>
                <Label className="text-xs text-zinc-300 block mb-1">Styling Instructions / Notes (Optional)</Label>
                <Input
                  type="text"
                  value={customer.notes}
                  onChange={(e) => setCustomer({ ...customer, notes: e.target.value })}
                  placeholder="e.g. Keep volume on top, sharp temple fade"
                  className="bg-zinc-950 border-zinc-800 text-zinc-100"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button variant="ghost" size="sm" onClick={() => setStep(2)} className="text-xs text-zinc-400">
                Back to Times
              </Button>

              <Button
                onClick={submitBooking}
                disabled={
                  booking.isPending ||
                  !customer.name.trim() ||
                  !customer.phone.trim() ||
                  (shopSettings.require_google_for_booking !== false && authUser?.role !== "CUSTOMER")
                }
                className="bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold text-sm px-7 h-11 shadow-lg shadow-orange-500/25 disabled:opacity-50"
              >
                {booking.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Confirming...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 mr-2" />
                    Book Appointment
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {/* Step 4: Success Screen */}
        {step === 4 && appointment && (
          <div className="max-w-xl mx-auto text-center space-y-6 py-8">
            <div className={`h-16 w-16 rounded-2xl flex items-center justify-center mx-auto shadow-xl transition-all ${
              appointment.status === "CONFIRMED"
                ? "bg-emerald-500/25 border-2 border-emerald-400 text-emerald-300 shadow-emerald-500/30 scale-105"
                : appointment.status === "DECLINED" || appointment.status === "CANCELLED"
                  ? "bg-rose-500/20 border-2 border-rose-500/50 text-rose-400 shadow-rose-500/20"
                  : "bg-emerald-500/20 border-2 border-emerald-500/50 text-emerald-400 shadow-emerald-500/20"
            }`}>
              {appointment.status === "DECLINED" || appointment.status === "CANCELLED" ? (
                <AlertCircle className="h-8 w-8" />
              ) : (
                <CheckCircle2 className="h-8 w-8" />
              )}
            </div>

            <div>
              {appointment.status === "CONFIRMED" ? (
                <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 mb-2 gap-1.5 py-1 px-3 text-xs font-bold">
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Booking Accepted & Confirmed by Barber
                </Badge>
              ) : appointment.status === "DECLINED" ? (
                <Badge className="bg-rose-500/20 text-rose-300 border border-rose-500/50 mb-2 gap-1.5 py-1 px-3 text-xs font-bold">
                  <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
                  Booking Declined • Slot Taken
                </Badge>
              ) : appointment.status === "CANCELLED" ? (
                <Badge className="bg-rose-500/20 text-rose-300 border border-rose-500/50 mb-2 gap-1.5 py-1 px-3 text-xs font-bold">
                  <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
                  Booking Cancelled
                </Badge>
              ) : (
                <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-300 mb-2 py-1 px-3 text-xs animate-pulse">
                  Request Sent • Awaiting Barber Confirmation
                </Badge>
              )}

              <h2 className="text-2xl sm:text-3xl font-bold text-zinc-100 font-sans">
                {appointment.status === "CONFIRMED"
                  ? "You're All Set & Confirmed!"
                  : appointment.status === "DECLINED"
                    ? "Slot Unavailable"
                    : appointment.status === "CANCELLED"
                      ? "Booking Cancelled"
                      : "You're Scheduled!"}
              </h2>
              <p className="text-xs sm:text-sm text-zinc-400 mt-1 max-w-md mx-auto">
                {appointment.status === "CONFIRMED"
                  ? `Your appointment with your barber is fully locked in and confirmed.`
                  : appointment.status === "DECLINED"
                    ? "Another customer's request for this time was accepted first. Please book a different slot."
                    : appointment.status === "CANCELLED"
                      ? "This booking is no longer active. You can book a new time slot anytime."
                      : appointment.service.id === CONSULTATION_SERVICE.id
                        ? "Your consultation request has been submitted. The barber has been notified in real time."
                        : `Your request for ${appointment.service.name} has been sent to your barber.`}
              </p>
            </div>

            {appointment.status === "DECLINED" && (
              <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2.5">
                <AlertCircle className="h-5 w-5 text-rose-400 shrink-0" />
                <span>This slot was booked by another customer or declined by the barber. Please pick another time.</span>
              </div>
            )}

            {appointment.status === "CONFIRMED" && (
              <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2.5 animate-in zoom-in-95 duration-300 shadow-lg shadow-emerald-500/10">
                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                <span>Great news! The barber just accepted your booking. Your chair is reserved!</span>
              </div>
            )}

            {appointment.status === "PENDING" && (
              <div className="space-y-2.5">
                <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs font-medium text-center">
                  Waiting for barber confirmation — auto-cancels if not accepted within 10 minutes.
                </div>
                {notifPermission === "default" && (
                  <div className="flex justify-center">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        await enableAndSubscribeWebPush(appointment.customer.phone_number);
                        setNotifPermission(getBrowserNotificationPermission());
                      }}
                      className="border-orange-500/40 bg-orange-500/10 text-orange-200 hover:bg-orange-500/20 text-xs gap-1.5"
                    >
                      <BellRing className="h-3.5 w-3.5" />
                      Notify Me When Barber Accepts
                    </Button>
                  </div>
                )}
              </div>
            )}

            {appointment.status === "CANCELLED" && (
              <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2.5">
                <AlertCircle className="h-5 w-5 text-rose-400 shrink-0" />
                <span>This booking was cancelled or expired after 10 minutes without acceptance. You can book another slot.</span>
              </div>
            )}

            <Card className="border-zinc-800 bg-zinc-900/70 text-left p-5 space-y-3">
              <div className="flex items-center gap-3.5 pb-3 border-b border-zinc-800">
                {appointment.service.id === CONSULTATION_SERVICE.id ? (
                  <div className="h-14 w-14 rounded-lg bg-violet-500/20 border border-violet-500/40 flex items-center justify-center text-violet-400 shrink-0">
                    <MessageSquare className="h-6 w-6" />
                  </div>
                ) : getServiceImageUrl(appointment.service) ? (
                  <div className="relative h-14 w-14 rounded-lg overflow-hidden border border-zinc-700 shrink-0">
                    <Image
                      src={getServiceImageUrl(appointment.service)!}
                      alt={appointment.service.name}
                      fill
                      unoptimized
                      className="object-cover"
                    />
                  </div>
                ) : null}
                <div className="flex-1 min-w-0">
                  <span className="text-sm font-bold text-zinc-100 block truncate">{getAppointmentTitle(appointment)}</span>
                  <span className="text-xs text-zinc-400">
                    {appointment.service.id === CONSULTATION_SERVICE.id
                      ? "Service to be discussed at the shop"
                      : `${getAppointmentDuration(appointment)} mins total`}
                  </span>
                </div>
                <span className="font-mono text-sm font-bold text-orange-400">
                  {appointment.service.id === CONSULTATION_SERVICE.id
                    ? "TBD"
                    : formatMoney(String(getAppointmentPrice(appointment)))}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-zinc-500 block">Customer</span>
                  <span className="font-semibold text-zinc-200">{appointment.customer.name}</span>
                </div>
                <div>
                  <span className="text-zinc-500 block">Phone</span>
                  <span className="font-semibold text-zinc-200 font-mono">{appointment.customer.phone_number}</span>
                </div>
                <div>
                  <span className="text-zinc-500 block">Time</span>
                  <span className="font-semibold text-zinc-200 font-mono">
                    {formatDateTime(appointment.start_time)}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500 block">Live Status</span>
                  {appointment.status === "CONFIRMED" ? (
                    <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 text-[10px] font-bold gap-1 mt-0.5">
                      <Check className="h-3 w-3 text-emerald-400" />
                      Accepted by Barber
                    </Badge>
                  ) : appointment.status === "DECLINED" ? (
                    <Badge className="bg-rose-500/20 text-rose-300 border border-rose-500/50 text-[10px] font-bold mt-0.5">
                      Declined
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-300 text-[10px] animate-pulse mt-0.5">
                      Pending Acceptance...
                    </Badge>
                  )}
                </div>
              </div>
            </Card>

            <div className="flex flex-col items-center justify-center gap-3">
              {appointment.status === "PENDING" || appointment.status === "CONFIRMED" ? (
                <>
                  <p className="text-xs text-zinc-400">
                    One active booking is allowed per phone number. Need to reschedule? Cancel it first in My Bookings.
                  </p>
                  <Link href="/my-bookings">
                    <Button className="bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold text-sm px-8 h-11 rounded-xl border border-zinc-700">
                      Manage / Cancel in My Bookings
                    </Button>
                  </Link>
                </>
              ) : (
                <Button
                  onClick={() => {
                    clearLastBookingId();
                    setStep(0);
                    setSlot(null);
                    setAppointment(null);
                  }}
                  className="bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold text-sm px-8 h-11 rounded-xl shadow-lg shadow-orange-500/25"
                >
                  Book Another Cut
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ─── Lightbox Preview Modal for Hairstyles (Full Uncropped View & Scrollable Details) ─── */}
      {previewHairstyle && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
          onClick={() => setPreviewHairstyle(null)}
        >
          <div
            className="relative max-w-4xl w-full max-h-[92vh] bg-zinc-900 border border-zinc-700/80 rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col md:flex-row animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close Button Top Right */}
            <button
              type="button"
              onClick={() => setPreviewHairstyle(null)}
              className="absolute top-3 right-3 z-20 h-9 w-9 rounded-full bg-zinc-950/80 text-zinc-300 hover:text-white hover:bg-orange-500 hover:text-white flex items-center justify-center transition-all shadow-xl border border-zinc-800"
              title="Close preview"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Left Column: Standardized Portrait 3:4 High-Resolution Preview */}
            <div className="relative w-full md:w-[48%] bg-zinc-950 flex items-center justify-center p-4 sm:p-6 overflow-hidden">
              {previewHairstyle.image_url && (
                <div className="relative aspect-[3/4] w-full max-w-[340px] sm:max-w-[380px] rounded-2xl overflow-hidden shadow-2xl border border-zinc-800 bg-zinc-900">
                  <Image
                    src={previewHairstyle.image_url}
                    alt={previewHairstyle.name}
                    fill
                    unoptimized
                    sizes="(max-width: 768px) 100vw, 400px"
                    className="object-cover object-center"
                  />
                </div>
              )}
            </div>

            {/* Right Column: Scrollable Details & CTA */}
            <div className="w-full md:w-[52%] p-5 sm:p-7 flex flex-col justify-between overflow-y-auto max-h-[50vh] md:max-h-[85vh] bg-zinc-900/95 space-y-5 border-t md:border-t-0 md:border-l border-zinc-800">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    {previewHairstyle.category && (
                      <Badge variant="outline" className="border-orange-500/40 bg-orange-500/10 text-orange-400 text-[10px] mb-1.5 font-bold">
                        {previewHairstyle.category}
                      </Badge>
                    )}
                    <h3 className="text-xl sm:text-2xl font-bold text-zinc-100 leading-snug">
                      {previewHairstyle.name}
                    </h3>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-xl font-mono font-bold text-orange-400">
                      {formatMoney(previewHairstyle.price)}
                    </div>
                    <div className="text-xs text-zinc-400 font-medium flex items-center justify-end gap-1 mt-0.5">
                      <Clock3 className="h-3 w-3 text-orange-400" />
                      {previewHairstyle.duration_minutes} mins
                    </div>
                  </div>
                </div>

                <div className="h-px bg-zinc-800" />

                {/* Description & Styling Notes */}
                <div className="space-y-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Cut Description & Aesthetic
                  </span>
                  <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed bg-zinc-950/40 p-3.5 rounded-xl border border-zinc-800/80">
                    {previewHairstyle.description}
                  </p>
                </div>

                {/* Tags */}
                {previewHairstyle.tags && previewHairstyle.tags.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Style Highlights
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {previewHairstyle.tags.map((t) => (
                        <span
                          key={t}
                          className="text-[11px] px-2.5 py-1 rounded-lg bg-zinc-800 text-orange-200/90 font-medium flex items-center gap-1 border border-zinc-700/50"
                        >
                          <Tag className="h-3 w-3 text-orange-400" />
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-orange-500/10 border border-orange-500/20 text-orange-300/90 text-xs">
                  💡 <strong>Pro Tip:</strong> Our barbers will tailor the fade depth and top texturing to your exact head silhouette and hair texture.
                </div>
              </div>

              {/* Action Buttons at Bottom */}
              <div className="pt-4 border-t border-zinc-800 flex items-center gap-2.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPreviewHairstyle(null)}
                  className="flex-1 h-10 text-xs border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-white"
                >
                  Close
                </Button>

                <Button
                  onClick={() => {
                    if (isBeardService(previewHairstyle)) {
                      setSelectedBeardId(previewHairstyle.id);
                      if (selectedServiceId === CONSULTATION_SERVICE.id) {
                        setSelectedServiceId(null);
                      }
                    } else {
                      setSelectedServiceId(previewHairstyle.id);
                    }
                    setSlot(null);
                    setPreviewHairstyle(null);
                  }}
                  className="flex-2 h-10 bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold text-xs gap-1.5 shadow-lg shadow-orange-500/25"
                >
                  {isBeardService(previewHairstyle) ? "Add This Beard" : "Add This Hairstyle"}
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
    )
  );
}
