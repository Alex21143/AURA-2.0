/** Static review page for discovered candidates (opened locally; never served by the app). */
import type { Candidate } from "@/lib/artwork/types";

export interface ReviewItem {
  key: string;
  kind: "artist" | "album";
  id: string;
  label: string;
  candidates: Candidate[];
}

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const safeUrl = (u: string | undefined) => (u && /^https?:\/\//.test(u) ? esc(u) : "");

function command(item: ReviewItem, index: number, c: Candidate) {
  const confirm = "--confirmed";
  const lic = c.license ? `--license="${c.license}"` : `--permission="<who granted permission, and when>"`;
  return `npm run artwork:approve -- ${item.key} --candidate=${index} --status=approved ${confirm} ${lic}${c.creator ? "" : ' --rights-holder="<creator or rights holder>"'}`;
}

export function renderReviewPage(items: ReviewItem[], failures: Array<{ key: string; provider: string; message: string }>, generatedAt: string): string {
  const badge = { likely: "#1f7a4a", "needs-visual-check": "#8a6d1a", rejected: "#7a2a2a" } as const;
  const sections = items
    .map((item) => {
      const rows = item.candidates
        .map((c, i) => {
          const usable = c.verdict !== "rejected" && c.imageUrl;
          return `<tr class="${c.verdict}">
  <td>${usable ? `<a href="${safeUrl(c.imageUrl)}" target="_blank" rel="noreferrer"><img loading="lazy" referrerpolicy="no-referrer" src="${safeUrl(c.thumbnailUrl ?? c.imageUrl)}" alt=""></a>` : ""}</td>
  <td><span class="b" style="background:${badge[c.verdict]}">${esc(c.verdict)}</span><br><small>#${i} · ${esc(c.provider)}${c.matchKind ? ` · ${esc(c.matchKind)}` : ""}</small></td>
  <td>${esc(c.title)}<br><small>${c.width && c.height ? `${c.width}×${c.height}` : "size unknown"}</small></td>
  <td>${c.sourcePage ? `<a href="${safeUrl(c.sourcePage)}" target="_blank" rel="noreferrer">source page</a>` : ""}<br><small>${esc(c.creator ?? "creator unknown")}</small><br><small>${esc(c.license ?? "no licence information")}</small></td>
  <td><ul>${c.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>${usable ? `<code>${esc(command(item, i, c))}</code>` : ""}</td>
</tr>`;
        })
        .join("\n");
      const open = item.candidates.filter((c) => c.verdict !== "rejected").length;
      return `<section><h2>${esc(item.label)} <small>${esc(item.key)} · ${open} to review</small></h2>${item.candidates.length ? `<table>${rows}</table>` : "<p>No candidates found. The AURA fallback stays.</p>"}</section>`;
    })
    .join("\n");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AURA artwork review</title>
<meta name="referrer" content="no-referrer">
<style>
body{font:14px/1.45 system-ui,sans-serif;margin:24px;background:#0d0f14;color:#e6e8ee}
a{color:#9cc4ff}h1{margin:0 0 4px}h2{font-size:16px;margin:28px 0 8px}h2 small{color:#8b93a7;font-weight:400}
table{border-collapse:collapse;width:100%}td{border-top:1px solid #262b36;padding:8px;vertical-align:top}
img{width:140px;height:140px;object-fit:contain;background:#000;border-radius:6px}
.b{color:#fff;border-radius:4px;padding:1px 6px;font-size:12px}tr.rejected{opacity:.45}tr.rejected img{display:none}
code{display:block;margin-top:6px;padding:6px;background:#161a22;border-radius:4px;font-size:12px;user-select:all;white-space:pre-wrap}
ul{margin:0;padding-left:18px}.warn{background:#3a2a10;padding:10px;border-radius:6px}
</style></head><body>
<h1>AURA artwork review</h1>
<p>Generated ${esc(generatedAt)}. Nothing on this page is approved. For each item: open the source page, check that the image shows this artist or this exact release, check the licence or obtain permission, then run the command shown (edit the licence/permission text first). A search result is never proof of permission.</p>
${failures.length ? `<div class="warn"><b>${failures.length} provider failure(s):</b><ul>${failures.map((f) => `<li>${esc(f.key)} · ${esc(f.provider)}: ${esc(f.message)}</li>`).join("")}</ul></div>` : ""}
${sections}
</body></html>
`;
}
