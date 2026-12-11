/**
 * Types shared by AURA's provider-independent artwork system:
 *   discovery (providers → candidates) → human review → approval records → resolver → UI.
 * Music playback and catalog providers (Apple previews, Audius) are not involved.
 */

export type ArtworkKind = "artist" | "album";

/** Image-discovery providers. None of them is proof of permission to use an image. */
export type ProviderId = "musicbrainz" | "wikimedia" | "openverse" | "brave";

export type MatchKind = "exact" | "edition" | "soundtrack" | "artist";

/** A discovered image, waiting for a person to review it. Never displayed by the app. */
export interface Candidate {
  provider: ProviderId;
  query: string;
  imageUrl: string; // the full-size image (not a search-engine thumbnail)
  thumbnailUrl?: string; // for the review page only
  sourcePage: string; // the page the image belongs to
  title?: string;
  creator?: string;
  license?: string; // as stated by the provider; unverified until reviewed
  licenseUrl?: string;
  width?: number;
  height?: number;
  /** Matching verdict against the catalog item. "rejected" candidates are kept for the record. */
  verdict: "likely" | "needs-visual-check" | "rejected";
  matchKind?: MatchKind;
  reasons: string[];
}

export type ApprovalStatus = "approved" | "pending-review" | "rejected";

/** A reviewed image. Only `status: "approved"` records are ever shown. */
export interface ArtworkApproval {
  kind: ArtworkKind;
  id: string; // catalog artist or album id
  status: ApprovalStatus;
  /** "local": bundled in public/images/{artists,albums}; "remote": hotlinked from a CSP-allowed host. */
  storage: "local" | "remote";
  imageUrl: string;
  originalImageUrl?: string;
  sourcePage: string;
  provider: ProviderId | "manual";
  creator?: string; // creator or rights holder, when known
  license?: string; // licence name, e.g. "CC BY-SA 4.0"
  licenseUrl?: string;
  /** Evidence for the right to use the image: licence page, written permission, … */
  permission?: string;
  width: number;
  height: number;
  retrievedAt: string;
  reviewedAt?: string;
  match: {
    kind: MatchKind;
    providerArtist?: string;
    providerTitle?: string;
    /** A person looked at the image and confirmed it is this artist / this exact release. */
    visuallyConfirmed: boolean;
  };
  notes?: string;
}

export interface ApprovalsFile {
  note: string;
  records: Record<string, ArtworkApproval>; // key: "artist:<id>" | "album:<id>"
}

export const approvalKey = (kind: ArtworkKind, id: string) => `${kind}:${id}`;
