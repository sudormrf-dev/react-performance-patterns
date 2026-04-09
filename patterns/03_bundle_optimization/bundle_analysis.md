# Bundle Analysis Guide

Understanding your JavaScript bundle is the prerequisite for any code-splitting strategy.
The React 19 Compiler reduces re-renders; bundle analysis reduces initial load time.
Both matter.

## Tools

| Tool | Command | When to use |
|------|---------|-------------|
| `rollup-plugin-visualizer` | `vite build --mode analyze` | Vite projects |
| `@next/bundle-analyzer` | `ANALYZE=true next build` | Next.js projects |
| `webpack-bundle-analyzer` | `webpack --profile --json > stats.json` | webpack projects |
| `source-map-explorer` | `npx source-map-explorer dist/**/*.js` | Any bundler |
| `bundlephobia` | https://bundlephobia.com | Before adding a new dep |

## Setting up `rollup-plugin-visualizer` in Vite

```ts
// vite.config.ts
import { visualizer } from "rollup-plugin-visualizer";

export default defineConfig({
  plugins: [
    react(),
    visualizer({
      filename: "dist/stats.html",
      open: true,          // auto-open in browser
      gzipSize: true,      // show gzip sizes
      brotliSize: true,    // show brotli sizes
    }),
  ],
});
```

Run `vite build` and open `dist/stats.html` to see a treemap of your bundle.

## What to look for

### 1. Duplicate dependencies
Multiple versions of the same library (e.g., `lodash` and `lodash-es`) inflate
the bundle. Look for near-identical module names at different paths.

**Fix:** `npm dedupe` or explicit `resolve.alias` in Vite.

### 2. Unexpectedly large transitive deps
A small utility you import might drag in a 200 KB parser you never use.

**Fix:** Use `sideEffects: false` in the dep's `package.json`, or switch to a
lighter alternative found via bundlephobia.

### 3. Entire icon libraries loaded eagerly
```ts
// ❌ Loads every icon (often 1 MB+)
import * as Icons from "react-icons/fa";

// ✅ Tree-shaken — only the icons you import
import { FaHome, FaUser } from "react-icons/fa";
```

### 4. Moment.js locales (classic example)
Moment.js bundles all locales by default (~300 KB). Use `date-fns` or
configure webpack's `ContextReplacementPlugin`.

### 5. Heavy polyfills for modern browsers
If your target is `ES2022+`, you don't need `core-js` polyfills for most
APIs. Check your `browserslist` config.

## Target budgets (gzip)

| Chunk | Good | Acceptable | Needs work |
|-------|------|------------|------------|
| Initial JS | < 100 KB | < 250 KB | > 250 KB |
| Route chunk | < 50 KB | < 100 KB | > 100 KB |
| Vendor chunk | < 150 KB | < 300 KB | > 300 KB |

## Decision tree: should I split this?

```
Is the component rendered on EVERY page?
├── Yes → Keep in main bundle
└── No
    ├── Is it rendered above the fold on first load?
    │   ├── Yes → Keep in main bundle
    │   └── No → Lazy-load it
    └── Is it gated behind a feature flag or role?
        ├── Yes → Use FeatureGate pattern (see code_splitting.tsx)
        └── No  → Lazy-load at route boundary
```

## Measuring impact

Before and after any bundle optimization, compare:

1. **Lighthouse** `Performance` score (focus on LCP and TTI)
2. **Network waterfall** in Chrome DevTools — look for sequential script loads
3. **Coverage tab** — red = unused code downloaded on this page

A well-split React 19 app typically achieves:
- Initial bundle < 100 KB gzip
- Each route chunk < 50 KB gzip
- 0 unused bytes from large icon or date libraries
