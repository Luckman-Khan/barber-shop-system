"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";
const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

type ServerEvent = {
  type: "booking_created" | "booking_updated" | "shop_status_changed" | "staff_updated";
  staff_id?: string;
  appointment_id?: string;
  ts?: string;
};

export function useServerEvents() {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (USE_MOCKS || typeof window === "undefined" || typeof EventSource === "undefined") {
      return;
    }

    const source = new EventSource(`${API_URL}/events/stream`);

    source.onmessage = (message) => {
      try {
        const event = JSON.parse(message.data) as ServerEvent;
        switch (event.type) {
          case "booking_created":
          case "booking_updated":
            void queryClient.invalidateQueries({ queryKey: ["daily-schedule"] });
            void queryClient.invalidateQueries({ queryKey: ["server-timelines"] });
            void queryClient.invalidateQueries({ queryKey: ["availability"] });
            window.dispatchEvent(new CustomEvent("barber_data_updated"));
            break;
          case "shop_status_changed":
            void queryClient.invalidateQueries({ queryKey: ["settings"] });
            void queryClient.invalidateQueries({ queryKey: ["availability"] });
            void queryClient.invalidateQueries({ queryKey: ["server-timelines"] });
            break;
          case "staff_updated":
            void queryClient.invalidateQueries({ queryKey: ["staff"] });
            void queryClient.invalidateQueries({ queryKey: ["availability"] });
            void queryClient.invalidateQueries({ queryKey: ["server-timelines"] });
            break;
        }
      } catch {
        /* ignore malformed keepalive payload */
      }
    };

    return () => {
      source.close();
    };
  }, [queryClient]);
}
