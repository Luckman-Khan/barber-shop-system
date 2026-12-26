"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { registerPushServiceWorker } from "@/lib/push";
import { useServerEvents } from "@/lib/use-server-events";

function ServerEventsBridge() {
  useServerEvents();
  useEffect(() => {
    void registerPushServiceWorker();
  }, []);
  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ServerEventsBridge />
      {children}
    </QueryClientProvider>
  );
}
