# Mongozel — Final Architecture Decision

## 1. The call: Sealed Contract, with targeted grafts

All three judge lenses ranked **Sealed Contract** first (8 / 8 / 8.5), for the same reason from three angles: it is the only design that fixes verified defects — the unmapped raw-500s in `delete.post.ts` and `databases.post.ts`, the ~250 lines of copy-pasted mutation skeleton, the ~140-line server prologue, the decorative request types — rather than relocating files, and it does so with zero file-move churn and per-commit shippability. The judges' disagreement was not about the ranking but about Sealed Contract's weakest plank (zod: "plain readers first" vs "z.input landmine" vs "it's the blessed h3 idiom") and about two contested steals (the aggregate route move and ESLint boundary rules). Section 3 rules on each of those explicitly; Feature Slices' directory restructure is deferred as plan-of-record, and Domain Kernel's test-first discipline is adopted wholesale as Phase 1.

## 2. Grafts and rejections

### Grafted in (judge-flagged, composes cleanly)

| Steal | Source | Where it lands |
|---|---|---|
| Characterization tests **before** any refactor (vitest, node env, `#shared` alias) for `withStoredBsonTypes`, `documentsToCsv`, `insertQueryClause`/`splitBeforeClosingBrace`, `parseShellValueText` | Domain Kernel | Phase 1 — flagged by all three judges as the single best risk-reduction idea |
| `EjsonValue` union type as the one narrowing point for relaxed-EJSON payloads | Domain Kernel | ~~Folded into `shared/utils/ejson-introspect.ts` (Phase 5)~~ Dropped in the final review — no consumer materialized; reintroduce it in the same commit as its first real consumer |
| `createPipelineStageIds()` factory replacing the module-global `nextPipelineStageId` counter (`app/utils/aggregation.ts:21` — verified) | Domain Kernel | Phase 0 |
| Stop `time.ts` mutating the global dayjs `en` locale at import time (verified at lines 9–25) | Domain Kernel | Phase 0 |
| Rename the two same-named `isPlainDocument` helpers (`bson-types.ts` live-BSON check vs `csv.ts` wrapper check) | Domain Kernel | Phase 0 (rename) + Phase 5 (the csv copy is deleted outright) |
| Boundary **grep guard script** instead of review discipline | Domain Kernel (generalized per migration judge) | Phase 2 — fails the build on zod value-imports under `app/` |
| `useDocumentsViewPreferences` adopting the two inline `useState` keys (`CollectionDocuments.vue:17` and `:187` — verified) | Feature Slices | Phase 0 |
| Split `query-shortcuts.ts` along the QueryField seam (field hub + type inference beside ejson; caret math stays query-side) | Feature Slices (same seam independently found by Domain Kernel) | Phase 5 — fixes the verified `document-skeleton.ts` → query-bar import inversion |
| Extract `SidebarFavoriteQueryRow.vue` to match the existing `SidebarCollectionRow` precedent | Feature Slices | Phase 0 |
| Rename `QueryEditor.vue` → `ShellSyntaxEditor.vue` (generic highlight-overlay primitive, ~3 call sites) | Feature Slices | Phase 6 |
| Feature directories as documented plan-of-record for when the components dir outgrows the prefix convention (~50+ files), **with the corrected config note**: a `components:` array replaces Nuxt's default scan, so `~/components` must stay listed during any future migration | Feature Slices | CLAUDE.md note, Phase 6 |

Two additions of my own, both riding on work the plan already touches:

- **Export-sort bug fix**: `exportDocuments` sends `activeSort` while the visible list uses `effectiveSort` (`activeSort || defaultSortText`) — exported order silently differs from on-screen order when the settings default sort is active. One-line fix, Phase 0.
- **Credentials out of cache keys**: the payload-cache key embeds the raw URI (`CollectionDocuments.vue:129-132`), and `useAggregationPreview`'s LRU keys stringify the whole request. Saved connections already carry an `id` (`useConnections.ts`), and `identity-color.ts` already has an FNV-1a hash — key on `connectionId` + `fnv1a(uri)` instead. Lands with Phase 4, where those keys are being rebuilt anyway.

### Rejected (and why)

