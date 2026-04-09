# Contributing to react-performance-patterns

Thank you for helping make this resource better for the React community!

## What we're looking for

- New patterns that highlight React 19 Compiler capabilities or limitations
- Bug fixes in existing examples
- Better explanations in JSDoc comments
- Additional test cases
- Corrections to benchmark data or comparison tables

## Ground rules

1. **TypeScript strict mode is non-negotiable.** Every `.tsx` / `.ts` file must compile without errors under the `tsconfig.json` in the project root.
2. **Self-contained patterns.** Each pattern file must not import from other pattern files. Shared helpers belong in a `utils/` subdirectory within the same pattern folder.
3. **No real external dependencies in pattern code.** If a pattern illustrates a third-party library (e.g., TanStack Virtual), implement a minimal mock inside the file and document the real API in a comment.
4. **Tests required.** Every new utility function or classification helper must have at least one `vitest` test.
5. **JSDoc on every exported symbol.** Include a `@example` block where it aids understanding.

## Adding a new pattern

```
patterns/
└── NN_short_slug/
    ├── my_pattern.tsx     # one pattern per file
    └── README.md          # optional — only if > 200 words needed
```

Keep the pattern number (`NN`) in sequence. Open an issue first if you are unsure where a pattern belongs.

## Development setup

```bash
npm install
npm run typecheck   # must be clean
npm test            # must pass
```

## Pull request checklist

- [ ] `npm run typecheck` exits 0
- [ ] `npm test` exits 0
- [ ] New or changed pattern has JSDoc comment
- [ ] PR description explains the real-world scenario the pattern addresses

## Code of conduct

Be kind. Critique patterns, not people.
