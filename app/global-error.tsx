"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ background: "#040406", color: "#f4f3f8", fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0 }}>
        <div style={{ textAlign: "center", padding: 24 }}>
          <h1 style={{ fontSize: 32, letterSpacing: "-0.03em" }}>AURA couldn&apos;t start.</h1>
          <p style={{ color: "#9d9db0" }}>Please reload the page.</p>
          <button type="button" onClick={reset} style={{ marginTop: 16, height: 44, padding: "0 24px", borderRadius: 999, border: 0, background: "#f4f3f8", color: "#07070a", fontWeight: 600 }}>
            Reload
          </button>
        </div>
      </body>
    </html>
  );
}
