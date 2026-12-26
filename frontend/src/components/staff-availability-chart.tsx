"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Clock,
  User,
  Sparkles,
  ArrowRight,
  CalendarDays,
} from "lucide-react";
import {
  api,
  CONSULTATION_SERVICE,
  formatTime,
  getAuthUser,
  getAvailableDateOptions,
  logoutUser,
  Staff,
  StaffTimeline,
  TimelineSlot,
  type AuthUser,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type StaffAvailabilityChartProps = {
  onSelectSlot?: (staffId: string, slotStartTime: string, date: string) => void;
  selectedStaffId?: string;
  selectedDate?: string;
};

export function StaffAvailabilityChart({
  onSelectSlot,
  selectedStaffId,
  selectedDate: initialSelectedDate,
}: StaffAvailabilityChartProps) {
  const router = useRouter();
  const dateOptions = getAvailableDateOptions();
  const [activeDate, setActiveDate] = useState<string>(
    () => initialSelectedDate || dateOptions[0].date
  );
  const [filterStaffId, setFilterStaffId] = useState<string>(selectedStaffId || "ALL");
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [staffMembers, setStaffMembers] = useState<Staff[]>([]);

  useEffect(() => {
    const syncAuth = () => setAuthUser(getAuthUser());
    syncAuth();
    window.addEventListener("barber_auth_updated", syncAuth);
    return () => window.removeEventListener("barber_auth_updated", syncAuth);
  }, []);
  const [timelines, setTimelines] = useState<StaffTimeline[]>([]);
  const [selectedSlotInfo, setSelectedSlotInfo] = useState<{
    staff: Staff;
    slot: TimelineSlot;
  } | null>(null);

  const loadTimelines = useCallback(async () => {
    try {
      const liveStaff = await api.staff();
      setStaffMembers(liveStaff);
      const liveTimelines = await Promise.all(
        liveStaff.map(async (staff) => {
          const openSlots = await api.availability(staff.id, CONSULTATION_SERVICE.id, activeDate);
          return {
            staff,
            date: activeDate,
            slots: openSlots.map((s) => ({
              start_time: s.start_time,
              end_time: s.end_time,
              status: "available" as const,
            })),
          };
        }),
      );
      setTimelines(liveTimelines);
    } catch {
      setTimelines([]);
    }
  }, [activeDate]);

  useEffect(() => {
    void loadTimelines();
    const handleDataUpdate = () => {
      void loadTimelines();
    };

    window.addEventListener("barber_data_updated", handleDataUpdate);
    const interval = setInterval(() => void loadTimelines(), 30000);

    return () => {
      window.removeEventListener("barber_data_updated", handleDataUpdate);
      clearInterval(interval);
    };
  }, [loadTimelines]);

  const displayedTimelines =
    filterStaffId === "ALL"
      ? timelines
      : timelines.filter((t) => t.staff.id === filterStaffId);

  const handleSlotClick = (staff: Staff, slot: TimelineSlot) => {
    if (slot.status !== "available") return;

    if (onSelectSlot) {
      onSelectSlot(staff.id, slot.start_time, activeDate);
    } else {
      setSelectedSlotInfo({ staff, slot });
    }
  };

  const handleProceedBooking = () => {
    if (!selectedSlotInfo) return;
    const params = new URLSearchParams({
      staff: selectedSlotInfo.staff.id,
      date: activeDate,
      time: selectedSlotInfo.slot.start_time,
    });
    router.push(`/?${params.toString()}`);
  };

  const getSlotStyle = (status: TimelineSlot["status"]) => {
    switch (status) {
      case "available":
        return "bg-emerald-950/70 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500 hover:text-zinc-950 hover:border-emerald-400 hover:shadow-lg hover:shadow-emerald-500/25 hover:scale-[1.03] cursor-pointer";
      case "booked":
        return "bg-rose-950/40 border-rose-800/40 text-rose-300 cursor-not-allowed opacity-80";
      case "completed":
        return "bg-amber-950/30 border-amber-800/40 text-amber-300 cursor-not-allowed opacity-75";
      case "break":
        return "bg-zinc-800/40 border-zinc-700/40 text-zinc-400 cursor-not-allowed opacity-60";
      case "past":
        return "bg-zinc-900/30 border-zinc-800/50 text-zinc-600 cursor-not-allowed opacity-40";
      default:
        return "bg-zinc-900 border-zinc-800 text-zinc-400";
    }
  };

  const getSlotStatusLabel = (slot: TimelineSlot) => {
    switch (slot.status) {
      case "available":
        return "Free (Click to Book)";
      case "booked":
        return "Booked / Occupied";
      case "completed":
        return "Completed Earlier";
      case "break":
        return "Lunch / Break";
      case "past":
        return "Past Time";
      default:
        return slot.status;
    }
  };

  if (authUser?.role === "STAFF" || authUser?.role === "ADMIN") {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <Card className="border-zinc-800 bg-zinc-900/90 text-center p-6 shadow-2xl space-y-4">
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-white">Booking Schedule Restricted</h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              You are signed in as <strong className="text-zinc-200">{authUser.name}</strong> ({authUser.role}). Log out first to view or book customer slots.
            </p>
          </div>
          <div className="space-y-2.5 pt-2">
            <Button
              onClick={() => router.push("/dashboard")}
              className="w-full bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold text-xs h-10"
            >
              Go to Dashboard
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                logoutUser();
                setAuthUser(null);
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
    <div className="space-y-6">
      {/* Header & Description */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-6 w-6 text-orange-400" />
            <h2 className="text-2xl font-bold tracking-tight text-white">
              Staff Availability & Schedule
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            Visual real-time availability chart for the next 6 days. Click any green slot to book directly.
          </p>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[11px] bg-zinc-900/80 p-2 rounded-lg border border-zinc-800">
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-emerald-500 shadow-xs shadow-emerald-500/50" />
            <span className="text-zinc-300 font-medium">Available (Free)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-rose-500/80" />
            <span className="text-zinc-400">Booked</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-zinc-700" />
            <span className="text-zinc-400">Break</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-zinc-900 border border-zinc-800" />
            <span className="text-zinc-500">Past</span>
          </div>
        </div>
      </div>

      {/* Date Selector (6-Day Horizon Limit) */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-orange-400" />
            Select Date (Next 6 Days Only)
          </span>
          <span className="text-[11px] text-orange-400/90 font-medium">
            Timezone: IST (UTC+5:30)
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
          {dateOptions.map((opt) => {
            const isSelected = activeDate === opt.date;
            return (
              <button
                key={opt.date}
                type="button"
                onClick={() => {
                  setActiveDate(opt.date);
                  setSelectedSlotInfo(null);
                }}
                className={`p-3 rounded-xl border text-left transition-all duration-150 relative ${
                  isSelected
                    ? "bg-orange-500/15 border-orange-500 text-orange-200 shadow-md shadow-orange-500/10 ring-1 ring-orange-500/40"
                    : "bg-zinc-900/60 border-zinc-800 text-zinc-300 hover:bg-zinc-800/80 hover:border-zinc-700"
                }`}
              >
                <div className="text-[11px] font-semibold text-zinc-400 flex items-center justify-between">
                  <span>{opt.dayName}</span>
                  {opt.isToday && (
                    <span className="text-[9px] bg-orange-500/20 text-orange-400 px-1 rounded uppercase font-bold">
                      Today
                    </span>
                  )}
                </div>
                <div className="mt-1 font-mono text-xs sm:text-sm font-semibold tracking-tight text-zinc-100">
                  {opt.label.split("(")[0].trim()}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Staff Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <Button
          variant={filterStaffId === "ALL" ? "default" : "outline"}
          size="sm"
          onClick={() => setFilterStaffId("ALL")}
          className={`h-8 text-xs ${
            filterStaffId === "ALL"
              ? "bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold"
              : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
          }`}
        >
          All Barbers ({timelines.length})
        </Button>
        {staffMembers.map((staff) => (
          <Button
            key={staff.id}
            variant={filterStaffId === staff.id ? "default" : "outline"}
            size="sm"
            onClick={() => setFilterStaffId(staff.id)}
            className={`h-8 text-xs ${
              filterStaffId === staff.id
                ? "bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold"
                : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
            }`}
          >
            <User className="h-3 w-3 mr-1 text-orange-400" />
            {staff.user.name}
          </Button>
        ))}
      </div>

      {/* Visual Timelines Grid */}
      <div className="space-y-4">
        {displayedTimelines.map((timeline) => {
          const availableCount = timeline.slots.filter((s) => s.status === "available").length;
          const bookedCount = timeline.slots.filter(
            (s) => s.status === "booked" || s.status === "completed"
          ).length;

          return (
            <Card key={timeline.staff.id} className="border-zinc-800 bg-zinc-900/50 backdrop-blur-xs">
              <CardHeader className="pb-3 pt-4 px-4 sm:px-6">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-gradient-to-tr from-[#FF5722] to-amber-600 flex items-center justify-center font-bold text-white shadow-md">
                      {timeline.staff.user.name.charAt(0)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <CardTitle className="text-base text-zinc-100 font-bold">
                          {timeline.staff.user.name}
                        </CardTitle>
                        <Badge variant="outline" className="border-zinc-700 text-zinc-300 text-[10px]">
                          Staff Barber
                        </Badge>
                      </div>
                      <CardDescription className="text-xs text-zinc-400 line-clamp-1">
                        {timeline.staff.bio}
                      </CardDescription>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-semibold">
                      {availableCount} Slots Free
                    </span>
                    <span className="px-2.5 py-1 rounded-md bg-rose-500/10 border border-rose-500/20 text-rose-300">
                      {bookedCount} Booked
                    </span>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="px-4 sm:px-6 pb-4">
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
                  {timeline.slots.map((slot, index) => {
                    const style = getSlotStyle(slot.status);
                    const isSelected =
                      selectedSlotInfo?.staff.id === timeline.staff.id &&
                      selectedSlotInfo?.slot.start_time === slot.start_time;

                    return (
                      <button
                        key={index}
                        type="button"
                        onClick={() => handleSlotClick(timeline.staff, slot)}
                        disabled={slot.status !== "available"}
                        className={`p-2.5 rounded-lg border text-center transition-all text-xs font-mono font-medium flex flex-col items-center justify-center gap-1 ${style} ${
                          isSelected ? "ring-2 ring-orange-500 bg-orange-500 text-white font-bold" : ""
                        }`}
                        title={`${formatTime(slot.start_time)} - ${getSlotStatusLabel(slot)}`}
                      >
                        <div className="flex items-center gap-1">
                          <Clock className="h-3 w-3 opacity-70" />
                          <span>{formatTime(slot.start_time)}</span>
                        </div>
                        <span className="text-[10px] tracking-tight opacity-90 capitalize">
                          {slot.status === "available" ? "Free" : slot.status}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Selected Slot Call to Action Drawer/Banner */}
      {selectedSlotInfo && !onSelectSlot && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-xl animate-in slide-in-from-bottom-5 duration-200">
          <div className="p-4 rounded-2xl bg-zinc-900 border-2 border-orange-500/80 shadow-2xl shadow-orange-500/20 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-xl bg-[#FF5722] text-white flex items-center justify-center font-bold">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs text-orange-400 font-semibold uppercase tracking-wider">
                  Selected Slot
                </div>
                <div className="text-sm font-bold text-zinc-100">
                  {selectedSlotInfo.staff.user.name} • {formatTime(selectedSlotInfo.slot.start_time)} on {activeDate}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedSlotInfo(null)}
                className="h-9 text-xs border-zinc-700 bg-zinc-800 text-zinc-300"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleProceedBooking}
                className="h-9 text-xs gap-1.5 bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold shadow-md shadow-orange-500/25 flex-1 sm:flex-initial"
              >
                Proceed to Book
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
