/**
 * @file streaming_ssr.tsx
 * @description Streaming SSR patterns using React 19's renderToPipeableStream
 * and Suspense-based shell/content split.
 *
 * Classic SSR: the server waits for ALL data before sending HTML.
 * Streaming SSR: the server sends the shell immediately, then streams
 * HTML chunks as each Suspense boundary resolves.
 *
 * Benefits:
 * - TTFB (Time To First Byte) is no longer gated by the slowest data source
 * - Users see the shell (nav, skeleton) immediately
 * - Search engines receive content progressively
 *
 * This file documents the patterns; the actual renderToPipeableStream call
 * lives in your server entry point (e.g., server.tsx or app/page.tsx).
 */

import { Suspense, type ReactNode } from "react";

// ---------------------------------------------------------------------------
// PATTERN 1 — Shell / content split
//
// The "shell" is everything that can be rendered without data: navigation,
// layout, loading skeletons.  Wrap data-dependent subtrees in Suspense so
// the server can stream them once the data resolves.
// ---------------------------------------------------------------------------

/**
 * Skeleton placeholder shown while a Suspense boundary is pending.
 * Rendered in the initial HTML shell so users see content immediately.
 *
 * @example
 * <Suspense fallback={<ContentSkeleton rows={3} />}>
 *   <ArticleBody slug="my-article" />
 * </Suspense>
 */
export function ContentSkeleton({ rows = 5 }: { rows?: number }): ReactNode {
  return (
    <div aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          style={{
            height: 16,
            marginBottom: 12,
            background: "#e0e0e0",
            borderRadius: 4,
            width: `${70 + (i % 3) * 10}%`,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Page shell that renders immediately without any data dependencies.
 * Wrap data-dependent sections in Suspense boundaries.
 *
 * Server entry pattern:
 * ```ts
 * import { renderToPipeableStream } from "react-dom/server";
 *
 * const { pipe } = renderToPipeableStream(<AppShell />, {
 *   bootstrapScripts: ["/static/js/main.js"],
 *   onShellReady() {
 *     res.statusCode = 200;
 *     res.setHeader("Content-Type", "text/html");
 *     pipe(res);
 *   },
 *   onError(err) {
 *     console.error(err);
 *   },
 * });
 * ```
 *
 * @example
 * <AppShell nav={<Nav />} main={<MainContent />} />
 */
export function AppShell({
  nav,
  main,
}: {
  nav: ReactNode;
  main: ReactNode;
}): ReactNode {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>App</title>
      </head>
      <body>
        <header>{nav}</header>
        <main>
          {/* Shell renders immediately; main content streams in as data resolves */}
          <Suspense fallback={<ContentSkeleton />}>{main}</Suspense>
        </main>
      </body>
    </html>
  );
}

// ---------------------------------------------------------------------------
// PATTERN 2 — Nested Suspense for independent data sources
//
// Each Suspense boundary is independently resolved.  The fastest data source
// streams first; slow sources don't block faster ones.
// ---------------------------------------------------------------------------

/**
 * Renders two independent data sections each in their own Suspense boundary.
 * If `sidebarContent` takes 2s and `mainContent` takes 200ms, the main
 * content streams after 200ms without waiting for the sidebar.
 *
 * @example
 * <IndependentSections
 *   mainContent={<Articles />}
 *   sidebarContent={<Recommendations />}
 * />
 */
export function IndependentSections({
  mainContent,
  sidebarContent,
}: {
  mainContent: ReactNode;
  sidebarContent: ReactNode;
}): ReactNode {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: 24 }}>
      <section>
        <Suspense fallback={<ContentSkeleton rows={8} />}>
          {mainContent}
        </Suspense>
      </section>
      <aside>
        <Suspense fallback={<ContentSkeleton rows={4} />}>
          {sidebarContent}
        </Suspense>
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------
// PATTERN 3 — Selective hydration priority
//
// React 18+ hydrates Suspense boundaries in order, but if the user interacts
// with a not-yet-hydrated boundary, React prioritises it.
// This behaviour (selective hydration) was introduced in React 18 alongside
// renderToPipeableStream and remains unchanged in React 19.
// Document this behaviour with a concrete example.
// ---------------------------------------------------------------------------

/**
 * Demonstrates selective hydration: the search input is in its own Suspense
 * boundary.  If the user clicks the search box before hydration completes,
 * React will hydrate it first, ahead of other boundaries.
 *
 * No code change is needed — React 18+ handles this automatically when each
 * interactive section has its own Suspense boundary.
 * (Selective hydration was introduced in React 18 via renderToPipeableStream.)
 *
 * @example
 * <SelectiveHydrationDemo
 *   searchComponent={<SearchBar />}
 *   feedComponent={<NewsFeed />}
 * />
 */
export function SelectiveHydrationDemo({
  searchComponent,
  feedComponent,
}: {
  searchComponent: ReactNode;
  feedComponent: ReactNode;
}): ReactNode {
  return (
    <div>
      {/* React 18+ prioritises hydrating this boundary if the user interacts */}
      <Suspense fallback={<div aria-label="Loading search" />}>
        {searchComponent}
      </Suspense>

      {/* Lower-priority content — hydrated after interactive elements */}
      <Suspense fallback={<ContentSkeleton rows={10} />}>
        {feedComponent}
      </Suspense>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Classification utility
// ---------------------------------------------------------------------------

export type StreamingStrategy =
  | "shell_only"
  | "independent_boundaries"
  | "selective_hydration"
  | "full_ssr_blocking";

/**
 * Returns a description of the streaming strategy and its TTFB impact.
 *
 * @example
 * describeStreamingStrategy("shell_only");
 * // => { strategy: "shell_only", ttfbImpact: "minimal" }
 */
export function describeStreamingStrategy(strategy: StreamingStrategy): {
  strategy: StreamingStrategy;
  ttfbImpact: "minimal" | "moderate" | "high";
  description: string;
} {
  const map: Record<
    StreamingStrategy,
    { ttfbImpact: "minimal" | "moderate" | "high"; description: string }
  > = {
    shell_only: {
      ttfbImpact: "minimal",
      description: "Send shell immediately; stream all content in one boundary",
    },
    independent_boundaries: {
      ttfbImpact: "minimal",
      description: "Each data source streams independently; no inter-blocking",
    },
    selective_hydration: {
      ttfbImpact: "minimal",
      description: "React prioritises hydrating boundaries the user interacts with",
    },
    full_ssr_blocking: {
      ttfbImpact: "high",
      description: "Classic SSR: wait for all data before sending any HTML",
    },
  };

  return { strategy, ...map[strategy] };
}
