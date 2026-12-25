"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";

import {
  CalendarDays,
  Check,
  Scissors,
  TrendingUp,
  X,
  User,
  ShieldCheck,
  Calendar,
  AlertCircle,
  Clock,
  Phone,
  CheckCheck,
  Ban,
  Lock,
  ArrowRight,
  Sparkles,
  Users,
  UserPlus,
  Timer,
  MessageSquare,
  Loader2,
  Bell,
  Radio,
  ExternalLink,
  Volume2,
  Camera,
  Trash2,
  QrCode,
  Printer,
  Copy,
  LogIn,
  LogOut,
} from "lucide-react";

import {
  api,
  calculateDailySchedule,
  calculateStaffTimelineFromAppointments,
  defaultShopSettings,
  demoAccounts,
  formatMoney,
  formatTime,
  getAppointmentDuration,
  getAppointmentPrice,
  getAppointmentTitle,
  getAvailableDateOptions,
  getAuthUser,
  hasBeenReminded,
  logoutUser,
  loadCustomStaff,
  markAsReminded,
  mockStaff,
  type Staff,
  playNotificationChime,
  sendBrowserNotification,
  type Appointment,
  type AppointmentStatus,
  type AuthUser,
  type ManualBusyPayload,
  type RealtimeEvent,
  type TimelineSlot,
  WALK_IN_SERVICE,
  CONSULTATION_SERVICE,
} from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TimePicker12h } from "@/components/ui/time-picker-12h";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function Dashboard() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const dateOptions = useMemo(() => getAvailableDateOptions(), []);

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    setCurrentUser(getAuthUser());
  }, []);
  const [staffList, setStaffList] = useState<Staff[]>(() => loadCustomStaff());
  const [selectedDate, setSelectedDate] = useState<string>(() => dateOptions[0].date);

  // Walk-in Busy Mode state
  const [showWalkInModal, setShowWalkInModal] = useState(false);
  const [walkInStaffId, setWalkInStaffId] = useState<string>("");
  const [walkInCustomerName, setWalkInCustomerName] = useState("");
  const [walkInDuration, setWalkInDuration] = useState(30);
  const [walkInCustomDuration, setWalkInCustomDuration] = useState("");
  const [walkInNotes, setWalkInNotes] = useState("");
  const [walkInSubmitting, setWalkInSubmitting] = useState(false);
  const [walkInError, setWalkInError] = useState<string | null>(null);

  // Admin: Manage Barbers modal state
  const [showManageBarbers, setShowManageBarbers] = useState(false);
  const [newBarberName, setNewBarberName] = useState("");
  const [newBarberPhone, setNewBarberPhone] = useState("");
  const [newBarberEmail, setNewBarberEmail] = useState("");
  const [newBarberBio, setNewBarberBio] = useState("");
  const [newBarberPhoto, setNewBarberPhoto] = useState<string | null>(null);
  const [barberSaving, setBarberSaving] = useState(false);
  const [barberRemovingId, setBarberRemovingId] = useState<string | null>(null);
  const [barberError, setBarberError] = useState<string | null>(null);
  const [issuedBarberInvite, setIssuedBarberInvite] = useState<{ name: string; code: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const [cameraOpen, setCameraOpen] = useState(false);

  useEffect(() => {
    const ticker = setInterval(() => setNowTickMs(Date.now()), 30_000);
    return () => clearInterval(ticker);
  }, []);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Admin: Shop QR Code modal state
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrBookingUrl, setQrBookingUrl] = useState("");
  const [qrCopied, setQrCopied] = useState(false);
  const [checkTogglePending, setCheckTogglePending] = useState(false);
  const [checkToggleError, setCheckToggleError] = useState<string | null>(null);
  const [shopActionPending, setShopActionPending] = useState(false);
  const [shopActionError, setShopActionError] = useState<string | null>(null);
  const [plannedCloseInput, setPlannedCloseInput] = useState("");

  const closeCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const openCamera = async () => {
    setBarberError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setBarberError("Camera is not supported in this browser. Please use Upload Photo.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      setBarberError("Could not access camera. Please allow camera permission or use Upload Photo.");
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const minSide = Math.min(video.videoWidth, video.videoHeight);
    const sx = (video.videoWidth - minSide) / 2;
    const sy = (video.videoHeight - minSide) / 2;
    ctx.drawImage(video, sx, sy, minSide, minSide, 0, 0, size, size);
    setNewBarberPhoto(canvas.toDataURL("image/jpeg", 0.82));
    closeCamera();
  };

  // Real-time cross-tab notification alert
  const [incomingAlert, setIncomingAlert] = useState<{
    appointment: Appointment;
    message: string;
    isForMe: boolean;
  } | null>(null);

  // If user is STAFF, strictly enforce their own staff_id as filter
  const [selectedStaffFilter, setSelectedStaffFilter] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const user = getAuthUser();
      if (user?.role === "STAFF" && user.staff_id) {
        return user.staff_id;
      }
    }
    return "ALL";
  });

  useEffect(() => {
    const handleAuth = () => {
      const u = getAuthUser();
      setCurrentUser(u);
      if (u?.role === "STAFF" && u.staff_id) {
        setSelectedStaffFilter(u.staff_id);
      }
    };

    const handleDataUpdate = () => {
      queryClient.invalidateQueries({ queryKey: ["daily-schedule"] });
      setStaffList(loadCustomStaff());
    };

    const handleRealtimeEvent = (e: Event) => {
      const customEvt = e as CustomEvent<RealtimeEvent>;
      const detail = customEvt.detail;
      if (detail && detail.type === "BOOKING_CREATED") {
        const appt = detail.appointment;
        const u = getAuthUser();
        const isForMe = u?.role === "STAFF" && appt.staff_id === u.staff_id;
        const isOwner = u?.role === "ADMIN";

        if (isForMe || isOwner) {
          playNotificationChime();
              const liveStaff = queryClient.getQueryData<Staff[]>(["staff"]) ?? staffList;
          const barber = liveStaff.find((s) => s.id === appt.staff_id);
          const barberName = barber?.user.name || "Master Barber";
          const msg = isForMe
            ? `New Booking: ${appt.customer.name} booked ${getAppointmentTitle(appt)} at ${formatTime(appt.start_time)} IST!`
            : `New Booking: ${appt.customer.name} booked ${barberName} for ${getAppointmentTitle(appt)} (${formatTime(appt.start_time)})`;

          setIncomingAlert({
            appointment: appt,
            message: msg,
            isForMe: Boolean(isForMe),
          });
        }
      }
      queryClient.invalidateQueries({ queryKey: ["daily-schedule"] });
    };

    window.addEventListener("barber_auth_updated", handleAuth);
    window.addEventListener("barber_data_updated", handleDataUpdate);
    window.addEventListener("barber_realtime_event", handleRealtimeEvent);

    return () => {
      window.removeEventListener("barber_auth_updated", handleAuth);
      window.removeEventListener("barber_data_updated", handleDataUpdate);
      window.removeEventListener("barber_realtime_event", handleRealtimeEvent);
    };
  }, [queryClient, staffList]);

  const staffQuery = useQuery({
    queryKey: ["staff"],
    queryFn: api.staff,
    initialData: mockStaff,
    refetchInterval: 30_000,
  });
  const activeStaffList = staffQuery.data ?? mockStaff;

  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: api.settings,
    initialData: defaultShopSettings,
    refetchInterval: 30_000,
  });
  const shopSettings = settingsQuery.data ?? defaultShopSettings;
  const isShopOpen = Boolean(shopSettings.is_shop_open);

  const currentStaffProfile = useMemo(() => {
    if (currentUser?.role !== "STAFF") return null;
    return (
      activeStaffList.find(
        (s) =>
          (currentUser.staff_id && s.id === currentUser.staff_id) ||
          s.user.id === currentUser.id ||
          s.user.phone_number === currentUser.phone_number,
      ) ?? null
    );
  }, [currentUser, activeStaffList]);

  // Synchronous instant schedule data calculation strictly bounded by role
  const effectiveFilter =
    currentUser?.role === "STAFF"
      ? (currentStaffProfile?.id ?? currentUser.staff_id ?? "NONE")
      : selectedStaffFilter;

  // Fetch the full shop schedule for ADMIN so the overview table always reflects every barber's
  // real live status/counts even when a single chair filter tab is active.
  const fetchScope =
    currentUser?.role === "STAFF"
      ? (currentStaffProfile?.id ?? currentUser.staff_id ?? "NONE")
      : "ALL";

  const initialSchedule = useMemo(() => {
    return calculateDailySchedule(selectedDate, fetchScope, currentUser);
  }, [selectedDate, fetchScope, currentUser]);

  const schedule = useQuery({
    queryKey: ["daily-schedule", selectedDate, fetchScope, currentUser?.id],
    queryFn: () => api.dailySchedule(selectedDate, fetchScope),
    initialData: initialSchedule,
    refetchInterval: 30_000,
  });

  const mutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: AppointmentStatus }) =>
      api.updateAppointmentStatus(id, status),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ["daily-schedule"] });
      queryClient.invalidateQueries({ queryKey: ["server-timelines"] });
    },
    onError: (err: Error) => {
      setActionError(err.message || "Could not update appointment status.");
    },
  });

  const serverTimelinesQuery = useQuery({
    queryKey: ["server-timelines", selectedDate, currentUser?.id],
    queryFn: () => api.serverStaffTimelines(selectedDate),
    enabled: Boolean(currentUser && (currentUser.role === "ADMIN" || currentUser.role === "STAFF")),
    refetchInterval: 30_000,
    retry: false,
  });

  const allAppointments = schedule.data?.appointments ?? initialSchedule.appointments;
  const appointments = useMemo(() => {
    if (effectiveFilter === "ALL") return allAppointments;
    return allAppointments.filter((a) => a.staff_id === effectiveFilter);
  }, [allAppointments, effectiveFilter]);
  const pending = appointments.filter((appointment) => appointment.status === "PENDING");
  const confirmed = appointments.filter((appointment) => appointment.status === "CONFIRMED");
  const completed = appointments.filter((appointment) => appointment.status === "COMPLETED");

  // Detect new incoming pending bookings from backend polling + 10-min reminders
  const seenPendingIdsRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    const currentPendingIds = new Set(pending.map((a) => a.id));
    if (seenPendingIdsRef.current === null) {
      seenPendingIdsRef.current = currentPendingIds;
      return;
    }
    for (const appt of pending) {
      if (!seenPendingIdsRef.current.has(appt.id)) {
        playNotificationChime();
        sendBrowserNotification(
          "New Booking Request",
          `${appt.customer.name} • ${getAppointmentTitle(appt)} at ${formatTime(appt.start_time)}`,
          `new-booking-${appt.id}`,
        );
      }
    }
    seenPendingIdsRef.current = currentPendingIds;
  }, [pending]);

  useEffect(() => {
    const checkReminders = () => {
      const nowMs = Date.now();
      for (const appt of confirmed) {
        const diffMin = Math.round((new Date(appt.start_time).getTime() - nowMs) / 60000);
        if (diffMin > 0 && diffMin <= 10) {
          const remKey = `staff-rem-${appt.id}`;
          if (!hasBeenReminded(remKey)) {
            markAsReminded(remKey);
            playNotificationChime();
            sendBrowserNotification(
              `Appointment in ${diffMin} min`,
              `${appt.customer.name} • ${getAppointmentTitle(appt)} at ${formatTime(appt.start_time)}`,
              remKey,
            );
          }
        }
      }
    };
    checkReminders();
    const timer = setInterval(checkReminders, 30_000);
    return () => clearInterval(timer);
  }, [confirmed]);

  const totalRevenue = completed.reduce(
    (sum, a) => sum + getAppointmentPrice(a),
    0
  );

  const update = (appointment: Appointment, status: AppointmentStatus) => {
    mutation.mutate({ id: appointment.id, status });
  };

  // Staff Timelines from unified server endpoint (with local fallback when offline)
  const staffTimelines = useMemo(() => {
    const slotStep = shopSettings.slot_duration_minutes || 30;
    const targetStaff =
      currentUser?.role === "STAFF"
        ? (currentStaffProfile ? [currentStaffProfile] : [])
        : effectiveFilter === "ALL"
          ? activeStaffList
          : activeStaffList.filter((s) => s.id === effectiveFilter);

    const serverData = serverTimelinesQuery.data;
    if (serverData && serverData.date === selectedDate && Array.isArray(serverData.timelines)) {
      const apptById = new Map(allAppointments.map((a) => [a.id, a]));
      return targetStaff.map((staff) => {
        const match = serverData.timelines.find((t) => t.staff_id === staff.id);
        if (!match) {
          return calculateStaffTimelineFromAppointments(staff, selectedDate, allAppointments, slotStep, shopSettings);
        }
        return {
          staff,
          date: selectedDate,
          slots: match.slots.map((slot) => ({
            start_time: slot.start_time,
            end_time: slot.end_time,
            status: slot.status,
            appointment: slot.appointment_id ? apptById.get(slot.appointment_id) : undefined,
          })),
        };
      });
    }

    return targetStaff.map((staff) =>
      calculateStaffTimelineFromAppointments(staff, selectedDate, allAppointments, slotStep, shopSettings)
    );
  }, [selectedDate, effectiveFilter, currentUser, currentStaffProfile, activeStaffList, allAppointments, shopSettings, serverTimelinesQuery.data]);

  // Calculate per-staff summary metrics for Shop Owner tracking
  const staffTrackingOverview = useMemo(() => {
    if (currentUser?.role !== "ADMIN") return [];

    return activeStaffList.map((staff) => {
      const staffAppts = allAppointments.filter((a) => a.staff_id === staff.id);
      const staffPending = staffAppts.filter((a) => a.status === "PENDING").length;
      const staffConfirmed = staffAppts.filter((a) => a.status === "CONFIRMED").length;
      const staffCompleted = staffAppts.filter((a) => a.status === "COMPLETED");
      const staffRevenue = staffCompleted.reduce((sum, a) => sum + getAppointmentPrice(a), 0);

      const timeline = calculateStaffTimelineFromAppointments(
        staff,
        selectedDate,
        allAppointments,
        shopSettings.slot_duration_minutes || 30,
        shopSettings,
      );
      const openSlots =
        !isShopOpen || !staff.is_available_today
          ? 0
          : timeline.slots.filter((s) => s.status === "available").length;

      // Real-time live status: is this barber cutting hair right now or free?
      const nowMs = nowTickMs;
      const activeCurrentAppt = staffAppts.find((a) => {
        if (a.status !== "CONFIRMED" && a.status !== "PENDING") return false;
        const aStart = new Date(a.start_time).getTime();
        const aEnd = new Date(a.end_time).getTime();
        return nowMs >= aStart && nowMs < aEnd;
      });

      const upcomingAppt = staffAppts
        .filter(
          (a) =>
            (a.status === "CONFIRMED" || a.status === "PENDING") &&
            new Date(a.start_time).getTime() > nowMs
        )
        .sort(
          (a, b) =>
            new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
        )[0];

      let liveState = {
        state: "FREE" as "BUSY" | "UPCOMING" | "FREE",
        label: "Free & Available",
        detail: "Chair ready for client / walk-in",
      };

      if (activeCurrentAppt) {
        liveState = {
          state: "BUSY",
          label: "Working / Busy",
          detail: `${activeCurrentAppt.customer.name} • ${getAppointmentTitle(activeCurrentAppt)} (until ${formatTime(activeCurrentAppt.end_time)})`,
        };
      } else if (upcomingAppt) {
        const diffMin = Math.round(
          (new Date(upcomingAppt.start_time).getTime() - nowMs) / 60000
        );
        if (diffMin <= 45) {
          liveState = {
            state: "UPCOMING",
            label: `Next in ${diffMin}m`,
            detail: `${upcomingAppt.customer.name} at ${formatTime(upcomingAppt.start_time)}`,
          };
        }
      }

      return {
        staff,
        pendingCount: staffPending,
        confirmedCount: staffConfirmed,
        completedCount: staffCompleted.length,
        totalBookings: staffAppts.length,
        openSlots,
        revenue: staffRevenue,
        liveState,
      };
    });
  }, [selectedDate, currentUser, activeStaffList, allAppointments, shopSettings, isShopOpen, nowTickMs]);

  const getStatusBadge = (status: AppointmentStatus) => {
    switch (status) {
      case "PENDING":
        return <Badge variant="outline" className="border-amber-500/50 bg-amber-500/10 text-amber-300">Pending</Badge>;
      case "CONFIRMED":
        return <Badge variant="outline" className="border-emerald-500/50 bg-emerald-500/10 text-emerald-300">Confirmed</Badge>;
      case "COMPLETED":
        return <Badge variant="outline" className="border-sky-500/50 bg-sky-500/10 text-sky-300">Completed</Badge>;
      case "DECLINED":
        return <Badge variant="outline" className="border-rose-500/50 bg-rose-500/10 text-rose-300">Declined</Badge>;
      case "CANCELLED":
        return <Badge variant="outline" className="border-zinc-700 bg-zinc-800 text-zinc-400">Cancelled</Badge>;
    }
  };

  const getSlotBadgeStyle = (slot: TimelineSlot) => {
    switch (slot.status) {
      case "available":
        return "bg-emerald-950/40 border-emerald-500/40 text-emerald-300 hover:border-emerald-400";
      case "booked":
        return "bg-amber-500/20 border-amber-500/50 text-amber-200 ring-1 ring-amber-500/30";
      case "completed":
        return "bg-sky-500/20 border-sky-500/40 text-sky-300";
      case "break":
        return "bg-zinc-900 border-zinc-800 text-zinc-500";
      case "past":
        return "bg-rose-950/40 border-rose-500/50 text-rose-300";
    }
  };

  // ─── Authentication Guard ───
  if (!currentUser) {
    return (
      <main className="min-h-screen bg-[#0d1117] text-zinc-100 flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-zinc-800 bg-zinc-900/90 text-center p-6 shadow-2xl">
          <div className="mx-auto h-14 w-14 rounded-full bg-orange-500/20 border border-orange-500/40 text-orange-400 flex items-center justify-center mb-4">
            <Lock className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl font-bold text-white mb-2">
            Authentication Required
          </CardTitle>
          <p className="text-xs text-zinc-400 mb-6 leading-relaxed">
            Please log in with your Staff Barber or Shop Owner account to access this portal. Each browser tab is strictly isolated to its authenticated entity.
          </p>
          <Button
            onClick={() => router.push("/login")}
            className="w-full bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold text-xs h-10 shadow-lg shadow-orange-500/20 gap-2"
          >
            Go to Portal Sign-In
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Card>
      </main>
    );
  }

  // ─── Customer / Unauthorized Access Guard ───
  if (currentUser?.role === "CUSTOMER") {
    return (
      <main className="min-h-screen bg-[#0d1117] text-zinc-100 flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-zinc-800 bg-zinc-900/90 text-center p-6 shadow-2xl">
          <div className="mx-auto h-14 w-14 rounded-full bg-orange-500/20 border border-orange-500/40 text-orange-400 flex items-center justify-center mb-4">
            <Lock className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl font-bold text-white mb-2">
            Staff & Owner Portal Only
          </CardTitle>
          <p className="text-xs text-zinc-400 mb-6 leading-relaxed">
            You are signed in as a customer (<strong>{currentUser.name}</strong>). Internal shop metrics, chair schedules, and revenue tracking are protected and restricted to staff and owner credentials.
          </p>
          <div className="space-y-3">
            <Button
              onClick={() => router.push("/my-bookings")}
              className="w-full bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold text-xs h-10 shadow-lg shadow-orange-500/20 gap-2"
            >
              View My Bookings
              <ArrowRight className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                logoutUser();
                router.push("/login");
              }}
              className="w-full border-zinc-800 bg-zinc-950 text-zinc-300 hover:text-white text-xs h-10"
            >
              Sign Out & Log In as Barber or Owner
            </Button>
          </div>
        </Card>
      </main>
    );
  }

  const isOwner = currentUser?.role === "ADMIN";

  return (
    <main className="min-h-screen pb-16 space-y-6 bg-[#0d1117] text-zinc-100">
      {/* ─── Top Hero Bar ─── */}
      <section className="border-b border-zinc-800 bg-[#0d1117] py-6">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className={
                    isOwner
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-400 font-bold text-xs"
                      : "border-sky-500/40 bg-sky-500/10 text-sky-300 font-bold text-xs"
                  }
                >
                  <ShieldCheck className="h-3 w-3 mr-1" />
                  {isOwner ? "Owner Operations Monitor (Read-Only Telemetry)" : `Master Barber Chair • ${currentUser?.name}`}
                </Badge>
              </div>
              <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-sans">
                {isOwner ? "Shop Operations & Chair Radar" : `Chair Queue: ${currentUser?.name}`}
              </h1>
            </div>

            {/* Actions: Owner has Manage Barbers + QR; Barber has Check-In/Out + Set Busy (Walk-in) */}
            <div className="flex flex-wrap items-center gap-2">
              {!isOwner ? (
                <>
                  {currentStaffProfile?.is_available_today ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={checkTogglePending}
                      onClick={async () => {
                        setCheckTogglePending(true);
                        try {
                          await api.checkOutStaff(currentStaffProfile.id);
                          await queryClient.invalidateQueries({ queryKey: ["staff"] });
                        } finally {
                          setCheckTogglePending(false);
                        }
                      }}
                      className="h-9 text-xs border-rose-800/60 bg-rose-950/30 text-rose-300 hover:bg-rose-950/60 font-bold gap-1.5"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      {checkTogglePending ? "Updating..." : "Check Out for Today"}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      disabled={checkTogglePending || !isShopOpen}
                      onClick={async () => {
                        setCheckTogglePending(true);
                        setCheckToggleError(null);
                        try {
                          await api.checkInStaff(currentStaffProfile?.id);
                          await queryClient.invalidateQueries({ queryKey: ["staff"] });
                        } catch (err) {
                          setCheckToggleError(
                            err instanceof Error ? err.message : "Could not check in.",
                          );
                        } finally {
                          setCheckTogglePending(false);
                        }
                      }}
                      className="h-9 text-xs bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold gap-1.5 shadow-md shadow-emerald-500/20"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      {!isShopOpen
                        ? "Shop Closed"
                        : checkTogglePending
                          ? "Checking In..."
                          : currentStaffProfile?.checked_out_today
                            ? "Re-open Chair (Check In)"
                            : "Check In for Today"}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    onClick={() => {
                      const staffId = currentUser?.role === "STAFF"
                        ? (currentStaffProfile?.id ?? currentUser.staff_id ?? "")
                        : activeStaffList[0]?.id || "";
                      setWalkInStaffId(staffId);
                      setWalkInCustomerName("");
                      setWalkInDuration(30);
                      setWalkInCustomDuration("");
                      setWalkInNotes("");
                      setWalkInError(null);
                      setShowWalkInModal(true);
                    }}
                    className="h-9 text-xs bg-amber-600 hover:bg-amber-500 text-white font-bold gap-1.5 shadow-md shadow-amber-500/20"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    + Set Busy (Walk-in)
                  </Button>
                </>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      setBarberError(null);
                      setShowManageBarbers(true);
                    }}
                    className="h-9 text-xs bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold gap-1.5 shadow-md shadow-orange-500/20"
                  >
                    <Users className="h-3.5 w-3.5" />
                    Manage Barbers
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (typeof window !== "undefined" && !qrBookingUrl) {
                        setQrBookingUrl(window.location.origin);
                      }
                      setQrCopied(false);
                      setShowQrModal(true);
                    }}
                    className="h-9 text-xs border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 font-semibold gap-1.5"
                  >
                    <QrCode className="h-3.5 w-3.5 text-orange-400" />
                    Shop QR Code
                  </Button>
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-400">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="font-mono text-zinc-300">Live Telemetry Active</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ─── Main Content Container ─── */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
        {/* ─── Owner: Dynamic Shop Open / Close Control Bar ─── */}
        {isOwner && (
          <div
            className={`p-4 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
              isShopOpen
                ? "bg-emerald-950/20 border-emerald-500/40"
                : "bg-zinc-900/90 border-amber-500/40"
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    isShopOpen ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
                  }`}
                />
                <span className="text-sm font-bold text-white">
                  {isShopOpen ? "Shop is Open" : "Shop is Currently Closed"}
                </span>
                {isShopOpen && shopSettings.planned_close_at && (
                  <Badge
                    variant="outline"
                    className="border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-[11px] font-mono"
                  >
                    Closes {formatTime(shopSettings.planned_close_at)}
                  </Badge>
                )}
              </div>
              {!isShopOpen && (
                <p className="text-xs text-zinc-400">
                  Open the shop so barbers can check in and customers can book slots (12-hour dynamic window).
                </p>
              )}
              {shopActionError && (
                <p className="text-xs text-rose-400 font-medium">{shopActionError}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <label className="text-[11px] text-zinc-400 whitespace-nowrap">
                  Close at:
                </label>
                <TimePicker12h
                  value={plannedCloseInput}
                  onChange={setPlannedCloseInput}
                  allowEmpty
                  compact
                />
              </div>

              {isShopOpen ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={shopActionPending || !plannedCloseInput}
                    onClick={async () => {
                      setShopActionPending(true);
                      setShopActionError(null);
                      try {
                        await api.setShopCloseTime(plannedCloseInput);
                        await queryClient.invalidateQueries({ queryKey: ["settings"] });
                        await queryClient.invalidateQueries({ queryKey: ["availability"] });
                      } catch (err) {
                        setShopActionError(
                          err instanceof Error ? err.message : "Could not update close time.",
                        );
                      } finally {
                        setShopActionPending(false);
                      }
                    }}
                    className="h-8 text-xs border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200"
                  >
                    Set Close Time
                  </Button>
                  {shopSettings.planned_close_at && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={shopActionPending}
                      onClick={async () => {
                        setShopActionPending(true);
                        setShopActionError(null);
                        try {
                          await api.setShopCloseTime(null);
                          setPlannedCloseInput("");
                          await queryClient.invalidateQueries({ queryKey: ["settings"] });
                          await queryClient.invalidateQueries({ queryKey: ["availability"] });
                        } catch (err) {
                          setShopActionError(
                            err instanceof Error ? err.message : "Could not reset close time.",
                          );
                        } finally {
                          setShopActionPending(false);
                        }
                      }}
                      className="h-8 text-xs text-zinc-400 hover:text-white"
                    >
                      Reset 12h
                    </Button>
                  )}
                  <Button
                    size="sm"
                    disabled={shopActionPending}
                    onClick={async () => {
                      setShopActionPending(true);
                      setShopActionError(null);
                      try {
                        await api.closeShop();
                        await queryClient.invalidateQueries({ queryKey: ["settings"] });
                        await queryClient.invalidateQueries({ queryKey: ["availability"] });
                      } catch (err) {
                        setShopActionError(
                          err instanceof Error ? err.message : "Could not close shop.",
                        );
                      } finally {
                        setShopActionPending(false);
                      }
                    }}
                    className="h-8 text-xs bg-rose-600 hover:bg-rose-500 text-white font-bold gap-1.5"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Close Shop Now
                  </Button>
                </>
              ) : (
                <Button
                  size="sm"
                  disabled={shopActionPending}
                  onClick={async () => {
                    setShopActionPending(true);
                    setShopActionError(null);
                    try {
                      await api.openShop(plannedCloseInput || null);
                      await queryClient.invalidateQueries({ queryKey: ["settings"] });
                      await queryClient.invalidateQueries({ queryKey: ["availability"] });
                    } catch (err) {
                      setShopActionError(
                        err instanceof Error ? err.message : "Could not open shop.",
                      );
                    } finally {
                      setShopActionPending(false);
                    }
                  }}
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-bold gap-1.5 shadow-md shadow-emerald-500/20"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  {shopActionPending ? "Opening..." : "Open Shop"}
                </Button>
              )}
            </div>
          </div>
        )}

        {/* ─── Barber Offline / Shop Closed / Checked Out Banner ─── */}
        {!isOwner && !isShopOpen && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
            <Lock className="h-4 w-4 shrink-0 text-rose-400" />
            <span>
              The shop is currently closed for new bookings. Existing non-cancelled bookings remain visible below so you can continue monitoring them.
            </span>
          </div>
        )}
        {actionError && (
          <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between gap-2">
            <span>{actionError}</span>
            <button onClick={() => setActionError(null)} className="text-rose-300/70 hover:text-white">
              Dismiss
            </button>
          </div>
        )}
        {!isOwner && checkToggleError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-200 text-xs">
            {checkToggleError}
          </div>
        )}
        {!isOwner && isShopOpen && currentStaffProfile && !currentStaffProfile.is_available_today && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>
              {currentStaffProfile.checked_out_today
                ? "You are Checked Out for today. Customers cannot book any more slots with you today."
                : "You are currently Offline. Tap Check In for Today when you arrive at the shop to start receiving bookings."}
            </span>
          </div>
        )}
        {/* ─── Realtime Incoming Booking Notification Alert ─── */}
        {incomingAlert && (
          <div className="p-4 rounded-xl bg-gradient-to-r from-orange-600/30 via-amber-600/20 to-orange-600/30 border-2 border-orange-500/70 shadow-xl shadow-orange-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in slide-in-from-top-3 duration-300">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 shrink-0 rounded-full bg-[#FF5722] flex items-center justify-center text-white shadow-lg animate-bounce">
                <Bell className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs uppercase tracking-wider font-extrabold text-orange-400 font-mono">
                    {incomingAlert.isForMe ? "🔔 Chair Booking Alert" : "🔔 Shop Alert (Incoming Booking)"}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-orange-500/30 text-orange-200 text-[10px] font-mono">
                    Live
                  </span>
                </div>
                <p className="text-sm font-bold text-white mt-0.5">
                  {incomingAlert.message}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              {/* Only the assigned barber can confirm the booking! Owner is read-only */}
              {incomingAlert.isForMe && incomingAlert.appointment.status === "PENDING" && (
                <Button
                  size="sm"
                  onClick={() => {
                    update(incomingAlert.appointment, "CONFIRMED");
                    setIncomingAlert(null);
                  }}
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-bold gap-1 shadow-md"
                >
                  <Check className="h-3.5 w-3.5" />
                  Accept Request
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setIncomingAlert(null)}
                className="h-8 text-xs text-zinc-400 hover:text-white hover:bg-zinc-800 px-2"
                title="Dismiss"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* ─── Metric Cards ─── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card className="border-zinc-800 bg-zinc-900/60">
            <CardContent className="p-4">
              <div className="text-xs text-zinc-400 flex items-center justify-between">
                <span>{isOwner ? "Shop Pending Requests" : "My Pending Requests"}</span>
                <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
              </div>
              <div className="text-2xl font-bold font-mono text-amber-400 mt-1">
                {pending.length}
              </div>
            </CardContent>
          </Card>

          <Card className="border-zinc-800 bg-zinc-900/60">
            <CardContent className="p-4">
              <div className="text-xs text-zinc-400 flex items-center justify-between">
                <span>{isOwner ? "Total Confirmed Bookings" : "My Confirmed Bookings"}</span>
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
              </div>
              <div className="text-2xl font-bold font-mono text-emerald-400 mt-1">
                {confirmed.length}
              </div>
            </CardContent>
          </Card>

          <Card className="border-zinc-800 bg-zinc-900/60">
            <CardContent className="p-4">
              <div className="text-xs text-zinc-400 flex items-center justify-between">
                <span>{isOwner ? "Shop Completed Today" : "My Completed Today"}</span>
                <span className="h-2 w-2 rounded-full bg-sky-400" />
              </div>
              <div className="text-2xl font-bold font-mono text-sky-400 mt-1">
                {completed.length}
              </div>
            </CardContent>
          </Card>

          <Card className="border-zinc-800 bg-zinc-900/60">
            <CardContent className="p-4">
              <div className="text-xs text-zinc-400 flex items-center justify-between">
                <span>{isOwner ? "Total Shop Revenue" : "My Service Total"}</span>
                <TrendingUp className="h-3.5 w-3.5 text-orange-400" />
              </div>
              <div className="text-2xl font-bold font-mono text-zinc-100 mt-1">
                {formatMoney(totalRevenue.toString())}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* ─── OWNER-ONLY: STAFF TRACKING OVERVIEW TABLE ─── */}
        {isOwner && (
          <Card className="border-zinc-800 bg-zinc-900/60 overflow-hidden">
            <CardHeader className="p-5 pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base text-white flex items-center gap-2 font-bold">
                  <Users className="h-4 w-4 text-orange-400" />
                  Staff Tracking & Barber Chair Overview ({selectedDate})
                </CardTitle>
                <Badge variant="outline" className="border-orange-500/40 text-orange-400 text-xs">
                  Owner Tracking Active
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-5 pt-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-800 text-zinc-400 font-mono">
                      <th className="py-2.5 px-3">Barber Staff</th>
                      <th className="py-2.5 px-3">Live Status</th>
                      <th className="py-2.5 px-3">Pending</th>
                      <th className="py-2.5 px-3">Confirmed</th>
                      <th className="py-2.5 px-3">Completed</th>
                      <th className="py-2.5 px-3">Open Slots</th>
                      <th className="py-2.5 px-3 text-right">Earned Today</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60">
                    {staffTrackingOverview.map((item) => (
                      <tr key={item.staff.id} className="hover:bg-zinc-800/30 transition-colors">
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            {item.staff.photo_url ? (
                              <img
                                src={item.staff.photo_url}
                                alt={item.staff.user.name}
                                className="h-7 w-7 rounded-full object-cover border border-zinc-700 shrink-0"
                              />
                            ) : (
                              <div className="h-7 w-7 rounded-full bg-gradient-to-tr from-[#FF5722] to-amber-600 flex items-center justify-center font-bold text-white text-[11px] shrink-0">
                                {item.staff.user.name.charAt(0)}
                              </div>
                            )}
                            <div className="font-bold text-zinc-100">{item.staff.user.name}</div>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          {item.liveState.state === "BUSY" ? (
                            <div className="flex flex-col">
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[11px] font-semibold w-fit">
                                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                                Working Now
                              </span>
                              <span
                                className="text-[10px] text-zinc-400 mt-0.5 max-w-[170px] truncate"
                                title={item.liveState.detail}
                              >
                                {item.liveState.detail}
                              </span>
                            </div>
                          ) : item.liveState.state === "UPCOMING" ? (
                            <div className="flex flex-col">
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[11px] font-semibold w-fit">
                                <span className="h-2 w-2 rounded-full bg-amber-400" />
                                {item.liveState.label}
                              </span>
                              <span
                                className="text-[10px] text-zinc-400 mt-0.5 max-w-[170px] truncate"
                                title={item.liveState.detail}
                              >
                                {item.liveState.detail}
                              </span>
                            </div>
                          ) : !isShopOpen || !item.staff.is_available_today ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-zinc-900 text-zinc-400 border border-zinc-700 text-[11px] font-semibold w-fit">
                              <span className="h-2 w-2 rounded-full bg-zinc-500" />
                              {!isShopOpen
                                ? "Shop Closed"
                                : item.staff.checked_out_today
                                  ? "Checked Out"
                                  : "Not Checked In"}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700 text-[11px] font-semibold w-fit">
                              <span className="h-2 w-2 rounded-full bg-emerald-500" />
                              Free / Idle
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {item.pendingCount > 0 ? (
                            <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 font-bold font-mono">
                              {item.pendingCount}
                            </span>
                          ) : (
                            <span className="text-zinc-500 font-mono">0</span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono font-medium text-emerald-400">
                          {item.confirmedCount}
                        </td>
                        <td className="py-3 px-3 font-mono font-medium text-sky-400">
                          {item.completedCount}
                        </td>
                        <td className="py-3 px-3 font-mono text-zinc-300">
                          {item.openSlots} free
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-zinc-100">
                          {formatMoney(item.revenue.toString())}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedStaffFilter(item.staff.id)}
                            className={`h-7 text-[11px] px-2.5 ${
                              selectedStaffFilter === item.staff.id
                                ? "bg-orange-500 text-white border-orange-500"
                                : "border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-white"
                            }`}
                          >
                            {selectedStaffFilter === item.staff.id ? "Filtering" : "Filter Chair"}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ─── Pending Requests: Owner Telemetry vs Barber Action ─── */}
        {pending.length > 0 && (
          <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 border border-amber-500/40 space-y-3 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
                <AlertCircle className="h-4 w-4" />
                <span>
                  {isOwner
                    ? `Incoming Requests Awaiting Barber Action (${pending.length})`
                    : `${pending.length} Incoming Booking Request${pending.length > 1 ? "s" : ""} For Your Chair:`}
                </span>
              </div>
              <Badge variant="outline" className="border-amber-500/40 bg-amber-500/20 text-amber-300 text-[10px]">
                {isOwner ? "Barber Action Required" : "Action Required"}
              </Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {pending.map((appt) => {
                const assignedStaff = activeStaffList.find((s) => s.id === appt.staff_id);
                return (
                  <div
                    key={appt.id}
                    className="p-4 rounded-xl bg-zinc-900/95 border border-zinc-800 flex flex-col justify-between gap-3 shadow-md"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm text-zinc-100">{appt.customer.name}</span>
                        <span className="text-xs font-mono text-orange-400 font-bold">{formatMoney(String(getAppointmentPrice(appt)))}</span>
                      </div>
                      <div className="text-xs text-zinc-300 mt-0.5 font-medium">
                        {getAppointmentTitle(appt)} • {formatTime(appt.start_time)}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-zinc-400 font-mono mt-1 pt-1 border-t border-zinc-800/60">
                        <span>Phone: {appt.customer.phone_number}</span>
                        <span className="text-orange-400 font-medium">Barber: {assignedStaff?.user.name}</span>
                      </div>
                    </div>

                    {/* ONLY BARBER CAN ACCEPT OR DECLINE! Owner is strictly visual telemetry */}
                    {!isOwner ? (
                      <div className="flex items-center gap-2 pt-2 border-t border-zinc-800">
                        <Button
                          size="sm"
                          onClick={() => update(appt, "CONFIRMED")}
                          disabled={mutation.isPending}
                          className="flex-1 h-8 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs gap-1"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Accept Request
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => update(appt, "DECLINED")}
                          disabled={mutation.isPending}
                          className="flex-1 h-8 border-rose-800/60 bg-rose-950/30 text-rose-300 hover:bg-rose-950/60 text-xs gap-1"
                        >
                          <X className="h-3.5 w-3.5" />
                          Decline
                        </Button>
                      </div>
                    ) : (
                      <div className="pt-2 border-t border-zinc-800 text-[11px] text-zinc-400 flex items-center justify-between">
                        <span className="text-amber-400 flex items-center gap-1 font-medium">
                          <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                          Awaiting {assignedStaff?.user.name}&apos;s Acceptance
                        </span>
                        <span className="text-zinc-500 font-mono text-[10px]">Telemetry</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

          {/* Barber Chair Selector: ONLY VISIBLE TO SHOP OWNER (Admin) */}
          {isOwner && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <Button
                variant={selectedStaffFilter === "ALL" ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedStaffFilter("ALL")}
                className={`h-8 text-xs font-bold ${
                  selectedStaffFilter === "ALL"
                    ? "bg-[#FF5722] hover:bg-[#F4511E] text-white"
                    : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                }`}
              >
                All Chairs (Track Everyone)
              </Button>
              {activeStaffList.map((staff) => (
                <Button
                  key={staff.id}
                  variant={selectedStaffFilter === staff.id ? "default" : "outline"}
                  size="sm"
                  onClick={() => setSelectedStaffFilter(staff.id)}
                  className={`h-8 text-xs font-semibold ${
                    selectedStaffFilter === staff.id
                      ? "bg-[#FF5722] hover:bg-[#F4511E] text-white"
                      : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                  }`}
                >
                  <User className="h-3 w-3 mr-1 text-orange-400" />
                  {staff.user.name}
                </Button>
              ))}
            </div>
          )}

        {/* ─── LIVE CHAIR SLOTS & TIMELINE ─── */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Clock className="h-4 w-4 text-orange-400" />
                {isOwner ? `Live Chair Slots & Timelines (${selectedDate})` : `My Chair Availability & Slots (${selectedDate})`}
              </h2>
            </div>

            {/* Slot Legend */}
            <div className="flex items-center gap-3 text-[11px] font-medium flex-wrap">
              <span className="flex items-center gap-1 text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400" /> Available
              </span>
              <span className="flex items-center gap-1 text-amber-300">
                <span className="h-2 w-2 rounded-full bg-amber-400" /> Booked
              </span>
              <span className="flex items-center gap-1 text-sky-300">
                <span className="h-2 w-2 rounded-full bg-sky-400" /> Completed
              </span>
              <span className="flex items-center gap-1 text-zinc-500">
                <span className="h-2 w-2 rounded-full bg-rose-500" /> Past (Unbooked)
              <span className="h-2 w-2 rounded-full bg-zinc-600 ml-1" /> Break
              </span>
            </div>
          </div>

          <div className="space-y-4">
            {staffTimelines.map((timeline) => {
              const isCheckedIn = timeline.staff.is_available_today !== false;
              const bookedCount = timeline.slots.filter((s) => s.status === "booked").length;
              const availableCount = isShopOpen && isCheckedIn
                ? timeline.slots.filter((s) => s.status === "available").length
                : 0;

              return (
                <Card key={timeline.staff.id} className="border-zinc-800 bg-zinc-900/70 overflow-hidden shadow-md">
                  <CardContent className="p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        {timeline.staff.photo_url ? (
                          <img
                            src={timeline.staff.photo_url}
                            alt={timeline.staff.user.name}
                            className="h-8 w-8 rounded-lg object-cover border border-zinc-700 shrink-0"
                          />
                        ) : (
                          <div className="h-8 w-8 rounded-lg bg-gradient-to-tr from-[#FF5722] to-orange-700 flex items-center justify-center font-bold text-white text-xs shrink-0">
                            {timeline.staff.user.name.charAt(0)}
                          </div>
                        )}
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-zinc-100">{timeline.staff.user.name}</span>
                          {!isCheckedIn && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-zinc-400 font-semibold">
                              {timeline.staff.checked_out_today ? "Checked Out" : "Not Checked In"}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 text-xs font-mono">
                        <span className={isCheckedIn ? "text-emerald-400" : "text-zinc-500"}>
                          {availableCount} Open
                        </span>
                        <span className="text-amber-400">{bookedCount} Booked</span>
                      </div>
                    </div>

                    {/* 30-min Slots Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 lg:grid-cols-10 gap-2 pt-2">
                      {timeline.slots.map((slot) => {
                        const appt = slot.appointment;
                        const isOfflineSlot = slot.status === "available" && !isCheckedIn;
                        return (
                          <div
                            key={slot.start_time}
                            className={`p-2 rounded-lg border text-center transition-all flex flex-col justify-center min-h-[52px] ${
                              isOfflineSlot
                                ? "bg-zinc-900/40 border-zinc-800/60 text-zinc-600"
                                : getSlotBadgeStyle(slot)
                            }`}
                            title={
                              appt
                                ? `${appt.customer.name} - ${getAppointmentTitle(appt)} (${formatTime(slot.start_time)})`
                                : isOfflineSlot
                                ? `OFFLINE (${formatTime(slot.start_time)})`
                                : `${slot.status.toUpperCase()} (${formatTime(slot.start_time)})`
                            }
                          >
                            <span className="font-mono text-[11px] font-bold">
                              {formatTime(slot.start_time)}
                            </span>
                            <span className="text-[9px] uppercase tracking-tight font-semibold truncate mt-0.5">
                              {slot.status === "booked"
                                ? (appt?.service.id === WALK_IN_SERVICE.id
                                  ? "Walk-in"
                                  : appt?.service.id === CONSULTATION_SERVICE.id
                                  ? "Consult"
                                  : appt?.customer.name || "Booked")
                                : isOfflineSlot
                                ? "Offline"
                                : slot.status === "available"
                                ? "Open"
                                : slot.status === "completed"
                                ? "Done"
                                : slot.status === "break"
                                ? "Lunch"
                                : "Unbooked"}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>

        {/* ─── Appointment List Details for the Day ─── */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-zinc-100 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-orange-400" />
              {isOwner ? `Shop Appointment Records (${selectedDate})` : `My Booked Appointments (${selectedDate})`}
            </h2>
            <span className="text-xs text-zinc-500 font-mono">
              {appointments.length} {isOwner ? "Total Shop Bookings" : "Appointments for Your Chair"}
            </span>
          </div>

          {appointments.length === 0 ? (
            <Card className="border-zinc-800 bg-zinc-900/40 text-center py-10">
              <CardContent className="space-y-2">
                <CalendarDays className="h-8 w-8 text-zinc-600 mx-auto" />
                <p className="text-sm font-semibold text-zinc-300">
                  No appointments booked for this day.
                </p>
                <p className="text-xs text-zinc-500">
                  {isOwner
                    ? "All chair slots are currently free for customer reservations."
                    : "Your chair is completely open with zero active bookings on this date."}
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {appointments.map((appt) => {
                const assignedStaff = activeStaffList.find((s) => s.id === appt.staff_id);
                return (
                  <Card
                    key={appt.id}
                    className="border-zinc-800 bg-zinc-900/60 backdrop-blur-md overflow-hidden hover:border-zinc-700 transition-colors"
                  >
                    <CardContent className="p-4 sm:p-5">
                      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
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
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="font-bold text-base text-zinc-100">
                                {appt.customer.name}
                              </span>
                              <span className="text-xs font-mono font-bold text-orange-400">
                                {appt.service.id === WALK_IN_SERVICE.id || appt.service.id === CONSULTATION_SERVICE.id
                                  ? "TBD"
                                  : formatMoney(String(getAppointmentPrice(appt)))}
                              </span>
                              {getStatusBadge(appt.status)}
                              {appt.service.id === WALK_IN_SERVICE.id && (
                                <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40 text-[10px] font-bold">
                                  <UserPlus className="h-2.5 w-2.5 mr-0.5" />
                                  Walk-in
                                </Badge>
                              )}
                              {appt.service.id === CONSULTATION_SERVICE.id && (
                                <Badge className="bg-violet-500/20 text-violet-300 border-violet-500/40 text-[10px] font-bold">
                                  <MessageSquare className="h-2.5 w-2.5 mr-0.5" />
                                  Consultation
                                </Badge>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400">
                              <div className="flex items-center gap-1.5">
                                <Scissors className="h-3.5 w-3.5 text-orange-400" />
                                <span className="text-zinc-200">{getAppointmentTitle(appt)} ({getAppointmentDuration(appt)}m)</span>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <Clock className="h-3.5 w-3.5 text-sky-400" />
                                <span className="font-mono text-zinc-200">
                                  {formatTime(appt.start_time)} - {formatTime(appt.end_time)}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <User className="h-3.5 w-3.5 text-emerald-400" />
                                <span>Barber: <strong className="text-zinc-300">{assignedStaff?.user.name ?? "Staff"}</strong></span>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <Phone className="h-3.5 w-3.5 text-zinc-500" />
                                <span className="font-mono">{appt.customer.phone_number}</span>
                              </div>
                            </div>

                            {appt.notes && (
                              <p className="text-xs text-zinc-400 bg-zinc-950/60 p-2.5 rounded-lg border border-zinc-800">
                                💬 <em>{appt.notes}</em>
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Actions: ONLY BARBER can take actions on their chair. Owner is strictly visual telemetry */}
                        <div className="flex flex-wrap items-center gap-2 self-end lg:self-center">
                          {!isOwner ? (
                            <>
                              {appt.status === "PENDING" && (
                                <>
                                  <Button
                                    size="sm"
                                    onClick={() => update(appt, "CONFIRMED")}
                                    disabled={mutation.isPending}
                                    className="h-8 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs gap-1 px-3 shadow-md"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                    Accept
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => update(appt, "DECLINED")}
                                    disabled={mutation.isPending}
                                    className="h-8 border-rose-800/60 bg-rose-950/30 text-rose-300 hover:bg-rose-950/60 text-xs gap-1 px-3"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                    Decline
                                  </Button>
                                </>
                              )}

                              {appt.status === "CONFIRMED" && (
                                <>
                                  <Button
                                    size="sm"
                                    onClick={() => update(appt, "COMPLETED")}
                                    disabled={mutation.isPending}
                                    className="h-8 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs gap-1 px-3 shadow-md"
                                  >
                                    <CheckCheck className="h-3.5 w-3.5" />
                                    Mark Complete
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => update(appt, "CANCELLED")}
                                    disabled={mutation.isPending}
                                    className="h-8 border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700 text-xs gap-1 px-3"
                                  >
                                    <Ban className="h-3.5 w-3.5" />
                                    Cancel
                                  </Button>
                                </>
                              )}

                              {appt.status === "COMPLETED" && (
                                <Badge variant="outline" className="border-sky-500/40 bg-sky-500/10 text-sky-300 text-xs py-1 px-2.5">
                                  Haircut Done & Paid
                                </Badge>
                              )}

                              {(appt.status === "DECLINED" || appt.status === "CANCELLED") && (
                                <Badge variant="outline" className="border-zinc-800 text-zinc-500 text-xs py-1 px-2.5">
                                  {appt.status}
                                </Badge>
                              )}
                            </>
                          ) : (
                            <div className="flex flex-col items-end gap-1.5">
                              {appt.status === "CONFIRMED" ? (
                                <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-xs py-1 px-2.5 font-medium">
                                  Confirmed by Barber
                                </Badge>
                              ) : appt.status === "PENDING" ? (
                                <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs py-1 px-2.5 font-medium animate-pulse">
                                  Awaiting Barber Action
                                </Badge>
                              ) : appt.status === "COMPLETED" ? (
                                <Badge variant="outline" className="border-sky-500/40 bg-sky-500/10 text-sky-300 text-xs py-1 px-2.5 font-mono">
                                  Completed & Paid
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="border-zinc-800 text-zinc-500 text-xs py-1 px-2.5">
                                  {appt.status}
                                </Badge>
                              )}
                              {(appt.status === "PENDING" || appt.status === "CONFIRMED") && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={mutation.isPending}
                                  onClick={() => update(appt, "CANCELLED")}
                                  className="h-7 px-2 text-[11px] text-rose-300 hover:bg-rose-950/40 hover:text-rose-200 gap-1"
                                >
                                  <Ban className="h-3 w-3" />
                                  Force Cancel / No-Show
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {/* ─── Walk-in Busy Mode Modal ─── */}
      {showWalkInModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setShowWalkInModal(false)}
        >
          <div
            className="relative max-w-lg w-full bg-zinc-900 border border-zinc-700/80 rounded-2xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-5 pb-3 border-b border-zinc-800">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="h-10 w-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
                    <UserPlus className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-white">Set Busy — Walk-in Customer</h3>
                    <p className="text-xs text-zinc-400">Block your chair for a walk-in who arrived without the app.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowWalkInModal(false)}
                  className="h-8 w-8 rounded-full bg-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-700 flex items-center justify-center transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-5">
              {walkInError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center gap-2">
                  <AlertCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                  <span>{walkInError}</span>
                </div>
              )}

              {/* Staff Selector */}
              <div>
                <Label className="text-xs text-zinc-300 block mb-1.5">Barber Chair</Label>
                {currentUser?.role === "STAFF" ? (
                  <div className="p-3 rounded-xl bg-zinc-800/80 border border-zinc-700 text-sm text-zinc-200 font-medium">
                    {currentStaffProfile?.user.name || currentUser.name}
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {activeStaffList.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setWalkInStaffId(s.id)}
                        className={`p-2.5 rounded-xl border text-xs font-semibold text-center transition-all ${
                          walkInStaffId === s.id
                            ? "bg-amber-500/20 border-amber-500 text-amber-200 ring-1 ring-amber-500/50"
                            : "bg-zinc-800/60 border-zinc-700 text-zinc-300 hover:bg-zinc-800 hover:border-zinc-600"
                        }`}
                      >
                        {s.user.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Walk-in Customer Name */}
              <div>
                <Label className="text-xs text-zinc-300 block mb-1.5">Customer Name (optional)</Label>
                <Input
                  type="text"
                  value={walkInCustomerName}
                  onChange={(e) => setWalkInCustomerName(e.target.value)}
                  placeholder='e.g. "John" or leave blank for "Walk-in Customer"'
                  className="bg-zinc-950 border-zinc-800 text-zinc-100 text-sm"
                />
              </div>

              {/* Duration Presets */}
              <div>
                <Label className="text-xs text-zinc-300 block mb-1.5 flex items-center gap-1.5">
                  <Timer className="h-3.5 w-3.5 text-amber-400" />
                  Busy Duration
                </Label>
                <div className="grid grid-cols-5 gap-2 mb-2">
                  {[15, 30, 45, 60, 90].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => {
                        setWalkInDuration(mins);
                        setWalkInCustomDuration("");
                      }}
                      className={`p-2 rounded-xl border text-xs font-bold text-center transition-all ${
                        walkInDuration === mins && !walkInCustomDuration
                          ? "bg-amber-500/20 border-amber-500 text-amber-200 ring-1 ring-amber-500/50 shadow-md"
                          : "bg-zinc-800/60 border-zinc-700 text-zinc-300 hover:bg-zinc-800 hover:border-zinc-600"
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-zinc-500">Custom:</span>
                  <Input
                    type="number"
                    min={5}
                    max={240}
                    value={walkInCustomDuration}
                    onChange={(e) => {
                      setWalkInCustomDuration(e.target.value);
                      if (e.target.value) setWalkInDuration(Number(e.target.value));
                    }}
                    placeholder="e.g. 75"
                    className="w-32 px-3 bg-zinc-950 border-zinc-800 text-zinc-100 text-xs font-mono"
                  />
                  <span className="text-[11px] text-zinc-500">minutes</span>
                </div>
              </div>

              {/* Notes */}
              <div>
                <Label className="text-xs text-zinc-300 block mb-1.5">Notes (optional)</Label>
                <Input
                  type="text"
                  value={walkInNotes}
                  onChange={(e) => setWalkInNotes(e.target.value)}
                  placeholder="e.g. Beard trim + mid fade"
                  className="bg-zinc-950 border-zinc-800 text-zinc-100 text-sm"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-5 pt-0 flex items-center justify-between">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowWalkInModal(false)}
                className="text-xs text-zinc-400"
              >
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  if (!walkInStaffId) {
                    setWalkInError("Please select a barber.");
                    return;
                  }
                  const finalDuration = walkInCustomDuration ? Number(walkInCustomDuration) : walkInDuration;
                  if (!finalDuration || finalDuration < 5) {
                    setWalkInError("Duration must be at least 5 minutes.");
                    return;
                  }
                  setWalkInSubmitting(true);
                  setWalkInError(null);
                  try {
                    await api.setManualBusy({
                      staff_id: walkInStaffId,
                      duration_minutes: finalDuration,
                      customer_name: walkInCustomerName.trim() || undefined,
                      notes: walkInNotes.trim() || undefined,
                    });
                    queryClient.invalidateQueries({ queryKey: ["daily-schedule"] });
                    setShowWalkInModal(false);
                  } catch (err: unknown) {
                    const msg = err instanceof Error ? err.message : "Failed to set busy.";
                    setWalkInError(msg);
                  } finally {
                    setWalkInSubmitting(false);
                  }
                }}
                disabled={walkInSubmitting || !walkInStaffId}
                className="bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs px-6 h-10 shadow-lg shadow-amber-500/25 gap-1.5"
              >
                {walkInSubmitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Setting...
                  </>
                ) : (
                  <>
                    <UserPlus className="h-3.5 w-3.5" />
                    Set Busy for {walkInCustomDuration ? Number(walkInCustomDuration) : walkInDuration}m
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* ─── Admin: Manage Barbers Modal ─── */}
      {showManageBarbers && isOwner && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => {
            closeCamera();
            setShowManageBarbers(false);
          }}
        >
          <div
            className="relative max-w-2xl w-full max-h-[90vh] overflow-y-auto bg-zinc-900 border border-zinc-700/80 rounded-2xl shadow-2xl animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-5 pb-3 border-b border-zinc-800 flex items-center justify-between sticky top-0 bg-zinc-900 z-10">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-xl bg-orange-500/20 border border-orange-500/40 flex items-center justify-center text-orange-400">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Manage Barbers</h3>
                  <p className="text-xs text-zinc-400">
                    Add or remove barbers. New barbers will set up their own 4-digit PIN on first login.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
            closeCamera();
            setShowManageBarbers(false);
          }}
                className="h-8 w-8 rounded-full bg-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-700 flex items-center justify-center transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-6">
              {barberError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center gap-2">
                  <AlertCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                  <span>{barberError}</span>
                </div>
              )}

              {/* Add Barber Form */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newBarberName.trim() || !newBarberPhone.trim()) {
                    setBarberError("Name and Indian mobile number are required.");
                    return;
                  }
                  setBarberSaving(true);
                  setBarberError(null);
                  try {
                    const created = await api.createStaff({
                      name: newBarberName.trim(),
                      phone_number: newBarberPhone.trim(),
                      email: newBarberEmail.trim() || undefined,
                      bio: newBarberBio.trim() || undefined,
                      photo_url: newBarberPhoto,
                    });
                    if (created.invite_code) {
                      setIssuedBarberInvite({ name: created.user.name, code: created.invite_code });
                    }
                    setNewBarberName("");
                    setNewBarberPhone("");
                    setNewBarberEmail("");
                    setNewBarberBio("");
                    setNewBarberPhoto(null);
                    await queryClient.invalidateQueries({ queryKey: ["staff"] });
                    await queryClient.invalidateQueries({ queryKey: ["daily-schedule"] });
                    await queryClient.invalidateQueries({ queryKey: ["server-timelines"] });
                  } catch (err) {
                    setBarberError(err instanceof Error ? err.message : "Failed to add barber.");
                  } finally {
                    setBarberSaving(false);
                  }
                }}
                className="p-4 rounded-xl bg-zinc-950/60 border border-zinc-800 space-y-4"
              >
                <h4 className="text-xs font-bold uppercase tracking-wider text-orange-400">
                  + Add New Barber
                </h4>

                {issuedBarberInvite && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200 flex items-center justify-between gap-2">
                    <span>
                      One-time PIN invite code for <strong>{issuedBarberInvite.name}</strong>:{" "}
                      <code className="ml-1 rounded bg-zinc-950 px-2 py-0.5 font-mono text-sm font-bold text-amber-300">
                        {issuedBarberInvite.code}
                      </code>{" "}
                      (expires in 24h)
                    </span>
                    <button
                      type="button"
                      onClick={() => setIssuedBarberInvite(null)}
                      className="text-amber-300/70 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs text-zinc-300 block mb-1.5">Full Name *</Label>
                    <Input
                      type="text"
                      value={newBarberName}
                      onChange={(e) => setNewBarberName(e.target.value)}
                      placeholder="e.g. Rahul Sharma"
                      className="bg-zinc-900 border-zinc-800 text-zinc-100 text-sm"
                      required
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-zinc-300 block mb-1.5">Mobile Number *</Label>
                    <Input
                      type="tel"
                      value={newBarberPhone}
                      onChange={(e) => setNewBarberPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="bg-zinc-900 border-zinc-800 text-zinc-100 text-sm"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                  <div>
                    <Label className="text-xs text-zinc-300 block mb-1.5">Google Email (optional, for Google Sign-In)</Label>
                    <Input
                      type="email"
                      value={newBarberEmail}
                      onChange={(e) => setNewBarberEmail(e.target.value)}
                      placeholder="barber@gmail.com"
                      className="bg-zinc-900 border-zinc-800 text-zinc-100 text-sm"
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-zinc-300 block mb-1.5">Short Bio (optional)</Label>
                    <Input
                      type="text"
                      value={newBarberBio}
                      onChange={(e) => setNewBarberBio(e.target.value)}
                      placeholder="e.g. Skin fades & beard styling"
                      className="bg-zinc-900 border-zinc-800 text-zinc-100 text-sm"
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-zinc-300 block mb-1.5">Barber Photo (optional)</Label>
                    <div className="flex items-center gap-3">
                      {newBarberPhoto ? (
                        <img
                          src={newBarberPhoto}
                          alt="Preview"
                          className="h-11 w-11 rounded-xl object-cover border border-zinc-700 shrink-0"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={openCamera}
                          title="Click to take photo with camera"
                          className="h-11 w-11 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-dashed border-zinc-700 hover:border-orange-500/60 flex items-center justify-center text-zinc-400 hover:text-orange-400 shrink-0 transition-colors"
                        >
                          <Camera className="h-4 w-4" />
                        </button>
                      )}
                      <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 border border-zinc-700 transition-colors">
                        <Camera className="h-3.5 w-3.5 text-orange-400" />
                        <span>{newBarberPhoto ? "Change Photo" : "Upload Photo"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () => {
                              const img = new window.Image();
                              img.onload = () => {
                                const size = 256;
                                const canvas = document.createElement("canvas");
                                canvas.width = size;
                                canvas.height = size;
                                const ctx = canvas.getContext("2d");
                                if (!ctx) return;
                                const minSide = Math.min(img.width, img.height);
                                const sx = (img.width - minSide) / 2;
                                const sy = (img.height - minSide) / 2;
                                ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
                                setNewBarberPhoto(canvas.toDataURL("image/jpeg", 0.82));
                              };
                              img.src = reader.result as string;
                            };
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                      {newBarberPhoto && (
                        <button
                          type="button"
                          onClick={() => setNewBarberPhoto(null)}
                          className="text-xs text-zinc-400 hover:text-rose-400"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {cameraOpen && (
                  <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-3">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full max-h-56 rounded-lg object-cover bg-black"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={closeCamera}
                        className="text-xs text-zinc-400"
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={capturePhoto}
                        className="bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold gap-1.5"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Capture Photo
                      </Button>
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={barberSaving}
                    className="bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold text-xs px-5 h-9 gap-1.5"
                  >
                    {barberSaving ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Adding...
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3.5 w-3.5" />
                        Add Barber
                      </>
                    )}
                  </Button>
                </div>
              </form>

              {/* Active Barbers List */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Active Barbers ({activeStaffList.length})
                </h4>
                <div className="space-y-2">
                  {activeStaffList.map((barber) => (
                    <div
                      key={barber.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-zinc-950/50 border border-zinc-800"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {barber.photo_url ? (
                          <img
                            src={barber.photo_url}
                            alt={barber.user.name}
                            className="h-10 w-10 rounded-xl object-cover border border-zinc-700 shrink-0"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-[#FF5722] to-orange-700 flex items-center justify-center font-bold text-white text-sm shrink-0">
                            {barber.user.name.charAt(0)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-zinc-100 truncate">{barber.user.name}</p>
                          <p className="text-xs font-mono text-zinc-400">{barber.user.phone_number}</p>
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={barberRemovingId === barber.id}
                        onClick={async () => {
                          setBarberRemovingId(barber.id);
                          setBarberError(null);
                          try {
                            await api.deleteStaff(barber.id);
                            await queryClient.invalidateQueries({ queryKey: ["staff"] });
                            await queryClient.invalidateQueries({ queryKey: ["daily-schedule"] });
                          } catch (err) {
                            setBarberError(err instanceof Error ? err.message : "Failed to remove barber.");
                          } finally {
                            setBarberRemovingId(null);
                          }
                        }}
                        className="h-8 text-xs border-rose-900/50 bg-rose-950/20 text-rose-300 hover:bg-rose-950/40 hover:text-rose-200 gap-1 shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {barberRemovingId === barber.id ? "Removing..." : "Remove"}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* ─── Admin: Printable Shop QR Code Modal ─── */}
      {showQrModal && isOwner && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200 print:bg-white print:p-0"
          onClick={() => setShowQrModal(false)}
        >
          <style>{`@media print { body * { visibility: hidden; } #qr-poster-card, #qr-poster-card * { visibility: visible; } #qr-poster-card { position: fixed; inset: 0; margin: auto; box-shadow: none !important; border: none !important; } }`}</style>
          <div
            className="relative max-w-md w-full bg-zinc-900 border border-zinc-700/80 rounded-2xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 print:border-0 print:shadow-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 pb-3 border-b border-zinc-800 flex items-center justify-between print:hidden">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-orange-500/20 border border-orange-500/40 flex items-center justify-center text-orange-400">
                  <QrCode className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Front-Desk QR Code</h3>
                  <p className="text-xs text-zinc-400">Print and place at your shop counter for walk-ins.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="h-8 w-8 rounded-full bg-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-700 flex items-center justify-center transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="print:hidden">
                <Label className="text-xs text-zinc-300 block mb-1.5">Booking Link</Label>
                <Input
                  type="url"
                  value={qrBookingUrl}
                  onChange={(e) => setQrBookingUrl(e.target.value)}
                  placeholder="https://yourbarbershop.vercel.app"
                  className="bg-zinc-950 border-zinc-800 text-zinc-100 text-xs font-mono"
                />
              </div>

              {/* Printable White Poster Card */}
              <div
                id="qr-poster-card"
                className="rounded-2xl bg-white text-zinc-950 p-6 text-center space-y-3 border border-zinc-200 shadow-inner"
              >
                <div className="text-xl font-black tracking-tight uppercase">
                  BARBER<span className="text-[#FF5722]">SHOP</span>
                </div>
                <p className="text-xs font-semibold text-zinc-600 uppercase tracking-widest">
                  Scan to Book Your Haircut
                </p>
                <div className="mx-auto w-56 h-56 rounded-xl border border-zinc-200 p-2 bg-white flex items-center justify-center">
                  {qrBookingUrl ? (
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=8&data=${encodeURIComponent(qrBookingUrl)}`}
                      alt="Shop booking QR code"
                      className="w-full h-full object-contain"
                    />
                  ) : null}
                </div>
                <p className="text-[11px] font-mono text-zinc-500 break-all">{qrBookingUrl}</p>
                <p className="text-xs text-zinc-600">
                  Pick your style, barber &amp; time slot in 30 seconds.
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 print:hidden">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (typeof navigator !== "undefined" && qrBookingUrl) {
                      void navigator.clipboard.writeText(qrBookingUrl);
                      setQrCopied(true);
                      setTimeout(() => setQrCopied(false), 2000);
                    }
                  }}
                  className="flex-1 h-9 text-xs border-zinc-700 bg-zinc-950 text-zinc-200 hover:bg-zinc-800 gap-1.5"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {qrCopied ? "Copied!" : "Copy Link"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => window.print()}
                  className="flex-1 h-9 text-xs bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold gap-1.5"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print Poster
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

