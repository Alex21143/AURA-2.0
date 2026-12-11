"use client";

import { useState } from "react";
import { Button } from "@/components/ui/primitives";
import { safeNext } from "@/lib/safeNext";


export function SignInForm() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && body.ok) {
        window.location.assign(safeNext(new URLSearchParams(window.location.search).get("next")));
        return;
      }
      setError(body.error ?? "Couldn't sign in. Try again.");
    } catch {
      setError("Couldn't reach AURA. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="glass rounded-3xl p-6" data-testid="signin-form">
      <label htmlFor="aura-passphrase" className="mb-2 block text-sm text-silver-300">
        Passphrase
      </label>
      <input
        id="aura-passphrase"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="h-11 w-full rounded-full border border-white/10 bg-white/[0.04] px-4 text-mist outline-none focus-visible:ring-2 focus-visible:ring-lavender-300/60"
      />
      {error && (
        <p role="alert" className="mt-3 text-sm text-rose-200">
          {error}
        </p>
      )}
      <Button type="submit" variant="primary" className="mt-5 w-full" disabled={busy || !password}>
        {busy ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
