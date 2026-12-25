"use client";

import { useEffect, useRef, useState } from "react";
import { api, setAuthenticatedSession, type AuthUser } from "@/lib/api";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: Record<string, unknown>,
          ) => void;
        };
      };
    };
  }
}

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
const GIS_SCRIPT_ID = "google-identity-services-script";

export interface GoogleSignInButtonProps {
  onSuccess?: (user: AuthUser) => void;
  onError?: (message: string) => void;
  text?: "signin_with" | "signup_with" | "continue_with";
}

export function GoogleSignInButton({
  onSuccess,
  onError,
  text = "continue_with",
}: GoogleSignInButtonProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);

  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
    onErrorRef.current = onError;
  }, [onSuccess, onError]);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || typeof window === "undefined") return;

    const initButton = () => {
      if (!window.google?.accounts?.id || !containerRef.current) return;
      containerRef.current.innerHTML = "";
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async (response) => {
          if (!response.credential) {
            onErrorRef.current?.("Google did not return a sign-in token.");
            return;
          }
          setLoading(true);
          try {
            const session = await api.googleLogin(response.credential);
            setAuthenticatedSession(session.user, session.access_token);
            onSuccessRef.current?.(session.user);
          } catch (err) {
            onErrorRef.current?.(
              err instanceof Error ? err.message : "Google Sign-In failed.",
            );
          } finally {
            setLoading(false);
          }
        },
      });
      window.google.accounts.id.renderButton(containerRef.current, {
        theme: "filled_black",
        size: "large",
        shape: "rectangular",
        text,
        width: 320,
      });
      setReady(true);
    };

    if (window.google?.accounts?.id) {
      initButton();
      return;
    }

    let script = document.getElementById(GIS_SCRIPT_ID) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = GIS_SCRIPT_ID;
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", initButton);
    return () => {
      script?.removeEventListener("load", initButton);
    };
  }, [text]);

  if (!GOOGLE_CLIENT_ID) {
    return (
      <div className="rounded-lg border border-dashed border-zinc-700 bg-zinc-950/60 px-3 py-2.5 text-center text-[11px] text-zinc-400">
        Google Sign-In is ready — add <code className="text-orange-400">NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> to enable the button.
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        ref={containerRef}
        className={`flex min-h-[44px] w-full items-center justify-center ${loading ? "pointer-events-none opacity-60" : ""}`}
      />
      {!ready && (
        <span className="text-[11px] text-zinc-500">Loading Google Sign-In…</span>
      )}
      {loading && (
        <span className="text-[11px] text-orange-300">Signing in with Google…</span>
      )}
    </div>
  );
}
