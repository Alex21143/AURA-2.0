"use client";

import { useEffect } from "react";

/**
 * When this server requires sign-in (private music) and this device isn't signed in, go to /signin.
 * Convenience only: the real check is made by /media itself on every request.
 */
export function SessionGuard() {
  useEffect(() => {
    if (window.location.pathname.startsWith("/signin")) return;
    let cancelled = false;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ required: boolean; signedIn: boolean }>) : null))
      .then((s) => {
        if (cancelled || !s || !s.required || s.signedIn) return;
        window.location.replace(`/signin?next=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return null;
}
