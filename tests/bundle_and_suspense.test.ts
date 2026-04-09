/**
 * @file bundle_and_suspense.test.ts
 * @description Tests for dynamic import utilities and suspense/data-fetching APIs.
 * Only pure (non-component) functions are tested here because the test
 * environment is "node" (no jsdom / React renderer available).
 */

import { describe, expect, it, vi } from "vitest";
import {
  loadChartLibrary,
  preloadModules,
  _mockChartModuleDefault,
} from "../patterns/03_bundle_optimization/dynamic_imports";
import {
  articleApi,
  type Article,
  type Author,
} from "../patterns/05_data_fetching/suspense_data";

// ---------------------------------------------------------------------------
// loadChartLibrary
// ---------------------------------------------------------------------------

describe("loadChartLibrary", () => {
  it("returns a Promise", () => {
    const result = loadChartLibrary();
    expect(result).toBeInstanceOf(Promise);
  });

  it("resolves to an object with a default export", async () => {
    const mod = await loadChartLibrary();
    expect(mod).toHaveProperty("default");
  });

  it("default export is the mock chart component", async () => {
    const mod = await loadChartLibrary();
    expect(mod.default).toBe(_mockChartModuleDefault);
  });

  it("resolves synchronously (pre-resolved Promise)", async () => {
    // Because the implementation uses Promise.resolve, it should settle
    // within a single microtask tick.
    let resolved = false;
    loadChartLibrary().then(() => {
      resolved = true;
    });
    await Promise.resolve(); // flush microtask
    expect(resolved).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// preloadModules
// ---------------------------------------------------------------------------

describe("preloadModules", () => {
  it("calls every loader once", async () => {
    const loaderA = vi.fn().mockResolvedValue("modA");
    const loaderB = vi.fn().mockResolvedValue("modB");
    await preloadModules([loaderA, loaderB]);
    expect(loaderA).toHaveBeenCalledOnce();
    expect(loaderB).toHaveBeenCalledOnce();
  });

  it("resolves to undefined (void)", async () => {
    const result = await preloadModules([() => Promise.resolve("x")]);
    expect(result).toBeUndefined();
  });

  it("works with an empty array", async () => {
    await expect(preloadModules([])).resolves.toBeUndefined();
  });

  it("waits for all loaders before resolving", async () => {
    const order: string[] = [];
    const slow = () =>
      new Promise<void>((res) => setTimeout(() => { order.push("slow"); res(); }, 10));
    const fast = () =>
      new Promise<void>((res) => setTimeout(() => { order.push("fast"); res(); }, 1));

    await preloadModules([slow, fast]);
    // Both should have completed before preloadModules resolves
    expect(order).toContain("slow");
    expect(order).toContain("fast");
  });

  it("rejects if any loader rejects", async () => {
    const failing = () => Promise.reject(new Error("load failed"));
    await expect(preloadModules([failing])).rejects.toThrow("load failed");
  });
});

// ---------------------------------------------------------------------------
// articleApi
// ---------------------------------------------------------------------------

describe("articleApi.getArticle", () => {
  it("resolves to an article with matching id", async () => {
    const article: Article = await articleApi.getArticle(5);
    expect(article.id).toBe(5);
  });

  it("includes a non-empty title", async () => {
    const article = await articleApi.getArticle(1);
    expect(typeof article.title).toBe("string");
    expect(article.title.length).toBeGreaterThan(0);
  });

  it("includes authorId", async () => {
    const article = await articleApi.getArticle(1);
    expect(typeof article.authorId).toBe("number");
  });

  it("includes content", async () => {
    const article = await articleApi.getArticle(1);
    expect(typeof article.content).toBe("string");
    expect(article.content.length).toBeGreaterThan(0);
  });

  it("title includes the article id", async () => {
    const article = await articleApi.getArticle(7);
    expect(article.title).toContain("7");
  });
});

describe("articleApi.getAuthor", () => {
  it("resolves to an author with matching id", async () => {
    const author: Author = await articleApi.getAuthor(42);
    expect(author.id).toBe(42);
  });

  it("includes a non-empty name", async () => {
    const author = await articleApi.getAuthor(1);
    expect(typeof author.name).toBe("string");
    expect(author.name.length).toBeGreaterThan(0);
  });

  it("includes bio", async () => {
    const author = await articleApi.getAuthor(1);
    expect(typeof author.bio).toBe("string");
    expect(author.bio.length).toBeGreaterThan(0);
  });

  it("name includes the author id", async () => {
    const author = await articleApi.getAuthor(3);
    expect(author.name).toContain("3");
  });
});
