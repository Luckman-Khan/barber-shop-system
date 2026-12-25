"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type Period = "AM" | "PM";

function parseHHMM(value: string): { hour12: number; minute: number; period: Period } | null {
  if (!value || !/^\d{1,2}:\d{2}$/.test(value)) return null;
  const [hStr, mStr] = value.split(":");
  const h24 = Number(hStr);
  const minute = Number(mStr);
  if (Number.isNaN(h24) || Number.isNaN(minute) || h24 < 0 || h24 > 23 || minute < 0 || minute > 59) {
    return null;
  }
  const period: Period = h24 >= 12 ? "PM" : "AM";
  const hour12 = h24 % 12 || 12;
  return { hour12, minute, period };
}

function toHHMM(hour12: number, minute: number, period: Period): string {
  let h24 = hour12 % 12;
  if (period === "PM") h24 += 12;
  return `${String(h24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export interface TimePicker12hProps {
  value: string;
  onChange: (value: string) => void;
  allowEmpty?: boolean;
  compact?: boolean;
  className?: string;
}

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

export function TimePicker12h({
  value,
  onChange,
  allowEmpty = false,
  compact = false,
  className,
}: TimePicker12hProps) {
  const parsed = parseHHMM(value);
  const [draftPeriod, setDraftPeriod] = React.useState<Period>("PM");

  const hour12 = parsed?.hour12 ?? "";
  const minute = parsed?.minute ?? "";
  const period: Period = parsed?.period ?? draftPeriod;

  const selectClass = cn(
    "rounded-lg border border-zinc-700 bg-zinc-950 text-zinc-100 outline-none focus:border-orange-500 transition-colors cursor-pointer",
    compact ? "h-8 px-1.5 text-xs" : "h-10 px-2.5 text-sm",
  );

  const handleHourChange = (raw: string) => {
    if (raw === "") {
      onChange("");
      return;
    }
    const nextHour = Number(raw);
    const nextMinute = parsed?.minute ?? 0;
    onChange(toHHMM(nextHour, nextMinute, period));
  };

  const handleMinuteChange = (raw: string) => {
    if (raw === "") {
      onChange("");
      return;
    }
    const nextMinute = Number(raw);
    const nextHour = parsed?.hour12 ?? 9;
    onChange(toHHMM(nextHour, nextMinute, period));
  };

  const handlePeriodChange = (nextPeriod: Period) => {
    setDraftPeriod(nextPeriod);
    if (parsed) {
      onChange(toHHMM(parsed.hour12, parsed.minute, nextPeriod));
    }
  };

  return (
    <div className={cn("inline-flex items-center gap-1", className)}>
      <select
        aria-label="Hour"
        value={hour12}
        onChange={(e) => handleHourChange(e.target.value)}
        className={selectClass}
      >
        {allowEmpty && <option value="">HH</option>}
        {HOURS.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>

      <span className="text-zinc-500 font-semibold">:</span>

      <select
        aria-label="Minute"
        value={minute}
        onChange={(e) => handleMinuteChange(e.target.value)}
        className={selectClass}
      >
        {allowEmpty && <option value="">MM</option>}
        {MINUTES.map((m) => (
          <option key={m} value={m}>
            {String(m).padStart(2, "0")}
          </option>
        ))}
      </select>

      <select
        aria-label="AM or PM"
        value={period}
        onChange={(e) => handlePeriodChange(e.target.value as Period)}
        className={cn(selectClass, "font-semibold")}
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
}
