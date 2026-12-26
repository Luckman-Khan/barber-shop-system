"use client";

import { playNotificationChime, sendBrowserNotification } from "@/lib/api";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";
const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

function getActiveBearerToken(): string | null {
  if (typeof window === "undefined") return null;
  const adminToken = window.sessionStorage.getItem("barber_admin_token");
  if (adminToken && !adminToken.startsWith("mock_jwt_token_")) return adminToken;
  const custToken = window.sessionStorage.getItem("barber_customer_token");
  if (custToken && !custToken.startsWith("mock_jwt_token_")) return custToken;
  return null;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export type PushPermissionState = NotificationPermission | "unsupported";

export function getBrowserNotificationPermission(): PushPermissionState {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

export async function registerPushServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    return null;
  }
}

export type SubscribeResult = {
  permission: PushPermissionState;
  subscribed: boolean;
  vapidConfigured: boolean;
  endpoint?: string;
  error?: string;
};

async function postSubscription(
  sub: PushSubscription,
  phoneNumber?: string | null,
): Promise<void> {
  const json = sub.toJSON();
  const endpoint = json.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!endpoint || !p256dh || !auth) return;

  const token = getActiveBearerToken();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  await fetch(`${API_URL}/push/subscribe`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      endpoint,
      keys: { p256dh, auth },
      phone_number: phoneNumber || undefined,
    }),
  });
}

export async function syncExistingPushSubscription(phoneNumber?: string | null): Promise<void> {
  if (USE_MOCKS || typeof window === "undefined") return;
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;

  try {
    const reg = await registerPushServiceWorker();
    if (!reg) return;
    await navigator.serviceWorker.ready;

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const keyRes = await fetch(`${API_URL}/push/vapid-public-key`);
      if (!keyRes.ok) return;
      const keyData = (await keyRes.json()) as { enabled: boolean; public_key?: string | null };
      if (!keyData.enabled || !keyData.public_key) return;
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyData.public_key) as BufferSource,
      });
    }
    await postSubscription(sub, phoneNumber);
  } catch {
    /* ignore background sync errors */
  }
}

export async function enableAndSubscribeWebPush(
  phoneNumber?: string | null,
): Promise<SubscribeResult> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return {
      permission: "unsupported",
      subscribed: false,
      vapidConfigured: false,
      error: "This browser does not support notifications.",
    };
  }

  let permission = Notification.permission;
  if (permission === "default") {
    try {
      permission = await Notification.requestPermission();
    } catch {
      return {
        permission: Notification.permission,
        subscribed: false,
        vapidConfigured: false,
        error: "Could not request notification permission.",
      };
    }
  }

  if (permission !== "granted") {
    return {
      permission,
      subscribed: false,
      vapidConfigured: false,
      error:
        permission === "denied"
          ? "Notifications are blocked in your browser site settings."
          : "Notification permission was dismissed.",
    };
  }

  if (USE_MOCKS || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    return { permission, subscribed: false, vapidConfigured: false };
  }

  try {
    const reg = await registerPushServiceWorker();
    if (!reg) {
      return { permission, subscribed: false, vapidConfigured: false };
    }
    await navigator.serviceWorker.ready;

    const keyRes = await fetch(`${API_URL}/push/vapid-public-key`);
    if (!keyRes.ok) {
      return { permission, subscribed: false, vapidConfigured: false };
    }
    const keyData = (await keyRes.json()) as { enabled: boolean; public_key?: string | null };
    if (!keyData.enabled || !keyData.public_key) {
      return { permission, subscribed: false, vapidConfigured: false };
    }

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyData.public_key) as BufferSource,
      });
    }

    await postSubscription(sub, phoneNumber);
    return {
      permission,
      subscribed: true,
      vapidConfigured: true,
      endpoint: sub.endpoint,
    };
  } catch (err) {
    return {
      permission,
      subscribed: false,
      vapidConfigured: false,
      error: err instanceof Error ? err.message : "Failed to subscribe to push notifications.",
    };
  }
}

export async function triggerTestAlert(
  phoneNumber?: string | null,
): Promise<{ ok: boolean; mode: "web-push" | "browser" | "blocked"; message: string }> {
  const result = await enableAndSubscribeWebPush(phoneNumber);
  if (result.permission !== "granted") {
    return {
      ok: false,
      mode: "blocked",
      message: result.error || "Allow notifications in browser settings to receive pop-up alerts.",
    };
  }

  playNotificationChime();

  if (result.subscribed && result.endpoint && !USE_MOCKS) {
    try {
      const token = getActiveBearerToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch(`${API_URL}/push/test`, {
        method: "POST",
        headers,
        body: JSON.stringify({ endpoint: result.endpoint }),
      });
      if (res.ok) {
        const data = (await res.json()) as { configured: boolean; sent: number };
        if (data.configured && data.sent > 0) {
          return {
            ok: true,
            mode: "web-push",
            message: "Background Web Push alert sent! Works even with tabs closed.",
          };
        }
      }
    } catch {
      /* fallback to local SW notification */
    }
  }

  sendBrowserNotification(
    "Blade & Chair — Alerts Active",
    "Browser pop-up alerts are enabled for this tab.",
    "test-local-alert",
    "/dashboard",
  );
  return {
    ok: true,
    mode: "browser",
    message: result.vapidConfigured
      ? "Local alert sent."
      : "In-tab pop-up alert active (configure VAPID keys on backend for closed-tab Web Push).",
  };
}
