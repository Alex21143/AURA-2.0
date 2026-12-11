import { describe, expect, it } from "vitest";
import { parseContentRange, parseRange, rangeHeader, resolveRange, sliceStream } from "@/lib/server/range";

describe("parseRange / resolveRange", () => {
  it("reads open, closed and suffix byte ranges", () => {
    expect(parseRange("bytes=0-")).toEqual({ kind: "from", start: 0, end: undefined });
    expect(parseRange("bytes=100-199")).toEqual({ kind: "from", start: 100, end: 199 });
    expect(parseRange("bytes=-500")).toEqual({ kind: "suffix", length: 500 });
    expect(resolveRange({ kind: "from", start: 100, end: 199 }, 1000)).toEqual({ start: 100, end: 199 });
    expect(resolveRange({ kind: "from", start: 900, end: 5000 }, 1000)).toEqual({ start: 900, end: 999 });
    expect(resolveRange({ kind: "suffix", length: 500 }, 300)).toEqual({ start: 0, end: 299 });
  });

  it("ignores headers that aren't one valid byte range (the whole file is served)", () => {
    for (const h of [null, "", "items=0-1", "bytes=", "bytes=-", "bytes=5-3", "bytes=0-1,5-9", "bytes=abc"]) expect(parseRange(h)).toEqual({ kind: "none" });
  });

  it("calls ranges outside the file unsatisfiable", () => {
    expect(resolveRange({ kind: "from", start: 1000 }, 1000)).toBe("unsatisfiable");
    expect(resolveRange({ kind: "suffix", length: 0 }, 1000)).toBe("unsatisfiable");
  });

  it("formats the upstream header and parses Content-Range", () => {
    expect(rangeHeader({ kind: "from", start: 5 })).toBe("bytes=5-");
    expect(rangeHeader({ kind: "suffix", length: 9 })).toBe("bytes=-9");
    expect(parseContentRange("bytes 0-99/1000")).toEqual({ start: 0, end: 99, total: 1000 });
    expect(parseContentRange("bytes */1000")).toEqual({ start: undefined, end: undefined, total: 1000 });
    expect(parseContentRange("nonsense")).toBeNull();
  });
});

describe("sliceStream", () => {
  const source = (bytes: Uint8Array, chunk: number) => {
    let pos = 0;
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      pull(c) {
        if (pos >= bytes.length) return c.close();
        c.enqueue(bytes.subarray(pos, pos + chunk));
        pos += chunk;
      },
      cancel() {
        cancelled = true;
      },
    });
    return { stream, read: () => pos, cancelled: () => cancelled };
  };
  const data = Uint8Array.from({ length: 10_000 }, (_, i) => i % 251);

  it("returns exactly the requested bytes across chunk boundaries", async () => {
    const s = source(data, 1000);
    const out = new Uint8Array(await new Response(sliceStream(s.stream, 2500, 6499)).arrayBuffer());
    expect(out).toEqual(data.subarray(2500, 6500));
  });

  it("stops reading the source once the range has been sent", async () => {
    const s = source(data, 1000);
    await new Response(sliceStream(s.stream, 0, 99)).arrayBuffer();
    expect(s.read()).toBeLessThanOrEqual(2000);
    expect(s.cancelled()).toBe(true);
  });
});
