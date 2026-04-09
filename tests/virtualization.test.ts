/**
 * @file virtualization.test.ts
 * @description Tests for virtual list computation and infinite scroll utilities.
 */

import { describe, expect, it, vi } from "vitest";
import {
  computeTotalSize,
  computeVirtualItems,
  type VirtualizerOptions,
} from "../patterns/02_list_virtualization/tanstack_virtual_patterns";
import {
  createMockFetch,
} from "../patterns/02_list_virtualization/infinite_scroll";

// ---------------------------------------------------------------------------
// computeVirtualItems
// ---------------------------------------------------------------------------

describe("computeVirtualItems", () => {
  const opts: VirtualizerOptions = {
    count: 100,
    estimateSize: () => 50,
    overscan: 0,
  };

  it("returns only items within the viewport (no overscan)", () => {
    // viewport: 0–300px, each item 50px → items 0-5 visible
    const items = computeVirtualItems(opts, 0, 300);
    expect(items.length).toBe(6); // indices 0..5
    expect(items[0]!.index).toBe(0);
    expect(items[items.length - 1]!.index).toBe(5);
  });

  it("accounts for scroll offset", () => {
    // scrolled to item 10 (500px), viewport 300px → items 10-15
    const items = computeVirtualItems(opts, 500, 300);
    expect(items[0]!.index).toBe(10);
  });

  it("respects overscan", () => {
    const optsWithOverscan: VirtualizerOptions = { ...opts, overscan: 2 };
    const items = computeVirtualItems(optsWithOverscan, 0, 300);
    // 6 visible + 2 overscan at bottom = 8
    expect(items.length).toBe(8);
  });

  it("does not return items before index 0", () => {
    const items = computeVirtualItems({ ...opts, overscan: 5 }, 0, 100);
    expect(items[0]!.index).toBeGreaterThanOrEqual(0);
  });

  it("each item has correct start and end offsets", () => {
    const items = computeVirtualItems(opts, 0, 200);
    for (const item of items) {
      expect(item.end - item.start).toBe(50);
      expect(item.start).toBe(item.index * 50);
    }
  });

  it("handles variable row heights", () => {
    const varOpts: VirtualizerOptions = {
      count: 5,
      estimateSize: (i) => (i % 2 === 0 ? 100 : 50),
      overscan: 0,
    };
    // Cumulative: 0, 100, 150, 250, 300, 400
    // viewport 0-200 → items 0 (0-100) and 1 (100-150) and 2 (150-250) visible
    const items = computeVirtualItems(varOpts, 0, 200);
    expect(items.some((i) => i.index === 0)).toBe(true);
    expect(items.some((i) => i.index === 2)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// computeTotalSize
// ---------------------------------------------------------------------------

describe("computeTotalSize", () => {
  it("computes sum of all estimated sizes", () => {
    const opts: VirtualizerOptions = { count: 10, estimateSize: () => 48 };
    expect(computeTotalSize(opts)).toBe(480);
  });

  it("returns 0 for empty list", () => {
    expect(computeTotalSize({ count: 0, estimateSize: () => 50 })).toBe(0);
  });

  it("handles variable heights", () => {
    // 0→100, 1→50, 2→100, 3→50, 4→100 = 400
    const opts: VirtualizerOptions = {
      count: 5,
      estimateSize: (i) => (i % 2 === 0 ? 100 : 50),
    };
    expect(computeTotalSize(opts)).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// createMockFetch
// ---------------------------------------------------------------------------

describe("createMockFetch", () => {
  it("returns the correct number of items per page", async () => {
    const fetch = createMockFetch(100, 20);
    const page = await fetch(null);
    expect(page.items.length).toBe(20);
  });

  it("first page starts at index 0", async () => {
    const fetch = createMockFetch(50, 10);
    const page = await fetch(null);
    expect(page.items[0]!.id).toBe(0);
  });

  it("second page continues from cursor", async () => {
    const fetch = createMockFetch(50, 10);
    const page = await fetch("10");
    expect(page.items[0]!.id).toBe(10);
    expect(page.items.length).toBe(10);
  });

  it("last page returns null nextCursor", async () => {
    const fetch = createMockFetch(25, 10);
    const page = await fetch("20");
    expect(page.items.length).toBe(5);
    expect(page.nextCursor).toBeNull();
  });

  it("returns nextCursor pointing to the next offset", async () => {
    const fetch = createMockFetch(100, 20);
    const page = await fetch(null);
    expect(page.nextCursor).toBe("20");
  });

  it("calls the delay asynchronously", async () => {
    const fetch = createMockFetch(10, 5, 10);
    const start = Date.now();
    await fetch(null);
    expect(Date.now() - start).toBeGreaterThanOrEqual(9);
  });

  it("respects vi.useFakeTimers", async () => {
    vi.useFakeTimers();
    const fetch = createMockFetch(10, 5, 1000);
    const prom = fetch(null);
    vi.advanceTimersByTime(1000);
    const page = await prom;
    expect(page.items.length).toBe(5);
    vi.useRealTimers();
  });
});
