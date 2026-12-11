/**
 * HTTP Range handling for /media (RFC 9110 §14). Pure helpers, shared by the local-folder and the
 * private-Blob backends.
 *
 * Only a single `bytes=` range is honoured (what <audio> sends when it seeks). A header that isn't
 * a valid single byte range is ignored and the whole file is served, as the RFC allows; a valid
 * range that lies outside the file is answered with 416.
 */

export type RangeSpec =
  | { kind: "none" }
  /** `bytes=start-` or `bytes=start-end` */
  | { kind: "from"; start: number; end?: number }
  /** `bytes=-n`: the last n bytes */
  | { kind: "suffix"; length: number };

export function parseRange(header: string | null | undefined): RangeSpec {
  if (!header) return { kind: "none" };
  const m = /^\s*bytes\s*=\s*(\d*)\s*-\s*(\d*)\s*$/i.exec(header);
  if (!m || (!m[1] && !m[2])) return { kind: "none" }; // malformed or multi-range: ignore it
  if (!m[1]) {
    const length = Number(m[2]);
    return Number.isSafeInteger(length) ? { kind: "suffix", length } : { kind: "none" };
  }
  const start = Number(m[1]);
  const end = m[2] ? Number(m[2]) : undefined;
  if (!Number.isSafeInteger(start) || (end !== undefined && (!Number.isSafeInteger(end) || end < start))) return { kind: "none" };
  return { kind: "from", start, end };
}

/** Byte positions to send (inclusive), or "unsatisfiable" for a 416. */
export function resolveRange(spec: Exclude<RangeSpec, { kind: "none" }>, size: number): { start: number; end: number } | "unsatisfiable" {
  if (spec.kind === "suffix") {
    if (spec.length === 0 || size === 0) return "unsatisfiable";
    return { start: Math.max(0, size - spec.length), end: size - 1 };
  }
  if (spec.start >= size) return "unsatisfiable";
  return { start: spec.start, end: Math.min(spec.end ?? size - 1, size - 1) };
}

/** The Range header to forward upstream for a parsed spec. */
export function rangeHeader(spec: Exclude<RangeSpec, { kind: "none" }>): string {
  return spec.kind === "suffix" ? `bytes=-${spec.length}` : `bytes=${spec.start}-${spec.end ?? ""}`;
}

/** Parses `Content-Range: bytes a-b/total` (or `bytes * /total`). */
export function parseContentRange(value: string | null | undefined): { start?: number; end?: number; total?: number } | null {
  if (!value) return null;
  const m = /^\s*bytes\s+(?:(\d+)-(\d+)|\*)\s*\/\s*(\d+|\*)\s*$/i.exec(value);
  if (!m) return null;
  return {
    start: m[1] !== undefined ? Number(m[1]) : undefined,
    end: m[2] !== undefined ? Number(m[2]) : undefined,
    total: m[3] !== "*" ? Number(m[3]) : undefined,
  };
}

/**
 * Passes through only bytes [start, end] of a stream, chunk by chunk (nothing is buffered beyond the
 * chunk in hand), and cancels the source once `end` has been sent. Used when an upstream answered a
 * range request with the whole file.
 */
export function sliceStream(source: ReadableStream<Uint8Array>, start: number, end: number): ReadableStream<Uint8Array> {
  const reader = source.getReader();
  let pos = 0;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      for (;;) {
        if (pos > end) {
          controller.close();
          await reader.cancel().catch(() => {});
          return;
        }
        const { done, value } = await reader.read();
        if (done) {
          controller.close();
          return;
        }
        const chunkStart = pos;
        pos += value.byteLength;
        if (pos <= start) continue; // entirely before the range
        const from = Math.max(0, start - chunkStart);
        const to = Math.min(value.byteLength, end + 1 - chunkStart);
        if (to > from) {
          controller.enqueue(value.subarray(from, to));
          return;
        }
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
}
