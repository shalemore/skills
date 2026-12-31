---
name: typescript-engineering
description: Strict TypeScript coding, Effect-first data modeling, static checking (oxfmt, oxlint, ast-grep, tsgo), and AST-driven refactoring standards. Use when writing, reviewing, auditing, or refactoring TypeScript/TSX codebases.
---

# TypeScript Engineering

Write TypeScript that the compiler can prove, a human can read top to bottom, and automated checks
enforce without manual policing.

## Default Execution Gate

- **Auto-fix first, reason second.** After edits, run `oxfmt`, `oxlint --type-aware --fix`, and
  `ast-grep scan --update-all` before diagnosing remaining errors manually.
- **Verify in tiers.** Iterate with fast local checks (`oxfmt`, `oxlint --type-aware --type-check`,
  `tsgo --noEmit`, `ast-grep scan`, targeted unit tests); run the full `audit` gate (`knip`,
  `jscpd`, `cycles.ts`, production build, E2E) for baseline and final sign-off.
- **Search and AST before reading whole files.** Locate symbols and callers with `rg -n` before
  narrowing any signature, and update all call sites in the same commit. Use a one-off `ts-morph`
  codemod (`scripts/codemod.ts`) for repetitive cross-file edits instead of hand-editing or `sed`.

## Type Safety and Boundaries

- **Strict base config.** Inherit `tsconfig.base.json` (`@tsconfig/strictest` with
  `exactOptionalPropertyTypes: false`). Turn `exactOptionalPropertyTypes` on only in code that
  genuinely distinguishes omitted keys from explicit `undefined` (PATCH payloads, persisted state).
- **No assertions as escape hatches.** Never use `as` or `!` to silence the compiler—narrow with
  `typeof`, `in`, `Array.isArray`, discriminated unions, or type predicates. Double assertions
  (`as unknown as T` / `as any as T`) are forbidden (`ast-grep`). A single assertion is allowed only
  when program structure proves a type TypeScript cannot express.
- **Validate untrusted input at the boundary.** Treat files, network payloads, IPC, user settings,
  and query params as `unknown` and decode at entry with Effect `Schema` or a type guard; fall back
  to safe defaults for user-editable inputs that may be corrupted.
- **Derive types; never restate or widen.** Derive types from `typeof schema.Type`, `ComponentProps`,
  `Pick`, or `ReturnType` instead of redeclaring fields. Keep literal unions intact—never widen to
  `string`, `Record<string, ...>`, or `as const satisfies` (`ast-grep`). Lock exhaustive tables at
  compile time with `Record<StrictUnion, ...>`, `Extract`/`Exclude`, or `completeRecord<Union>()`.
  Derive computed constants from base constants rather than repeating magic numbers.
- **One source of truth.** Attach domain metadata (icon, label, route, emphasis) to the single
  registry that defines the entity; when cross-module key dispatch is unavoidable, derive the key
  type directly from the source union.
- **Narrow once at the boundary, then stay narrow.** Resolve `| undefined` and validate shapes at
  entry so inner layers receive settled types—never re-check what callers already narrowed, and
  keep public component/hook boundaries minimal by forwarding unconsumed props.
- **A boolean is not a state.** Model mutually exclusive states as a discriminated union
  (`{ status: "pending" } | { status: "ready"; data: ... }`), never loose booleans plus nullables.
- **No `?.` / `??` chains over domain data.** Model absence once with `Option`, a discriminated
  union, or a boundary default. Reserve `??` for inherently optional external boundaries, and
  extract repeated fallbacks into named constants.
- **Explicit type imports.** Merge imports from the same module, use `import type` for type-only
  imports, and inline `type` specifiers for mixed imports.

## Effect as Standard Library

Use `effect` (`Option`, `Result`, `Match`, `Schema`, collections) instead of hand-rolling helpers.
Keep plain TypeScript where Effect adds no value—pure mappings, formatting, and filenames stay
ordinary functions.

- **Lookups return `Option<A>`.** Fallible lookups (`findX`, `getX`, `parseX`, `detectX`, `firstX`)
  return `Option<A>`, never `A | undefined`.
  - Compose with `Option.fromNullishOr`, `map`, `flatMap`, `filter`, `match`, `firstSomeOf`, `all`,
    and predicates (`contains`, `exists`, `isSome`, `isNone`, `toArray`)—never
    `Option.getOrElse(opt, () => false)` or manual ternary unwrapping (`ast-grep`).
  - Unwrap once at the boundary (`getOrElse`, `getOrUndefined`, `getOrNull`); in JSX use
    `Option.isSome(x) ? <View /> : null` or `Option.toArray(x)`.
  - Keep `| undefined` only at serialization boundaries (`Schema.optional`, RPC/loader outputs), DOM
    props, event callbacks, and values consumed solely with `??`.
