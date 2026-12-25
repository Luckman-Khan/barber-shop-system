"use client";

import { cn } from "@/lib/utils";

export interface BarberAvatarProps {
  src?: string | null;
  alt: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES = {
  sm: "h-8 w-8 rounded-full",
  md: "h-10 w-10 rounded-full",
  lg: "h-12 w-12 rounded-full",
} as const;

export function BarberAvatar({
  src,
  alt,
  size = "md",
  className,
}: BarberAvatarProps) {
  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        className={cn(
          SIZE_CLASSES[size],
          "object-cover border border-zinc-700 bg-zinc-800 shrink-0",
          className,
        )}
      />
    );
  }

  // Classic default profile silhouette (WhatsApp / Facebook style)
  return (
    <div
      role="img"
      aria-label={`${alt} default profile picture`}
      className={cn(
        SIZE_CLASSES[size],
        "relative overflow-hidden bg-zinc-600/80 border border-zinc-500/50 flex items-end justify-center shrink-0",
        className,
      )}
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className="w-full h-full text-zinc-200/90"
        aria-hidden="true"
      >
        <circle cx="32" cy="24" r="11.5" fill="currentColor" />
        <path
          d="M11 58c0-11.5 9.4-20.5 21-20.5S53 46.5 53 58v6H11v-6Z"
          fill="currentColor"
        />
      </svg>
    </div>
  );
}
