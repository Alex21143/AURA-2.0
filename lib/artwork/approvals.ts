/**
 * Approval records (data/artwork-approvals.json): the reviewed images AURA may display.
 * Validation is pure so the app, the approve script, the audit and the tests share it.
 */
import file from "@/data/artwork-approvals.json";
import { allowedByCsp, UNSTABLE_SOURCE } from "@/lib/imageAudit";
import { approvalKey, type ApprovalsFile, type ArtworkApproval, type ArtworkKind } from "./types";

/** Shortest side an approved image must have (300 CSS px profile hero). 600+ is preferred. */
export const MIN_SIDE = 300;
export const PREFERRED_SIDE = 600;

const records = (file as unknown as ApprovalsFile).records ?? {};

export interface ValidationContext {
  artistIds?: Set<string>;
  albumIds?: Set<string>;
}

/** Problems that make a record unusable. An empty list means it may be displayed if approved. */
export function validateApproval(r: ArtworkApproval, ctx: ValidationContext = {}): string[] {
  const p: string[] = [];
  if (r.kind !== "artist" && r.kind !== "album") p.push(`unknown kind "${String(r.kind)}"`);
  const ids = r.kind === "artist" ? ctx.artistIds : ctx.albumIds;
  if (ids && !ids.has(r.id)) p.push(`"${r.id}" is not a catalog ${r.kind}`);
  if (!r.sourcePage || !/^https?:\/\//.test(r.sourcePage)) p.push("no original source page");
  else if (UNSTABLE_SOURCE.test(r.sourcePage)) p.push("source page is an image-search URL, not the original page");
  if (r.originalImageUrl && UNSTABLE_SOURCE.test(r.originalImageUrl)) p.push("image was taken from an image-search thumbnail");
  if (r.storage === "local") {
    const dir = r.kind === "artist" ? "artists" : "albums";
    if (!new RegExp(`^/images/${dir}/${r.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.(jpg|png|webp)$`).test(r.imageUrl)) p.push(`local file must be /images/${dir}/${r.id}.jpg|png|webp`);
  } else if (r.storage === "remote") {
    if (!/^https:\/\//.test(r.imageUrl) || !allowedByCsp(r.imageUrl)) p.push("remote image is not on a CSP-allowed host (store it locally instead)");
  } else p.push(`unknown storage "${String(r.storage)}"`);
  if (!(r.width > 0 && r.height > 0)) p.push("dimensions not recorded");
  else if (Math.min(r.width, r.height) < MIN_SIDE) p.push(`too small (${r.width}×${r.height}; shortest side must be ≥${MIN_SIDE})`);
  if (r.status === "approved") {
    if (!r.license && !r.permission) p.push("approved without a licence or recorded permission");
    if (!r.match?.visuallyConfirmed) {
      if (r.kind === "artist") p.push("artist photo approved without visual confirmation");
      else if (r.match?.kind !== "exact") p.push(`"${r.match?.kind}" match approved without visual confirmation`);
    }
  }
  return p;
}

/** The approved, valid record for an item, if any. Pending and rejected records return undefined. */
export function approvedArtwork(kind: ArtworkKind, id: string, source: Record<string, ArtworkApproval> = records): ArtworkApproval | undefined {
  const r = source[approvalKey(kind, id)];
  if (!r || r.status !== "approved" || r.kind !== kind || r.id !== id) return undefined;
  return validateApproval(r).length ? undefined : r;
}

export const approvalRecords = (): Record<string, ArtworkApproval> => records;

/** Credit line for an approved image. Never invents a creator or licence. */
export function approvalCredit(r: ArtworkApproval): string {
  const who = r.creator ? `${r.kind === "artist" ? "Photo" : "Artwork"}: ${r.creator}` : r.kind === "artist" ? "Photo" : "Artwork";
  return r.license ? `${who} · ${r.license}` : who;
}