- **`Result<A, E>` for synchronous failure.** Return `Result<A, E>` from fallible pure sync code.
  Decode with `Schema.decodeUnknownResult` / `Schema.decodeUnknownOption` instead of wrapping
  `decodeUnknownSync` in `try/catch` (`ast-grep`). Inside async or Effect orchestration, use the
  Effect error channel `E` (or native rejection), keeping `Result` only at data boundaries
  (`Effect.result`).
- **Exhaustive unions with `Match`.** Consume unions with `Match.value(x).pipe(..., Match.exhaustive)`:
  - Object unions: pass the object and use `Match.discriminator("kind")` or `Match.tag`.
  - Literal unions or a single struct's literal field: pass the field value and use `Match.when` /
    `Match.whenOr` (never `Match.discriminator` on a single struct).
  - JSX dispatch inside `Match`: call module-level `renderXxx` helpers instead of inline JSX.
  - Plain `switch` is fine for plain strings or simple two-way branches; union switches must be
    exhaustive.
- **`Schema` as the single validation layer.** Never introduce `zod` (`oxlint`). Encode persisted
  objects with `Schema.encodeSync` / `Schema.fromJsonString` rather than raw `JSON.stringify` (which
  leaks `Option` internals). Use `Schema.OptionFromNullishOr(schema, { onNoneEncoding: null })` when
  persisted state distinguishes `null` from omitted fields, and keep fields readonly unless marked
  `Schema.mutableKey` / `Schema.mutable`.
- **Effect collections and primitives first.** Prefer `Array` (`findFirst`, `findLast`, `getSomes`,
  `dedupe`/`dedupeWith`, `groupBy`, `sort` + `Order`), `Record` (`get`, `getSomes`), `String`,
  `Number` (`clamp`, `round`, `between`), `Predicate`, `Equivalence`, `Data.TaggedEnum`, `HashMap`,
  `HashSet`, `Redacted`, `Config`, and `Duration`. Note: importing `Array` from `effect` shadows the
  global `Array`—use `Array.fromIterable`, `Array.makeBy`, and `Array.isArray`.
- **Keep the Effect runtime at orchestration boundaries.** Reserve `Effect.gen`, `Layer`,
  `ManagedRuntime`, `Semaphore`, `Ref`, `PubSub`, `Schedule`, and `Fiber` for server/main-process
  orchestration that needs concurrency, retries, cancellation, or scoped resources—with one
  `runPromise` / `runMain` boundary per entry point. Client async stays in the UI data layer (e.g.,
  TanStack Query), and simple single-step I/O stays plain `async/await`.

## Code Style, Platform APIs, and Structure

- **Write prose, not puzzles.** Order logic top to bottom. Extract single-purpose helpers when
  nesting exceeds two levels (`eslint/max-depth`). Use domain names (`output`, `job`, `snapshot`,
  `pendingSave`)—avoid generic names (`item`, `data`, `res`, `temp`) outside tiny utilities/loops.
  Split mode-boolean functions into distinct entry points (or a discriminated options union when
  modes share setup), group 4+ positional arguments into a typed options object
  (`eslint/max-params`), and return new values instead of mutating inputs (`eslint/no-param-reassign`).
- **Say which condition you mean.** Compare explicitly (`value !== undefined`, `text.length > 0`).
  Never use `Boolean(value)`, `!!value`, `.filter(Boolean)`, or `cond && <View />` (`ast-grep`), and
  never mix booleans with domain data in one return type.
- **Prefer modern platform APIs before custom utilities.** Check in order:
  1. Platform APIs: `Temporal` (or `effect/DateTime` when `Temporal` types are unavailable),
     `Intl.*`, `toSorted`/`toReversed`/`toSpliced`/`at`/`findLast`, `Map.groupBy`/`Object.groupBy`,
     `replaceAll`, `Object.hasOwn`, `structuredClone`, `Promise.withResolvers`,
     `AbortSignal.timeout`/`any`, `crypto.randomUUID`, `URL`/`URLSearchParams`.
  2. Installed dependencies (`effect`, router/query libs, etc.).
  3. Mature libraries; hand-roll only when nothing fits.
- **KISS, DRY, and minimal side effects.** Extract shared abstractions only on a second real use.
  Derive state during render/memos instead of syncing through effects; reserve effects for external
  I/O and always clean up listeners. Ban manual `useMemo`/`useCallback`/`memo` only when React
  Compiler is enabled (audit with `scripts/audit-react-compiler.ts`).
- **Modern UI, declarative JSX, and Tailwind + `cn`.** For greenfield UI, prefer **SolidJS 2**.
  Build DOM declaratively with JSX. Keep Tailwind classes inline in `className` (never in helper
  strings/maps) so completion and linters work; merge conditional classes with standalone `cn`
  (`import { cn } from "cn"`) and multi-variant recipes with `cva`.
