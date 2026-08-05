# Mongozel

A MongoDB GUI (Compass-style) built with Nuxt 4, Vue 3, Nuxt UI 4, and Tailwind CSS 4.

Human contributors read the same architecture and workflow rules in `CONTRIBUTING.md` — the two files must stay in sync when either changes.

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

## Architecture

- The wire contract's single source of truth is the zod schemas in `shared/api/schemas/`. Request types are `z.input` of those schemas (exported from `shared/api/types.ts`, the one import path for contract types — `#shared/api/types`); handlers see `z.output`. When adding a request field, change the schema — never a hand-written interface.
- `app/` may import contract *types* only. Value-importing zod or `shared/api/schemas` under `app/` fails `scripts/check-boundaries.mjs`. In request schemas, never use `.catch()` (it degrades `z.input` to `unknown`); express leniency as `.default()` plus a clamping `.transform()`.
- New server endpoints go through `defineMongoHandler` (`server/utils/define-mongo-handler.ts`): schema validation before connecting, driver errors mapped by `server/utils/driver-error.ts`. Handler-authored `createError`s (404s, guards) pass through. The exception is an endpoint that must not connect (`connection-disconnect`, which closes the pooled client): a plain handler, still validating through `readValidatedRequestBody` (`server/utils/validated-body.ts`).
- On the client, every endpoint URL and request body lives in `useDocumentsApi`; the target comes from `useCollectionContext` (provided by `pages/connections/[id].vue`), not props. Write methods refuse in read-only mode.
- Shared `useState` keys live in `app/composables/`, never inline in components.
- Connecting is always user-initiated: a connection the user disconnected keeps `disconnected: true` in the saved record, and `pages/connections/[id].vue` does not fetch while it is set — via `enabled` on the databases fetch, so a pasted or bookmarked collection URL, a reactive refetch, or another browser tab cannot reopen a closed cluster. Clearing the flag — what `touch`/`save` do — is what starts the fetch. `usePersistedList` reloads on the `storage` event, so its lists stay in sync across tabs.
- The raw connection URI may carry credentials: it goes in POST bodies only — never URLs, cache keys, or logs. Cache keys use `connectionId` + `fnv1aHash(uri)`.
- The relaxed-EJSON wrapper convention (`$`-prefixed first key) is interpreted only by `shared/utils/ejson-introspect.ts` — never re-implement the check.
- Components live in feature directories under `app/components/`: `base/` (feature-agnostic primitives), `connections/`, `workspace/` (sidebar + tab strips), `documents/` (the documents view and its write modals), `document-view/` (the field and JSON tree renderers — shared with the aggregation preview), `indexes/` (the index list and its create/drop modals), `query/`, `aggregations/`, `saved-queries/` (the save and pick popovers shared by the query bar and the pipeline editor), `settings/`. Component *names* stay flat (`<DocumentCard>`, not `<DocumentsDocumentCard>`) because filenames already carry the feature; that is what `components: [{ path: "~/components", pathPrefix: false }]` in `nuxt.config.ts` buys. That entry replaces Nuxt's default scan, so any directory added outside `~/components` must be listed there too.
- A component used by two features belongs in `base/` (feature-agnostic) or in the directory of the thing it renders (`document-view/`), never duplicated.

## Workflow

After each change:

1. Run `npm run check` (typecheck + unit tests + schema-boundary guard) and make it pass.
2. Self-review the diff against the standards above — fix violations before finishing.
3. State in the summary that the standards review ran and what it changed or confirmed.
