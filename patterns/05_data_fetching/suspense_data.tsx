/**
 * @file suspense_data.tsx
 * @description React 19 `use()` hook patterns for reading Promises and
 * Context inside render, replacing boilerplate useEffect/useState data
 * fetching patterns.
 *
 * React 19 introduces `use(promise)` — a hook that can be called
 * conditionally and inside loops (unlike other hooks).  When the Promise
 * is pending, the component suspends.  When resolved, it returns the value.
 * When rejected, the nearest error boundary catches it.
 *
 * Key differences from useEffect-based fetching:
 * - No loading state boilerplate
 * - No risk of stale closures
 * - Works with server components (the Promise can be serialised)
 * - Composable with Suspense boundaries at any level
 */

import {
  createContext,
  Suspense,
  use,
  useCallback,
  useState,
  type ReactNode,
} from "react";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface Article {
  id: number;
  title: string;
  content: string;
  authorId: number;
}

export interface Author {
  id: number;
  name: string;
  bio: string;
}

// ---------------------------------------------------------------------------
// Mock data layer
// ---------------------------------------------------------------------------

async function delay<T>(value: T, ms: number): Promise<T> {
  await new Promise<void>((r) => setTimeout(r, ms));
  return value;
}

export const articleApi = {
  getArticle: (id: number): Promise<Article> =>
    delay(
      { id, title: `Article ${id}`, content: "Lorem ipsum…", authorId: 42 },
      50
    ),

  getAuthor: (id: number): Promise<Author> =>
    delay({ id, name: `Author ${id}`, bio: "Writes about React" }, 40),
};

// ---------------------------------------------------------------------------
// PATTERN 1 — use() hook for Promise reading
//
// The `use()` hook suspends the component while the Promise is pending and
// returns the resolved value synchronously once resolved.
// ---------------------------------------------------------------------------

/**
 * Renders an article using the React 19 `use()` hook.
 *
 * The caller is responsible for starting the fetch (render-as-you-fetch).
 * This component simply reads the Promise — it does not initiate the fetch.
 *
 * @example
 * const articlePromise = articleApi.getArticle(1);
 * <Suspense fallback={<p>Loading…</p>}>
 *   <ArticleView articlePromise={articlePromise} />
 * </Suspense>
 */
export function ArticleView({
  articlePromise,
}: {
  articlePromise: Promise<Article>;
}): ReactNode {
  // use() suspends until articlePromise resolves
  const article = use(articlePromise);

  return (
    <article>
      <h1>{article.title}</h1>
      <p>{article.content}</p>
    </article>
  );
}

// ---------------------------------------------------------------------------
// PATTERN 2 — Conditional use() (unique to the use() hook)
//
// Unlike other hooks, use() can be called conditionally.
// This enables patterns like "only load author if the article is loaded".
// ---------------------------------------------------------------------------

/**
 * Renders an article with an optional author section.
 * The author Promise is only read if `showAuthor` is true — which is only
 * valid because `use()` allows conditional calls.
 *
 * @example
 * const articlePromise = articleApi.getArticle(1);
 * const authorPromise = articleApi.getAuthor(42);
 * <Suspense fallback={<p>Loading…</p>}>
 *   <ArticleWithAuthor
 *     articlePromise={articlePromise}
 *     authorPromise={authorPromise}
 *     showAuthor={true}
 *   />
 * </Suspense>
 */
export function ArticleWithAuthor({
  articlePromise,
  authorPromise,
  showAuthor,
}: {
  articlePromise: Promise<Article>;
  authorPromise: Promise<Author>;
  showAuthor: boolean;
}): ReactNode {
  const article = use(articlePromise);

  // ✅ Conditional use() — only valid with the use() hook, not useSomething()
  const author = showAuthor ? use(authorPromise) : null;

  return (
    <article>
      <h1>{article.title}</h1>
      {author && (
        <aside>
          <strong>{author.name}</strong>
          <p>{author.bio}</p>
        </aside>
      )}
      <p>{article.content}</p>
    </article>
  );
}

// ---------------------------------------------------------------------------
// PATTERN 3 — use() with Context
//
// use() can also read React Context (like useContext) but unlike useContext
// it can be called conditionally.
// ---------------------------------------------------------------------------

export interface ThemeContextValue {
  primaryColor: string;
  isDark: boolean;
}

export const ThemeContext = createContext<ThemeContextValue>({
  primaryColor: "#0070f3",
  isDark: false,
});

/**
 * Reads the ThemeContext using use() instead of useContext().
 * Functionally equivalent for non-conditional calls, but use() is more
 * versatile when you need conditional context reading.
 *
 * @example
 * <ThemeContext.Provider value={{ primaryColor: "#ff0000", isDark: true }}>
 *   <ThemedButton label="Click me" />
 * </ThemeContext.Provider>
 */
export function ThemedButton({ label }: { label: string }): ReactNode {
  // use() works with Context — same as useContext but callable conditionally
  const theme = use(ThemeContext);

  return (
    <button
      style={{
        background: theme.primaryColor,
        color: theme.isDark ? "#fff" : "#000",
        border: "none",
        padding: "8px 16px",
        borderRadius: 4,
        cursor: "pointer",
      }}
    >
      {label}
    </button>
  );
}

// ---------------------------------------------------------------------------
// PATTERN 4 — Suspense with error boundary and retry
//
// use() throws the rejection as an error that the nearest error boundary
// catches.  Combine with a retry mechanism to recover from transient errors.
// ---------------------------------------------------------------------------

export interface SuspenseResourceProps<T> {
  promise: Promise<T>;
  render: (data: T) => ReactNode;
  loadingFallback?: ReactNode;
}

/**
 * Generic Suspense wrapper that reads a Promise via use() and renders
 * the result with the provided render function.
 *
 * @example
 * <SuspenseResource
 *   promise={articleApi.getArticle(1)}
 *   render={(article) => <h1>{article.title}</h1>}
 * />
 */
export function SuspenseResource<T>({
  promise,
  render,
  loadingFallback = <span aria-busy="true">Loading…</span>,
}: SuspenseResourceProps<T>): ReactNode {
  return (
    <Suspense fallback={loadingFallback}>
      <ResourceReader promise={promise} render={render} />
    </Suspense>
  );
}

function ResourceReader<T>({
  promise,
  render,
}: {
  promise: Promise<T>;
  render: (data: T) => ReactNode;
}): ReactNode {
  const data = use(promise);
  return render(data);
}

// ---------------------------------------------------------------------------
// PATTERN 5 — Triggering refetch by replacing the Promise
//
// Since use() reads whatever Promise it receives, "refetching" is simply
// replacing the Promise reference in state.
// ---------------------------------------------------------------------------

/**
 * Hook that manages a refetchable data source using the React 19 use() pattern.
 *
 * Calling `refetch()` creates a new Promise (starting a new request) and
 * updates state.  Components reading via use() will suspend and re-resolve.
 *
 * @example
 * const { promise, refetch } = useRefetchable(() => articleApi.getArticle(1));
 * <Suspense fallback={<p>Loading…</p>}>
 *   <ArticleView articlePromise={promise} />
 * </Suspense>
 * <button onClick={refetch}>Refresh</button>
 */
export function useRefetchable<T>(
  fetcher: () => Promise<T>
): { promise: Promise<T>; refetch: () => void } {
  const [promise, setPromise] = useState<Promise<T>>(() => fetcher());

  const refetch = useCallback(() => {
    setPromise(fetcher());
  }, [fetcher]);

  return { promise, refetch };
}
