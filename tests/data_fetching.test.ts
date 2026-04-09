/**
 * @file data_fetching.test.ts
 * @description Tests for waterfall elimination utilities and Suspense data patterns.
 */

import { describe, expect, it } from "vitest";
import {
  measureWaterfallSaving,
  fetchParallel,
  fetchSequential,
  prefetchProfileResources,
} from "../patterns/05_data_fetching/waterfall_elimination";
import {
  classifyHydrationRisk,
  type HydrationMismatchCause,
} from "../patterns/04_hydration/ssr_hydration_errors";
import {
  describeStreamingStrategy,
  type StreamingStrategy,
} from "../patterns/04_hydration/streaming_ssr";
import {
  recommendSplitStrategy,
  type SplitStrategy,
} from "../patterns/03_bundle_optimization/code_splitting";

// ---------------------------------------------------------------------------
// measureWaterfallSaving
// ---------------------------------------------------------------------------

describe("measureWaterfallSaving", () => {
  it("computes sequential time as sum of durations", () => {
    const result = measureWaterfallSaving({ durations: [60, 80, 40] });
    expect(result.sequential).toBe(180);
  });

  it("computes parallel time as max of durations", () => {
    const result = measureWaterfallSaving({ durations: [60, 80, 40] });
    expect(result.parallel).toBe(80);
  });

  it("computes saving in ms", () => {
    const result = measureWaterfallSaving({ durations: [60, 80, 40] });
    expect(result.savingMs).toBe(100);
  });

  it("computes saving percentage correctly", () => {
    const result = measureWaterfallSaving({ durations: [60, 80, 40] });
    // 100/180 * 100 = 55.6%
    expect(result.savingPct).toBeCloseTo(55.6, 0);
  });

  it("returns 0% saving for a single fetch", () => {
    const result = measureWaterfallSaving({ durations: [100] });
    expect(result.savingPct).toBe(0);
    expect(result.savingMs).toBe(0);
  });

  it("handles equal durations", () => {
    const result = measureWaterfallSaving({ durations: [50, 50, 50] });
    expect(result.sequential).toBe(150);
    expect(result.parallel).toBe(50);
    expect(result.savingMs).toBe(100);
  });
});

// ---------------------------------------------------------------------------
// fetchParallel vs fetchSequential
// ---------------------------------------------------------------------------

describe("fetchParallel", () => {
  it("resolves with user, posts, and comments", async () => {
    const result = await fetchParallel(1, 1);
    expect(result.user.id).toBe(1);
    expect(Array.isArray(result.posts)).toBe(true);
    expect(Array.isArray(result.comments)).toBe(true);
  });

  it("is faster than sequential (timing check)", async () => {
    const start = Date.now();
    await fetchParallel(1, 1);
    const parallelMs = Date.now() - start;

    const start2 = Date.now();
    await fetchSequential(1, 1);
    const sequentialMs = Date.now() - start2;

    // Parallel should be meaningfully faster (allow generous margin for CI)
    // parallel ≈ 80ms, sequential ≈ 180ms
    expect(parallelMs).toBeLessThan(sequentialMs);
  });
});

describe("prefetchProfileResources", () => {
  it("returns Promise objects (not resolved values)", () => {
    const { userPromise, postsPromise } = prefetchProfileResources(1);
    expect(userPromise).toBeInstanceOf(Promise);
    expect(postsPromise).toBeInstanceOf(Promise);
  });

  it("promises resolve to correct types", async () => {
    const { userPromise, postsPromise } = prefetchProfileResources(1);
    const user = await userPromise;
    const posts = await postsPromise;
    expect(user.id).toBe(1);
    expect(Array.isArray(posts)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// classifyHydrationRisk
// ---------------------------------------------------------------------------

describe("classifyHydrationRisk", () => {
  const mismatches: HydrationMismatchCause[] = [
    "timezone_date",
    "random_value",
    "browser_api",
    "incremental_id",
  ];

  it.each(mismatches)(
    'returns "mismatch" for cause "%s"',
    (cause) => {
      expect(classifyHydrationRisk(cause)).toBe("mismatch");
    }
  );

  it('returns "safe" for deterministic_static', () => {
    expect(classifyHydrationRisk("deterministic_static")).toBe("safe");
  });
});

// ---------------------------------------------------------------------------
// describeStreamingStrategy
// ---------------------------------------------------------------------------

describe("describeStreamingStrategy", () => {
  const strategies: StreamingStrategy[] = [
    "shell_only",
    "independent_boundaries",
    "selective_hydration",
    "full_ssr_blocking",
  ];

  it.each(strategies)(
    "returns a description object for strategy %s",
    (strategy) => {
      const result = describeStreamingStrategy(strategy);
      expect(result.strategy).toBe(strategy);
      expect(typeof result.description).toBe("string");
      expect(["minimal", "moderate", "high"]).toContain(result.ttfbImpact);
    }
  );

  it("marks full_ssr_blocking as high ttfb impact", () => {
    expect(describeStreamingStrategy("full_ssr_blocking").ttfbImpact).toBe("high");
  });

  it("marks shell_only as minimal ttfb impact", () => {
    expect(describeStreamingStrategy("shell_only").ttfbImpact).toBe("minimal");
  });
});

// ---------------------------------------------------------------------------
// recommendSplitStrategy
// ---------------------------------------------------------------------------

describe("recommendSplitStrategy", () => {
  const strategies: SplitStrategy[] = [
    "route_level",
    "feature_flag",
    "interaction_based",
    "always_eager",
  ];

  it.each(strategies)("returns a non-empty string for %s", (strategy) => {
    const result = recommendSplitStrategy(strategy);
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });

  it("distinguishes between strategies", () => {
    const results = strategies.map(recommendSplitStrategy);
    const unique = new Set(results);
    expect(unique.size).toBe(strategies.length);
  });
});
