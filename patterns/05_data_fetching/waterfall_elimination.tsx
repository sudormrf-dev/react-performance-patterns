/**
 * @file waterfall_elimination.tsx
 * @description Patterns for eliminating data-fetching waterfalls in React.
 *
 * A waterfall occurs when fetch B cannot start until fetch A completes,
 * even though B does not depend on A's result.  With Suspense components,
 * this happens when parent suspends before child renders — preventing the
 * child's fetch from starting.
 *
 * Solutions:
 *   1. Promise.all — parallel fetching outside the component tree
 *   2. Render-as-you-fetch — start fetches before rendering
 *   3. Parallel Suspense siblings — let React resolve them concurrently
 */

import { Suspense, type ReactNode } from "react";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface User {
  id: number;
  name: string;
  email: string;
}

export interface Post {
  id: number;
  userId: number;
  title: string;
  body: string;
}

export interface Comment {
  id: number;
  postId: number;
  body: string;
}

// ---------------------------------------------------------------------------
// Mock fetch layer
// ---------------------------------------------------------------------------

/**
 * Simulates a network fetch with configurable latency.
 * In production replace with real `fetch()` calls.
 */
async function mockFetch<T>(data: T, delayMs = 50): Promise<T> {
  await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
  return data;
}

export const api = {
  getUser: (id: number): Promise<User> =>
    mockFetch({ id, name: `User ${id}`, email: `user${id}@example.com` }, 60),

  getPostsByUser: (userId: number): Promise<Post[]> =>
    mockFetch(
      [{ id: 1, userId, title: "First post", body: "Hello world" }],
      80
    ),

  getCommentsByPost: (postId: number): Promise<Comment[]> =>
    mockFetch(
      [{ id: 1, postId, body: "Great post!" }],
      40
    ),
};

// ---------------------------------------------------------------------------
// ANTI-PATTERN — Sequential waterfall
//
// Each await blocks the next fetch from starting.
// Total time = 60 + 80 + 40 = 180ms
// ---------------------------------------------------------------------------

/**
 * Sequential fetch — demonstrates the waterfall anti-pattern.
 * Total latency is the SUM of all fetch durations.
 *
 * @example
 * const data = await fetchSequential(1, 1);
 * // Takes ~180ms
 */
export async function fetchSequential(
  userId: number,
  postId: number
): Promise<{ user: User; posts: Post[]; comments: Comment[] }> {
  const user = await api.getUser(userId);          // 60ms
  const posts = await api.getPostsByUser(userId);  // 80ms — starts AFTER user
  const comments = await api.getCommentsByPost(postId); // 40ms — starts AFTER posts

  return { user, posts, comments };
}

// ---------------------------------------------------------------------------
// PATTERN 1 — Promise.all parallel fetching
//
// All three fetches start simultaneously.
// Total time = max(60, 80, 40) = 80ms  (~56% faster)
// ---------------------------------------------------------------------------

/**
 * Parallel fetch using Promise.all — eliminates the waterfall.
 * Total latency equals the slowest individual fetch, not the sum.
 *
 * Use when none of the requests depend on each other's response.
 *
 * @example
 * const data = await fetchParallel(1, 1);
 * // Takes ~80ms instead of ~180ms
 */
export async function fetchParallel(
  userId: number,
  postId: number
): Promise<{ user: User; posts: Post[]; comments: Comment[] }> {
  const [user, posts, comments] = await Promise.all([
    api.getUser(userId),
    api.getPostsByUser(userId),
    api.getCommentsByPost(postId),
  ]);

  return { user, posts, comments };
}

// ---------------------------------------------------------------------------
// PATTERN 2 — Render-as-you-fetch
//
// Kick off fetches BEFORE the component renders.  Pass the Promise
// (not the resolved value) into the component tree.  Use the `use()` hook
// (see suspense_data.tsx) to read the Promise inside the component.
//
// This completely eliminates the gap between "component mounts" and
// "fetch starts".
// ---------------------------------------------------------------------------

/**
 * Starts fetches synchronously and returns Promises to pass to components.
 *
 * Call this function as early as possible — in the route loader, in response
 * to a navigation event, or on hover.
 *
 * @example
 * // In a route loader (Next.js / React Router):
 * const resources = prefetchProfileResources(42);
 * return <ProfilePage resources={resources} />;
 */
export function prefetchProfileResources(userId: number): {
  userPromise: Promise<User>;
  postsPromise: Promise<Post[]>;
} {
  // Fetches start HERE, not inside a useEffect
  return {
    userPromise: api.getUser(userId),
    postsPromise: api.getPostsByUser(userId),
  };
}

// ---------------------------------------------------------------------------
// PATTERN 3 — Parallel Suspense siblings
//
// When two sibling components both suspend, React resolves them concurrently
// (they are NOT sequential).  The key is to NOT nest them: a child inside a
// suspending parent cannot start fetching until the parent resolves.
// ---------------------------------------------------------------------------

/**
 * Renders user profile and posts as SIBLING Suspense boundaries so both
 * fetch in parallel.
 *
 * Contrast with nesting UserProfile > Posts — that creates a waterfall.
 *
 * @example
 * <ParallelProfilePage
 *   userContent={<UserProfile userId={1} />}
 *   postsContent={<UserPosts userId={1} />}
 * />
 */
export function ParallelProfilePage({
  userContent,
  postsContent,
}: {
  userContent: ReactNode;
  postsContent: ReactNode;
}): ReactNode {
  return (
    <div>
      {/* Both boundaries resolve concurrently — no waterfall */}
      <Suspense fallback={<div aria-label="Loading user" />}>
        {userContent}
      </Suspense>
      <Suspense fallback={<div aria-label="Loading posts" />}>
        {postsContent}
      </Suspense>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Utility: measure waterfall saving
// ---------------------------------------------------------------------------

export interface FetchTimings {
  durations: number[];
}

/**
 * Given an array of individual fetch durations (ms), computes the time
 * spent in sequential vs parallel execution and the saving.
 *
 * @example
 * measureWaterfallSaving({ durations: [60, 80, 40] });
 * // => { sequential: 180, parallel: 80, savingMs: 100, savingPct: 55.6 }
 */
export function measureWaterfallSaving(timings: FetchTimings): {
  sequential: number;
  parallel: number;
  savingMs: number;
  savingPct: number;
} {
  const sequential = timings.durations.reduce((a, b) => a + b, 0);
  const parallel = Math.max(...timings.durations);
  const savingMs = sequential - parallel;
  const savingPct = sequential > 0 ? (savingMs / sequential) * 100 : 0;

  return { sequential, parallel, savingMs, savingPct: Math.round(savingPct * 10) / 10 };
}