- **Naming, imports, and layout.** Use `kebab-case` for files/folders, `PascalCase` for components,
  `useXxx`/`createXxx` for hooks/primitives, and `UPPER_SNAKE_CASE` for constants. Names must reveal
  side effects (`ensureSession`, not `readSession` when mutating/creating) and omit type prefixes
  (`records`, not `arrRecords`; `StorageAdapter`, not `IStorageAdapter`—enforced by `ast-grep`).
  Organize by feature (`features/<feature>`), shared helpers in `lib`, and UI primitives in
  `components/ui` or `packages/ui`; never create single-file folders. Import modules directly via
  path aliases (`@/`), reserving barrel `index.ts` for public boundaries.
- **No dead code, no legacy fallbacks, clean adjacent rot.** Delete unused code and historical
  compatibility branches instead of keeping them around; put one-off migrations in standalone
  scripts. When modifying a module, fix obvious local defects in scope (dead branches, misleading
  names, stale comments) while keeping diffs proportional.
- **Comments explain _why_, never _what_ or history.** Document invariants, platform quirks, and
  defensive branches right where they apply. Omit author/ticket/date metadata, changelog notes,
  restatements of obvious code, and commented-out blocks—delete stale comments when behavior changes
  and rely on Git for history.
- **Focus tests and preserve documented defenses.** Test concurrency timing, state machines,
  boundary inputs, and regression clusters around fixed bugs rather than duplicating assertions for
  compiler-locked branches. Keep unit tests fast and deterministic with in-memory `Layer`s or
  `TestClock`. Never commit `test.only` or unexplained `test.skip` (`vitest/no-focused-tests`,
  `vitest/no-disabled-tests`), and never remove a documented defensive branch without verifying its
  constraint.
- **Atomic Conventional Commits.** Use the `git-commit` skill (English, imperative mood, one logical
  change per commit). Amend unpushed feature commits for follow-ups; never rewrite pushed history.

## Static Checks, AST Rules, and Bundled Configs

Put every machine-checkable rule into automated gates so reviews focus on architecture and domain
logic:

- **Formatting (`oxfmt`):** Formats `.ts`, `.tsx`, `.md`, `.json`, `.yml` and sorts imports.
- **Linting & Type Checking (`oxlint` + `tsgo`):** The bundled `oxlint.config.mjs` enforces strict
  TypeScript types/imports, function & readability limits, test hygiene (`vitest` on
  `*.{test,spec}.{ts,tsx}`), restricted imports (`zod`), and modern platform APIs (`unicorn`);
  inspect `oxlint.config.mjs` directly for the exact rule list. In Vue/Svelte/Angular projects, also
  run framework checkers (`vue-tsc`, `svelte-check`, `ngc`).
- **Structural AST Rules (`ast-grep/`):** Low-false-positive rules not covered by `oxlint`:
  - Truthiness & JSX: `no-boolean-call`, `no-double-not`, `no-filter-boolean`, `no-jsx-and-render`
  - Effect idioms: `no-manual-clamp`, `no-array-from-set`, `no-number-tofixed`,
    `no-option-getorelse-bool`, `no-manual-option-unwrap` (auto-fixable),
    `no-schema-decode-try-catch`
  - Type safety & naming: `no-double-assertion`, `no-as-const-satisfies`, `no-interface-i-prefix`
- **Whole-Program Audits:** Gate merges on `knip`, `jscpd`, and `scripts/cycles.ts`. Treat
  `scripts/audit-patterns.ts` as a tally, not a verdict—verify hits with types before rewriting.

### Consuming Bundled Assets

Install with pnpm so the skill is linked to `.agents/skills/typescript-engineering/` from
`node_modules`:

```sh
mkdir -p .agents/skills
pnpm add -D github:shalemore/skills
```

Add the project defaults to `pnpm-workspace.yaml`, commit it with the lockfile and
`.agents/skills/.gitignore` that pnpm writes, and `pnpm install` recreates the link in CI:

```yaml
permissions:
  "@shalemore/skills@git+https://github.com/shalemore/skills.git":
    skills: true
```

If the package is installed from npm (`pnpm add -D @shalemore/skills`), use `"@shalemore/skills"`
as the permissions key instead. Remove any existing copy or link of the skill before installing;
pnpm keeps entries it did not create and falls back to a prefixed link name. Without pnpm,
`npx skills add shalemore/skills` installs the same layout into `.agents/skills/`.

Wire configs directly from that directory:

| Asset                        | How to wire                                                               | Purpose                                                                               |
| ---------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `tsconfig.base.json`         | `"extends": "./.agents/skills/typescript-engineering/tsconfig.base.json"` | Pins `@tsconfig/strictest` (keep in devDeps) with `exactOptionalPropertyTypes: false` |
| `oxlint.config.mjs`          | `defineConfig({ extends: [base], ...overrides })`                         | Shared strict TS, function/test hygiene, and `unicorn` lint rules                     |
| `sgconfig.yml` & `ast-grep/` | `ruleDirs: [.agents/skills/typescript-engineering/ast-grep]`              | Consolidated TypeScript/TSX structural AST rules                                      |
| `scripts/*.ts`               | Invoke directly from `package.json` scripts                               | `audit-patterns.ts`, `audit-react-compiler.ts`, `codemod.ts`, `cycles.ts`             |
