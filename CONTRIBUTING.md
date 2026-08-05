# Contributing to Mongozel

Mongozel is a MongoDB GUI (Compass-style) built with Nuxt 4, Vue 3, Nuxt UI 4, and Tailwind CSS 4. This document is the human-facing guide to the codebase: where things live, the architecture rules that keep the app coherent, and what a pull request must pass.

The same rules also live in [CLAUDE.md](CLAUDE.md), addressed to AI assistants. The two files must stay in sync — when a rule changes in one, change it in the other.

## Project map

- `app/` — the Nuxt client.
  - `pages/` — routes: the connection list (`index.vue`), the workspace (`connections/[id].vue`), and `login.vue`.
  - `components/` — Vue components, grouped into feature directories (see below).
  - `composables/` — reusable client logic and every shared `useState` key.
  - `utils/` — pure client-side logic (formatting, query parsing, draft handling).
- `server/` — the Nitro backend.
  - `api/` — HTTP handlers: `documents/`, `indexes/`, `auth/`, `databases.post.ts`, `health.get.ts`.
  - `middleware/` — the `MONGOZEL_PASSWORD` session gate.
  - `plugins/` — Nitro lifecycle hooks, such as closing idle MongoDB clients.
  - `utils/` — `defineMongoHandler`, driver-error mapping, connection pooling, CSV/EJSON helpers.
- `shared/` — code both sides use.
  - `api/schemas/` — the zod wire schemas, and `api/types.ts` which exports the contract types.
  - `utils/` — pure logic shared between client and server.
- `tests/unit/` — vitest unit tests for the pure-logic modules.
- `scripts/` — `check-boundaries.mjs` (the schema-boundary guard) and `prepare-npm-package.mjs`.

### Component layout

Components live in feature directories under `app/components/`: `base/` (feature-agnostic primitives), `connections/`, `workspace/` (sidebar and tab strips), `documents/` (the documents view and its write modals), `document-view/` (the field and JSON tree renderers, shared with the aggregation preview), `indexes/`, `query/`, `aggregations/`, `saved-queries/` (the save and pick popovers shared by the query bar and the pipeline editor), and `settings/`.

Component *names* stay flat — `<DocumentCard>`, not `<DocumentsDocumentCard>` — because the filenames already carry the feature. That is what `components: [{ path: "~/components", pathPrefix: false }]` in `nuxt.config.ts` buys; the entry replaces Nuxt's default scan, so a component directory added outside `~/components` must be listed there too. A component used by two features belongs in `base/` (when feature-agnostic) or in the directory of the thing it renders (like `document-view/`), never duplicated.

## Architecture rules

### The wire contract lives in zod schemas

The single source of truth for every request shape is the zod schemas in `shared/api/schemas/`. Request types are `z.input` of those schemas, exported from `shared/api/types.ts` and imported from the one contract path, `#shared/api/types`; handlers receive `z.output` (after defaults and transforms). To add a request field, change the schema — never write a hand-written interface for wire data.

Two rules keep the contract honest:

- `app/` may import contract *types* only. A value-import of zod or `shared/api/schemas` anywhere the client bundle can reach fails `scripts/check-boundaries.mjs` (part of `npm run check`).
- Request schemas never use `.catch()` — it degrades `z.input` to `unknown`. Express leniency as `.default()` plus a clamping `.transform()` instead.

### New server endpoints go through `defineMongoHandler`

`server/utils/define-mongo-handler.ts` is the spine of every Mongo endpoint: it validates the body against the schema *before* connecting, connects, runs your handler, and maps driver rejections to HTTP errors via `server/utils/driver-error.ts`. Errors you author with `createError` (404s, guards) pass through untouched. Endpoints are POST throughout, because the connection string may carry credentials and must not appear in URLs.

A mutating endpoint must declare `write: true`, which makes the handler refuse with 403 before validating or connecting when the instance runs with `MONGOZEL_READONLY` set.

The one exception is an endpoint that must *not* connect — `connection-disconnect`, which closes a pooled client. It is a plain `defineEventHandler` that still validates through `readValidatedRequestBody` (`server/utils/validated-body.ts`), the same body-validation step the spine uses, so the 400s stay identical.

### The client API surface is `useDocumentsApi`

On the client, every endpoint URL and request body lives in `app/composables/useDocumentsApi.ts` — components express intent (`insertDocument(text)`), the composable owns the wire. The target (connection, database, collection) comes from `useCollectionContext()`, provided by `pages/connections/[id].vue` — never from props. Write methods refuse when the user's read-only preference is on; that preference is a per-browser seatbelt, and the composable is its one enforcement point. Instance-wide read-only is a separate, server-side control (`MONGOZEL_READONLY`).

### State and secrecy invariants

- Shared `useState` keys live in `app/composables/`, never inline in components.
- Connecting is always something the user asked for. A saved connection the user disconnected carries `disconnected: true`, and `pages/connections/[id].vue` refuses to fetch while it is set (`enabled` on the databases fetch) — a bookmarked or pasted collection URL must not reopen a closed cluster, and neither may another browser tab. Any deliberate use (`touch`, `save`) clears the flag, and clearing it is what starts the fetch. Cross-tab agreement comes from `usePersistedList`, which reloads on the `storage` event, so every list persisted through it syncs across tabs.
- The raw connection URI may carry credentials: it travels in POST bodies only — never in URLs, cache keys, or logs. Cache keys use the credential-free `connectionId` plus `fnv1aHash(uri)` (from `app/utils/identity-color.ts`).
- The relaxed-EJSON wrapper convention — a `$`-prefixed first key marks a BSON-scalar wrapper like `{$oid: "..."}` — is interpreted only by `shared/utils/ejson-introspect.ts`. Never re-implement the check in place.

## Development setup

Requires Node.js 22.19+ / 24.11+ (CI and Docker run 24):

```bash
npm install
npm run dev    # http://localhost:3000
```

For a database to play with, start a local MongoDB:

```bash
docker run -d -p 27017:27017 mongo
```

then connect to `mongodb://localhost:27017` from the UI. Connections are stored in your browser; the server stores nothing.

## Verification: `npm run check`

Every change must pass `npm run check`, which runs three things:

1. `nuxt typecheck` — type-checks the whole app with vue-tsc.
2. `vitest run` — the unit tests in `tests/unit/`.
3. `node scripts/check-boundaries.mjs` — fails if client-reachable code value-imports zod or the wire schemas.

CI (`.github/workflows/ci.yml`) runs exactly this command on every pull request and every push to `main` — if it is green locally, it is green in CI.

## Testing policy

Pure logic gets unit tests in `tests/unit/`, in a file named after the module it covers (`app/utils/format.ts` ↔ `tests/unit/format.test.ts`, `server/utils/driver-error.ts` ↔ `tests/unit/driver-error.test.ts`). Tests run in a plain Node environment (`vitest.config.ts`), which is why testable logic must live in `app/utils/`, `server/utils/`, or `shared/utils/` — not inside components.

Server API handlers, Vue components, and end-to-end flows have little to no automated coverage. Until they do, keep handlers and components thin and push everything decidable into pure modules where a unit test can reach it.

## Pull requests

- Keep the scope small — one concern per PR.
- `npm run check` must be green.
- New pure logic ships with unit tests.
- Follow the code standards in [CLAUDE.md](CLAUDE.md): descriptive names, code that reads as paragraphs, comments only for what the code cannot say, and complete accessibility semantics.
