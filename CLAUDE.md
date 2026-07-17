# Mongozel

A MongoDB GUI (Compass-style) built with Nuxt 4, Vue 3, Nuxt UI 4, and Tailwind CSS 4.

## Code standards

Apply these to every change, unprompted — not only when asked:

- Write senior-level code quality.
- Use descriptive names — no abbreviations like `col`, `conn`, `c` in non-trivial scopes.
- Do not compress code: separate distinct blocks (guards, fetch, act) with blank lines so code reads as paragraphs.
- When something is complicated, make it simple and easy to follow.
- No comments for obvious things — comment only what the code cannot say (constraints, non-obvious semantics, "why").
- Follow Vue / Nuxt / Nuxt UI best practices: composables for reusable logic, `useState` for shared state, reactive `useFetch` options, auto-imports.
- Follow accessibility and HTML-semantics best practices: real `ul`/`li` lists, `<time>`, `nav`/`aside`/`main`, complete ARIA patterns (`aria-expanded`, `aria-current`, `role="status"` on loading regions, full tablist/tab/tabpanel wiring), keyboard support, pointer cursor only on enabled interactive elements.
- Extract reusable components and composables when there is a real reuse case or a clear single responsibility — not speculatively.
- Pure logic lives in `app/utils/` (or `shared/utils/`), not inside components.

## Workflow

After each change:

1. Run `npx nuxt typecheck` and make it pass.
2. Self-review the diff against the standards above — fix violations before finishing.
3. State in the summary that the standards review ran and what it changed or confirmed.