- **Feature-directory restructure now** (Feature Slices' core move) — deferred, not adopted. Two of three judges found the ~50-file `git mv` buys navigation that a 31-file dir with a working prefix convention doesn't urgently need, and its two genuinely valuable moves (collection context, mutation composable) ship here without it. Its Step-1 config snippet was also broken as written (would have unregistered all 31 components).
- **`shared/domain` kernel + ~15 re-export facades** (Domain Kernel's core move) — rejected unanimously via ranking. Permanent double indirection that tunnels under Nuxt's signature auto-import affordance, to reorganize what the subsystem analysis called the healthiest code in the repo.
- **Moving `aggregate.post.ts` to `/api/aggregations/preview`** — rejected, 2-of-3 judges called it gratuitous URL churn. Revisit only if the API ever gains a second consumer.
- **Splitting `shared/types/database.ts` into four per-feature files** — rejected as ceremony for a 116-line contract; it becomes a thin re-export shim over `shared/api/types.ts` instead, so every existing `import type` site keeps compiling.
- **ESLint `import/no-restricted-paths`** — rejected. The project has no ESLint; standing up a linter to guard one boundary is heavier than a 30-line grep in the `check` script. Revisit if ESLint arrives for other reasons.
- **Nuxt Layers and a server repository layer** — concur with the proposals' own rejections: multi-app machinery and second-datastore indirection with no payoff at 8,300 lines.

## 3. Rulings on the contested points inside Sealed Contract

**Zod: yes, with three corrections.** The framework-fit judge is right that schema-derived validation is the current h3/Nitro idiom, and the contract is only "sealed" if types and runtime checks are one artifact. But the other two judges' caveats become rules:

1. **Client request types are `z.input`, handler types are `z.output`.** Never use `.catch()` in request schemas — its input type degrades to `unknown` and would gut the client's `satisfies`/`computed<FindDocumentsRequest>` checks. Preserve today's leniency with `.default()` + clamping `.transform()`: `limit: z.number().int().default(20).transform((n) => Math.min(Math.max(n, 1), 500))` gives `z.input` = `number | undefined`, `z.output` = `number`. One deliberate tightening is accepted: garbage that today silently coerces (`limit: "abc"` → 20) will 400 with a clear message — fine, this client is the API's sole consumer.
2. **Use h3's `readValidatedBody`** inside the wrapper, not a hand-rolled `readBody` + `safeParse`.
3. **The client bundle is guarded by tooling, not review**: `scripts/check-boundaries.mjs` fails `npm run check` on any value-import of zod or `#shared/api/schemas` under `app/`. Note `shared/api/` is deliberately *outside* Nuxt's auto-scanned `shared/utils`/`shared/types`, so schemas can only ever be imported explicitly.

**The find read path stays `useFetch` — stated honestly.** The framework judge caught Sealed Contract's internal contradiction ("the ONLY $fetch call sites" vs keeping the find `useFetch`). Ruling: `useDocumentsApi` owns every request *body* and every mutation/export/preview *call*; the find **read** keeps its reactive `useFetch` in `CollectionDocuments` because the computed-key payload cache is load-bearing — but its body comes from `documentsApi.findDocumentsBody(...)`, so the future connection-registry swap still touches one file.

**The teleport worry is dropped.** Vue's `inject` resolves through the component tree, which `Teleport` preserves — modals are safe. The real (small) risk is future components mounted outside the page tree, which the throwing inject helper surfaces immediately.

## 4. Target structure

```
shared/
  api/                              # NEW — the sealed wire contract (NOT auto-scanned; explicit imports only)
    schemas/
      collection.ts                 #   collectionRequestSchema { uri, db, collection } — zod base
      documents.ts                  #   find/insert/update/update-many/delete/delete-many/export;
                                    #   the _id field's EJSON.deserialize becomes a .transform here
      aggregate.ts                  #   stage array + sampleSize clamp, reusing aggregation-stages guards
      databases.ts                  #   { uri }
    types.ts                        #   z.input request aliases + response interfaces (DocumentsPage, ...)
  types/
    database.ts                     # thin re-export of shared/api/types — existing import-type sites untouched
  utils/                            # auto-imported isomorphically — unchanged residents plus one new module
    shell-value-text.ts             #   unchanged — the one shell-syntax parser
    aggregation-stages.ts           #   unchanged — operator catalog + guards
    ejson-introspect.ts             #   NEW — single home of the "$-prefixed key" wire convention:
                                    #   EjsonValue union, bsonTypeOf, ejsonTypeName,
                                    #   isEjsonWrapperDocument, ejsonScalarText

server/
  api/
    databases.post.ts               # ~15 lines on the wrapper — driver errors finally mapped
    documents/*.post.ts             # 8 handlers, 10–30-line bodies; aggregate keeps its
                                    # res-close AbortSignal wiring inside its own body
  utils/
    define-mongo-handler.ts         # NEW — readValidatedBody(schema) → mongoClientFromBody → run()
                                    #   → driverErrorToHttpError; the POST-credentials comment lives here, once
    driver-error.ts                 # NEW — ONE taxonomy: 400 parse/query · 404 missing · 409 code-11000
                                    #   · 502 network · 504 code-50, unit-tested with synthetic driver errors
    find-options.ts                 # NEW — filter/project/sort parsing (was duplicated find/export verbatim)
    mongodb.ts                      # unchanged — URI-keyed client pool
    bson-types.ts                   # unchanged; isPlainDocument renamed isLiveBsonDocument
    csv.ts                          # consumes ejson-introspect; its private isPlainDocument/cellText deleted
    shell-object.ts                 # unchanged — createError adapters over the shared parser
                                    # document-request.ts DELETED — replaced by schemas

app/
  composables/
    api/
      useCollectionContext.ts       # NEW — provide/inject of reactive { connectionId, uri, db, collection };
                                    #   required-inject helper throws with a clear message
      useDocumentsApi.ts            # NEW — every endpoint URL + request body lives here and only here
      useApiMutation.ts             # NEW — pending/error/toast/onSuccess skeleton (replaces 6 copies)
    useDocumentsViewPreferences.ts  # NEW — adopts 'documents-page-size' / 'documents-view-mode'
    useAggregationPreview.ts        # same LRU/debounce/abort engine; bodies via useDocumentsApi;
                                    #   cache keys use connectionId + uri hash, not the raw uri
    ...                             # remaining 13 composables unchanged
  components/                       # flat dir KEPT (feature dirs deferred); three deltas:
    ShellSyntaxEditor.vue           #   renamed from QueryEditor.vue
    SidebarFavoriteQueryRow.vue     #   NEW — extracted from CollectionsSidebar's inline <li>
    ...                             #   DocumentCard + 4 modals lose uri/db/collection props and all $fetch code
  utils/
    query-fields.ts                 # NEW — QueryField hub, queryFieldTypeOf (delegates to ejson-introspect),
                                    #   sortQueryFields, queryFieldsFromSamples
    query-clause-insertion.ts       # NEW — insertQueryClause, insertQueryValueClause, VALUE_TEMPLATES
                                    #   (query-shortcuts.ts DELETED; ejson-type.ts DELETED)
    ejson.ts                        # display half only (text-doc-* classes), delegates to ejson-introspect
    aggregation.ts                  # createPipelineStageIds() factory instead of module-global counter
    time.ts                         # named dayjs locale — no global "en" mutation
    ...                             # remaining utils unchanged

tests/
  unit/*.test.ts                    # NEW — vitest, node env; explicit `import { it } from "vitest"` (no globals)
scripts/
  check-boundaries.mjs              # NEW ~30 lines — no zod value-imports under app/; shared/ stays isomorphic
vitest.config.ts                    # NEW — aliases: #shared → ./shared, ~ → ./app
package.json                       # + zod, vitest; scripts: "test", "check" (typecheck + tests + boundaries)
```

## 5. Migration plan

Every phase leaves `npx nuxt typecheck` green and the app shippable. E2E gates use the existing mongodb-memory-server + Playwright flow.

**Phase 0 — Independent hygiene (half a day; six standalone commits, any order)**
1. Fix the export-sort bug: `exportDocuments` in `CollectionDocuments.vue` sends `effectiveSort.value` instead of `activeSort.value`.
2. `app/composables/useDocumentsViewPreferences.ts` adopts the `documents-page-size` (line 17) and `documents-view-mode` (line 187) `useState` keys out of `CollectionDocuments.vue`.
3. `app/utils/aggregation.ts`: replace `let nextPipelineStageId` with an exported `createPipelineStageIds()` factory; `CollectionAggregations.vue` owns an instance.
4. `app/utils/time.ts`: register a named dayjs locale (e.g. `en-short`) applied per call, instead of mutating the global `en` locale at import time.
5. Extract `SidebarFavoriteQueryRow.vue` from `CollectionsSidebar.vue`'s inline "My queries" `<li>` markup (~L204–219).
6. Rename `isPlainDocument` → `isLiveBsonDocument` in `server/utils/bson-types.ts`.

**Phase 1 — Test harness and characterization tests (1 day)**
1. `npm i -D vitest`; add `vitest.config.ts` (node environment, `#shared` → `./shared` and `~` → `./app` aliases).
2. `tests/unit/` characterization tests against **current** code paths: `withStoredBsonTypes` ("unchanged Long stays Long", "renamed field loses stored type"), `documentsToCsv` (flattening, `$oid`/`$date` cells), `insertQueryClause`/`insertQueryValueClause`/`splitBeforeClosingBrace` caret math, `parseShellValueText`'s four outcomes, `collectFieldSamples`/`documentIdentityKey`.
3. `package.json`: `"test": "vitest run"`. Tests import vitest explicitly, so `nuxt typecheck` stays clean without globals wiring.

**Phase 2 — Sealed server contract (2–3 days)**
1. Add zod. Create `shared/api/schemas/*` mirroring today's accepted inputs exactly (leniency via `.default()` + clamp `.transform()`; no `.catch()`). `shared/api/types.ts` exports `z.input` request aliases plus the response interfaces; `shared/types/database.ts` becomes a re-export shim. Typecheck green, zero behavior change shipped.
2. Add `scripts/check-boundaries.mjs` and `"check": "nuxt typecheck && vitest run && node scripts/check-boundaries.mjs"`.
3. `server/utils/driver-error.ts`: merge the three mappers (`writeErrorToHttpError`'s 11000→409, find/export's inline query→400, `pipelineRunErrorToHttpError`'s network→502 and code-50→504) into one, with table-driven unit tests using synthetic `MongoServerError`/network errors — this pins the user-facing message strings the migration judge worried about.
4. `server/utils/define-mongo-handler.ts` built on `readValidatedBody`.
5. Migrate handlers one commit each: `delete.post.ts` **first** (this fixes the verified raw-500 leak — `deleteOne` at lines 13–16 has no driver-error mapping today; verify delete, missing-`_id` 404, and unreachable-cluster 502 against mongodb-memory-server), then `databases.post.ts` (the other unmapped handler), `insert`, `update` (preserving the `findOne({promoteValues:false})` + `withStoredBsonTypes` two-step — Phase 1 tests guard it), `update-many`, `delete-many`, then `find` + `export` sharing new `server/utils/find-options.ts`, then `aggregate` **last** (AbortSignal wiring stays in its body).
6. Delete `server/utils/document-request.ts` once unconsumed; the `_id` `EJSON.deserialize` becomes a `.transform` in `shared/api/schemas/documents.ts`. Run the E2E flow.

**Phase 3 — One client write path (1–2 days)**
1. `app/composables/api/useApiMutation.ts` (pending ref, `fetchErrorMessage`, success toast, `onSuccess`).
2. Convert the six sites one commit each: `DocumentCard.saveUpdate` (L135–173), `DocumentInsertModal.save`, `DocumentDeleteModal` confirm + undo-insert, `DocumentsBulkUpdateModal.updateMatching`, `DocumentsBulkDeleteModal.deleteMatching`, `CollectionDocuments.exportDocuments`. Props and request bodies untouched; emitted `updated`/`changed`/`saved` events kept so the `refresh()` wiring doesn't move. `FetchErrorLike` casts disappear from components.

**Phase 4 — Collection context and the API layer (2 days)**
1. `useCollectionContext.ts`: symbol `InjectionKey` carrying **reactive** `{ connectionId, uri, db, collection }` (computeds — one component instance serves all tabs, so values change without remount). Provided by `pages/connections/[id].vue` (`connection.id` and `connection.uri` are already in scope there); the inject helper throws if no provider.
2. `useDocumentsApi.ts`: injects the context; owns every endpoint URL and body — `findDocumentsBody()`, `insertDocument()`, `updateDocument()`, `deleteDocument()`, `updateMany()`, `deleteMany()`, `exportDocuments()`, `aggregatePreviewBody()`.
3. Convert one component per commit — `DocumentCard`, the four modals, `CollectionAggregations`, then `CollectionDocuments` — dropping `uri`/`db`/`collection` props as each converts. The find `useFetch` keeps its computed key but the key becomes `documents:${connectionId}:${fnv1aHash(uri)}:...` (hash already in `app/utils/identity-color.ts`) — credentials leave `nuxtApp.payload.data`. `useAggregationPreview`'s LRU keys get the same treatment.
4. Optional hardening: `useDocumentsApi` write methods refuse when `settings.readOnly` — a single enforcement point behind the per-component affordance hiding.
5. Full E2E pass — every request-building path changed.

**Phase 5 — One home for the wire format (1 day)**
1. `shared/utils/ejson-introspect.ts`: `EjsonValue` union, `bsonTypeOf`, `ejsonTypeName`, `isEjsonWrapperDocument`, `ejsonScalarText`. **Atomic commit per symbol family** — `app/utils` and `shared/utils` are both auto-scanned, and a same-named function in both mid-move resolves ambiguously.
2. `app/utils/ejson.ts` keeps only the Tailwind display half and delegates; delete `app/utils/ejson-type.ts`; `server/utils/csv.ts` consumes the shared module and deletes its private `isPlainDocument` and `$oid`/`$date` `cellText` branches.
3. Split `query-shortcuts.ts` into `app/utils/query-fields.ts` and `app/utils/query-clause-insertion.ts`; delete the original. Update the explicit `import type` sites (`DocumentCard.vue:5` and friends — typecheck lists them). `document-skeleton.ts`/`document-shell-text.ts` now import the field hub, not a query-bar module.

**Phase 6 — Polish and guardrails (half a day)**
1. Rename `QueryEditor.vue` → `ShellSyntaxEditor.vue` (~3 call sites).
2. CLAUDE.md additions: schemas in `shared/api/` are the wire's single source of truth; `app/` imports contract *types* only; new endpoints go through `defineMongoHandler`; state keys live in `app/composables/`; run `npm run check`. Record the deferred feature-directories plan (with the components-scan correction).
3. Sweep: the POST-credentials comment now lives once in the wrapper; no stray `FetchErrorLike` casts. Final `npm run check` + E2E.

Total: roughly 7–9 working days, spreadable between feature work since every phase ships independently.

## 6. Top 5 if you only do part of it

1. **Phase 2, steps 3–5 through `delete` + `databases`** — the unified error mapper and wrapper, migrating the two unmapped handlers. This is the only part fixing user-visible bugs. If you want it dependency-free, the wrapper works with plain typed readers; zod is the most safely deferrable piece of the whole plan.
2. **Phase 4 — `useCollectionContext` + `useDocumentsApi`** — kills the 7-component uri drill, gets credentials out of cache keys, and turns the planned server-side connection registry into a one-file client change.
3. **Phase 3 — `useApiMutation`** — deletes ~250 lines of copy-pasted fetch handling and gives every future mutation a paved road.
4. **Phase 1 — characterization tests** — do this *before* item 1 if you do item 1; standalone, it pins the app's most regression-prone logic (`withStoredBsonTypes`, caret math, CSV) for the first time.
5. **Phase 0 — the hygiene batch** — an afternoon: a real user-facing bug fix (export sort), the state-key ownership hole, the stage-id counter, the dayjs global.

## 7. Honest risks and costs

- **Zod discipline is now load-bearing.** The `z.input`-for-clients / no-`.catch()` rule and the bundle guard must actually be followed; the grep script catches value-imports, but a schema written with the wrong leniency still ships a behavior change. Mitigation: schemas mirror current handlers field-by-field in step 2.1, verified by typecheck before any handler migrates.
- **The unified error mapper can change toast/UAlert strings.** The `driver-error.ts` unit tests pin the mapping, but eyeball the E2E failure paths (bad filter, duplicate key, unreachable cluster, preview timeout) once before and after Phase 2.
- **Phase 4 converts every request-building path.** A missed conversion produces runtime 400s, not compile errors — the throwing inject helper and the E2E gate are the nets. This is the phase to do slowly, one component per commit.
- **Auto-import ambiguity during Phase 5.** Same-named functions briefly existing in both `app/utils` and `shared/utils` resolve silently; moves must be atomic and typecheck-gated.
- **The aggregate handler is fragile by design.** Its abort wiring (res `close` + `writableEnded`, per MEMORY) must stay in its body; it migrates last, and cancellation gets a manual check.
- **New dependencies**: zod (server-side runtime; ~13 kB gz *if* it ever leaked to the client — the guard script makes that a build failure) and vitest (dev-only). First test infrastructure in the project; the vitest `#shared` alias duplicates Nuxt's and is a known one-line bitrot risk.
- **Effort is real**: ~1.5 weeks solo including E2E gates. The compensation is that no step is a big bang and nothing blocks feature work between phases.

## 8. Explicitly out of scope — and what this migration does for it

- **Per-tab query/pipeline state loss** (high severity) and the **god components** (`CollectionDocuments.vue` ~390L, `DocumentFieldNode.vue` 432L) are untouched, by consensus of all three designs' own scoping. They are the next architecture pass — and it gets materially easier after this one: tab-state ownership will sit on a single API layer instead of eight interleaved concerns, and `CollectionDocuments` will already have shed its fetch plumbing, inline state keys, and prop threading.
- **Credentials in every POST body** remains the transport until the MEMORY-planned server-side connection registry ships. This migration is what makes that ship cheaply: the swap becomes one change in `useCollectionContext`/`useDocumentsApi` plus one schema field, instead of a nine-component surgery. The interim harm is also reduced now that raw URIs no longer appear in payload-cache or LRU keys.
- **Export streaming** (100k-document in-memory buffering) stays as-is — low severity for a local tool; revisit if exports grow.
