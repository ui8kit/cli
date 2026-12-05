# Changelog

## [Unreleased]

## [3.7.1] - 2026-12-05

### Fixed
- `htmltemplate`: the compositions and blocks of `registry.buildy.tw/htmltemplate` import the kit's sibling packages (`…/generated/htmltemplate/ui`, `/compose`, `/blocks`, `/orgutils`, `/icons`); only `…/utils` was rewritten, so `go build` failed. The kit module root is now rewritten to `<go.mod module>/<dir>` (the parent of the utils folder; with a `paths` mapping that moves utils elsewhere only `…/utils` is rewritten, as before). templ is unchanged.

### Docs
- `docs/htmltemplate.md`: blocks and compositions (`blocks.Funcs()`, `ui8kit_block`).

## [3.7.0] - 2026-12-05

### Added
- Runtime **`htmltemplate`** (Go stdlib `html/template`; `--framework htmltemplate`, `--runtime htmltemplate`), registry `r/htmltemplate/` of `@ui8kit/registry` 3.7: one Go package `ui` (`{dir}/ui/<brick>.go` + embedded `{dir}/ui/<brick>/*.html`), helpers `{dir}/utils/*.go` and `{dir}/ui/funcs.go` (`ui.Funcs()`: `ui8kit_render`, `ui8kit_classes`, `ui8kit_attrs`, `ui8kit_dict`, `ui8kit_list`, `ui8kit_cn`) for Laravel Go and any `html/template` app. Explicit only: a `go.mod` project is never auto-detected as `htmltemplate` (it stays ambiguous with templ).
- Go import rewrite for `htmltemplate` (every installed `*.go`, from `go.mod`: `github.com/ui8kit/codegen/generated/htmltemplate/utils` → `<module>/<dir>/utils`), the no-`go.mod` warning with the html/template import, and a post-install note with the `ui.Funcs()` / `laravel.Options{ViewFuncs: …}` wiring.
- `docs/htmltemplate.md`: install → wire → use → Tailwind.

## [3.6.1] - 2026-12-04

### Fixed
- MiniJinja with `--dir src` (or any `dir` equal to a target's first folder): the crate's own `src/*.rs` were written to the crate root (`src/lib.rs` instead of `src/src/lib.rs`), so `cargo build` found no library. For `runtime: "minijinja"` every registry target is now relative to the crate root `dir`. The default `crates/ui8kit` was not affected.

## [3.6.0] - 2026-12-04

### Added
- Runtime **`minijinja`** (Rust; `--framework minijinja`, `--runtime minijinja`), registry `r/minijinja/` of `@ui8kit/registry` 3.6: the primitives as the local crate `ui8kit_minijinja` for MiniJinja 2.24+ and Laravel Rust views. `dir` is the crate root (default `crates/ui8kit`): `init` writes `Cargo.toml`, `build.rs`, `src/*.rs`, `ui8kit.html`; `add` writes `ui/<brick>/*.html`. Server runtime rules apply: no `package.json`, no npm install.
- `init` detects MiniJinja from `Cargo.toml` (`minijinja = …`, or `laravel-rust` with the `minijinja` feature) when no JS framework is found.
- Post-install hints from `meta.cargo`: the path dependency line for `Cargo.toml` (skipped when it is already there, a warning without `Cargo.toml`) and the `register` call (plain MiniJinja and Laravel Rust). The CLI never edits `Cargo.toml`.
- `docs/minijinja.md`: install → depend → register → use.

### Changed
- For `runtime: "minijinja"` a registry target `src/…` is the crate's own `src/` under `dir` (the legacy `src/` prefix strip does not apply).

## [3.5.0] - 2026-11-10

### Added
- Item type `registry:theme` (alexy-os/chaosbun#143): skins as registry items. `npx ui8kit add theme-<skin>` writes the skin tokens CSS (registry target `styles/skins/<skin>.css`, plus `theme-base`: `styles/skins/base.css` and the licences in `NOTICE.md`) and records them in `ui8kit.lock.json` like any item. Registry folder `themes/` (`r/<runtime>/themes/<name>.json`). After the install the CLI prints how to turn the skin on: import the file after `globalCss` and set `data-skin="<skin>"` on `<html>`. The CLI never edits the app entry or the kit CSS, so `check` stays clean.
- `paths.themes` (and `--path themes=<dir>`) remaps the skin folder; `init` neither creates it nor writes an alias, so `ui8kit.config.json` from `init` is unchanged.

### Changed
- `add --all` and the interactive picker leave `registry:theme` items out (one skin is a choice, not part of "everything"); `list` shows them.

Older CLIs (<= 3.4.1) skip theme items in `add --all` (unknown type) and report `add theme-<skin>` as not found; use 3.5.0 to install a skin.

## [3.4.1] - 2026-11-02

### Fixed
- `init` / `add` keep the registry an installed project was set up from (alexy-os/chaosbun#123): when `ui8kit.lock.json` records items from another registry than the default (e.g. `npm:@ui8kit/registry` from ui8kit 3.3), `init` writes that source as `registryUrl` and `add` uses it, instead of silently switching to registry.buildy.tw, whose `utils` item writes compose helpers without `safeRest` over `{dir}/utils` and broke the installed 3.3 primitives. `--registry-url` still switches explicitly.
- Installed CSS no longer carries `@source` paths that leave the project root (registry source-monorepo paths such as `@source "../../../kit/react/src"` are dropped at install; project paths stay).
- `init` sets `globalCss` to the installed styles entry (`{dir}/styles/index.css`) when the default `src/index.css` does not exist.

## [3.4.0] - 2026-11-02

### Changed
- **Default registry is `https://registry.buildy.tw/<runtime>`** (`SCHEMA_CONFIG.cdnBaseUrls = ["https://registry.buildy.tw"]`): `init` / `add` need no `--registry-url`. The npm mirrors of `@ui8kit/registry` (unpkg / jsDelivr, exported as `NPM_CDN_BASE_URLS`) are no longer tried automatically (older `ui/<name>/` layout); opt in with `--registry-url` or `config.cdnBaseUrls`.
- Default install folders and `init` aliases follow the registry.buildy.tw layout: TS runtimes `@/ui` → `{dir}/primitives`, `@/lib` → `{dir}/presets`; server runtimes (templ, twig, latte, jinja2) `@/ui` → `{dir}/ui`, `@/lib` → `{dir}/blocks/presets` (`installFoldersFor(runtime)`). `reset` cleans `{dir}/presets`.
- Troubleshooting hint points at `https://registry.buildy.tw/<runtime>/index.json` (npm mirror listed second).

### Fixed
- Intentional errors (e.g. the experimental `webcomponent` rejection) print `❌ <message>` without the extra "Unexpected error:" line.

## [3.3.0] - 2026-11-02

### Added
- `add -y/--yes`, `add --framework <name>`, `add --dir <path>`: when `ui8kit.config.json` is missing, `add` now runs `init` first instead of failing (non-interactive with `-y`, `--framework` or without a TTY; interactive otherwise). `npx ui8kit add button -y --framework vue` works in an empty folder.
- The `add` summary lists the folders actually written ("Installed into: src/primitives/button/ …").
- JSON Schemas are hosted with the registry: `https://registry.buildy.tw/schema/{config,registry,registry-item}.json`.

### Changed
- `$schema` written by `init` / `build`: `https://registry.buildy.tw/schema/config.json` (config), `…/registry.json`, `…/registry-item.json` (was `cdn.jsdelivr.net/npm/@ui8kit/registry@3/schema/schema.json`). Old configs keep working.
- `webcomponent` is experimental: registry.buildy.tw has no `r/webcomponent/`, so it is hidden from the `init` prompt and help, and `--framework/--runtime webcomponent` fails with a clear message. Opt in with `UI8KIT_EXPERIMENTAL=webcomponent` (e.g. against `@ui8kit/registry` on npm, which still ships it).

### Fixed
- Misleading verbose log "Loading button from /components/ui/": it now says it is the registry folder being fetched; the install path comes from the file targets under `config.dir`.

### Docs
- README / AGENTS / docs: 8 published runtimes (react, vue, svelte, solid, templ, twig, latte, jinja2), Web Components experimental; new schema URLs; `add -y --framework`.

## [3.2.1] - 2026-10-23

### Fixed
- `$schema` URL (`SCHEMA_CONFIG.baseUrl`) and the "Browse items" troubleshooting hint no longer hardcode `@ui8kit/registry@3`: the major comes from the CLI's own package.json (same source as the default registry range).
- `SCHEMA_CONFIG.defaultDirectories` / `defaultAliases` now match what `init` writes and where `add` installs: `ui` → `./src/ui` (was `./src/components/ui`). Both are derived from one source (`DEFAULT_INSTALL_FOLDERS`, also used by `init`).
- `--registry-version` with a custom `--registry-url`: an npm-style `name@<version>` segment (dist-tag, range or exact, not only `@latest`) is replaced; a URL without such a segment is used as-is and a warning says the version is ignored (brand/self-hosted domains version via their own paths).
- `add slot --runtime <non-react>`: clear error that `slot` is React-only (`r/react`, Slot / `asChild`) instead of a generic "not found"; exit code 1 when nothing else is left to install.
- Interactive `init` (no `--yes`): the package.json decision now happens after the framework/runtime prompt; server runtimes never get a `package.json`.
- Interactive `init`: the "Registry CDN base URL" answer is now used for the core (utils/rules) install, not only saved to the config.

### Compatibility
- Works with `@ui8kit/registry` 3.2.0 (default range `@3`): 19 primitives incl. new `form` and `separator`; `add form separator` / `add --all` pick them up from the registry index (no CLI-side primitive list).

### Docs
- README / AGENTS: the 19 primitives of registry 3.2; quick start no longer adds the non-existent 3.x item `stack` (`add button text box`).
- `*_templ.go` is generated by `templ generate` (no longer shipped by `r/templ`); run it after `add`. Notes for old installs with locked `*_templ.go`.
- README / AGENTS: `--registry-version` with custom URLs; `slot` is React-only.

## [3.2.0] - 2026-10-23

### Added
- Server runtimes (`templ`, `latte`, `twig`, `jinja2`) are first-class 3.x runtimes (`src/utils/server-runtime.ts`).
- templ: the generated import `github.com/ui8kit/codegen/generated/templ/utils` (item `meta.go.importPath`) is rewritten in `*.templ` / `*.go` to `<go.mod module>/<utils dir>` (honours `dir` / `paths`; part of the planned content, so lock and `check` agree). No go.mod → warning with the exact manual fix.
- After `init` / `add`: exact toolchain commands printed once, deduped, from item `meta` (`go get …`, `composer require "pkg:constraint"`, `pip install "req"`), plus a PSR-4 `composer.json` snippet for `UI8Kit\\Twig\\` / `UI8Kit\\Latte\\` (`<dir>` substituted). Nothing is executed; `composer.json` is never modified.

### Changed
- `init` for server runtimes no longer creates `package.json` and writes `typescript: false`; `add` no longer requires `package.json` when `config.runtime` is a server runtime.
- npm `dependencies` of server-runtime items are never passed to npm (warning instead).
- Removed stale "legacy 2.0 digest" labels for templ/latte/twig/jinja2 (CLI help, config schema description, package description/keywords, docs).

## [3.1.1] - 2026-10-23

### Changed
- `ui8kit.lock.json` **lockVersion 2**: item key = registry identity + runtime + name, independent of CDN host and version. unpkg / jsDelivr npm URLs → `npm:<package>` (`npm:@ui8kit/registry|react|button`); other hosts → `host/path` without version segments (brand registries stay separate). `source` (URL used) and exact `version` remain fields. A CDN fallback no longer creates a second entry.
- `check` groups mixed versions / rules drift by registry identity.
- lockVersion 1 files are migrated on read (re-keyed, duplicates keep the newest version) and written as v2.

### Docs
- README: developer section (lock, `check` in CI, `check --adopt`, error meanings and fixes, CRLF, version pinning, brand registries + `meta.primitives`, primitives are not forked). AGENTS.md: rules for agents working in ui8kit apps.

## [3.1.0] - 2026-10-23

### Added
- `ui8kit.lock.json`, written by `init` (utils, rules) and `add`: `lockVersion` 1, CLI version, items keyed `base|name` with type, source registry base, exact version (item `digest`, else index `version`; never a range), runtime and `files` (posix path → sha256 of the written content, CRLF normalized). Merged on repeated runs; sorted, deterministic output.
- `ui8kit check`: offline verification — missing files, modified files (hash mismatch; may also come from changed `aliases` / `importStyle` / `paths`), mixed primitive versions from one source, agent rules version vs primitives. `--json`; exit code 1 on errors.
- `ui8kit check --adopt`: creates/extends the lock for an existing install by fetching registry items and hashing the expected content; only matching files are adopted, mismatches are reported.

### Changed
- One shared install plan (runtime filter → install path → import transforms / rules substitution) for `init`, `add` and `check`. `init` now applies the same import transforms to utils as `add` (normalizes trailing blank lines) and checks every write stays inside the project.

## [3.0.2] - 2026-10-23

### Changed
- Config `$schema` and generated registry `$schema` point at `https://cdn.jsdelivr.net/npm/@ui8kit/registry@3/schema/` (`schema.json`, `registry.json`, `registry-item.json`) instead of `ui.buildy.tw`.
- `--help`, messages and schema descriptions describe 3.x: `npx ui8kit@3`, per-runtime registry, legacy templ/latte/twig/jinja2 via `--registry-version 2.0.0`; no manual-download hint.
- `registry:rules` `{kit}` default (`meta.kitTarget` missing) is `ui`.
- `get-cdn` script probes the 3.x per-runtime paths (`--runtime`, `--registry-version`).
- README, AGENTS.md and docs rewritten for 3.x; new `docs/migration-v3.md`.
- package metadata: author UI8Kit, webcomponent keyword, legacy stacks marked.
- CI: `main` only; added a Windows job (Node 22).

### Deprecated
- `--import-style package` (`@ui8kit/core` imports): still works, prints a warning.

### Removed
- Unused registry-validator helpers (`isUtilityRegistryInitialized`, `canUseRegistry`, `getUtilityComponents*`, `showUtilityComponentsSummary`).

## [3.0.1] - 2026-10-23

### Changed
- Default registry CDNs use the CLI's own major range instead of `@latest` (ui8kit 3.x → `@ui8kit/registry@3`, derived from the package version). `--registry-version` / `registryVersion` still override (exact `3.0.0`, range, or dist-tag such as `canary`). Not pinned by default; `init` does not force pinning.
- Removed the `raw.githubusercontent.com/ui8kit/core/refs/heads/main` fallback (unversioned branch of another repo).
- `list` and `diff` read `registryUrl`, `registryVersion`, `runtime`, `strictCdn`, `cdnBaseUrls` from `ui8kit.config.json` like `add` (flags win).
- Cache scope (disk and in-memory index) includes the resolved registry bases (URL, version, runtime folder) and runtime.

### Added
- URL `registryDependencies`: bare-name deps of an item fetched by URL resolve against that item's registry base (strict, no fallback); dependency-tree keys are `base|name`, so same-named items from two registries no longer collapse. Requested URLs are no longer reported as "not found".
- `build` copies top-level registry `meta` (and `registry`) into `index.json`, e.g. brand `meta.primitives { registry, version }`.

## [3.0.0] - 2026-10-23

### Added
- Per-runtime registries (digest >= 3.0.0): with `registryVersion` 3+ and a runtime, the default CDN bases resolve to `…/r/<runtime>` (an explicit `--registry-url` is used as-is).
- Item type `registry:rules` (registry folder `rules/`): `init` installs it into the app root (`.cursor/rules/…`), substituting only `{kit}` (primitives folder, from `meta.kitTarget` + `dir`/`paths.ui`) and `{globs}` (`meta.globs` prefixed with `dir`). Hidden from `add`/`list`.
- Runtime/framework `webcomponent`: `--runtime webcomponent` installs `*.wc.ts` + shared files (`*.wc.ts` stays excluded from react/solid/svelte/vue).

### Changed
- `init` and `add` no longer scaffold empty kit folders (`blocks/`, `layouts/`, `lib/`, …): only folders of files actually written are created.

### Fixed
- **Security:** registry file targets/paths that are absolute or contain `..` are rejected, and every write is checked to stay inside the project directory.
- Unknown `--runtime` (add/init) or `--framework` (init) now fails with an error instead of installing every runtime / silently falling back to `none`.
- `build` writes `registry.json` `version` into `r/index.json` (was hard-coded `1.0.0`).
- `init` "Next steps" and `add` examples no longer mention a non-existent `card` component.

## [2.0.4] - 2026-10-17

### Fixed
- **`ui8kit --version` (and `info`) printed the wrong version**: `0.0.0` under `npx` (the npx cache manifest has no version) and the consumer project's own version when run through `node_modules/.bin/ui8kit`. The version is now read from the CLI's own module directory first, then from the symlink-resolved entry script, and only a `package.json` named `ui8kit` is accepted. Tests cover the npx cache layout, a bin symlink inside a project with its own `package.json`, and a direct run.
- Tests: the bin-symlink case falls back to a directory junction on Windows when a file symlink is not permitted (EPERM without SeCreateSymbolicLinkPrivilege).

### Chore
- `package-lock.json`: esbuild pinned back to 0.27.7 (`@esbuild/*`).
- Removed stray empty `cache` / `clears` files from the repo root and ignored them; `.gitattributes` forces LF; README/package keywords list all runtimes (incl. Twig, Latte, Jinja2).

## [2.0.3] - 2026-10-17

### Fixed
- **Single-runtime items were sliced by the multi-stack file rules** (`--runtime` / `config.runtime`, which `init --framework <rt>` sets): an item whose own `runtime` equals the requested runtime is now installed in full. Before, `add` against a per-runtime registry dropped every Solid view (`*.tsx` does not match the `*.solid.tsx` rule: `skip button (no files for runtime solid)`, blocks installed only their `*.types.ts`) and dropped files of templ/Twig/Latte items that match no rule (`ui/lucide-icon/lucide_icons.go`: templ build error `undefined: lucide`; `lucide-icons.json`). Multi-stack items (no item-level `runtime`) keep the 2.0.2 rules.

### Added
- **`jinja2` runtime / framework**: accepted by `init --framework`, `--runtime`, `config.runtime` and the registry item schema (`runtime: "jinja2"` was rejected by 2.0.2). File rule for multi-stack items: `*.j2`, `*.html.j2`, `*.jinja`, `*.jinja2`.
- `isKnownRuntime` reads the `RUNTIMES` list (one source of truth).

### Docs
- `docs/commands.md`, `docs/registry-format.md`, `docs/configuration.md`, `docs/concepts.md`, `docs/scenarios/non-js.md`: jinja2, single-runtime items, targets of the server-template runtimes. No contract change (`contractVersion` stays `2.0.0`: additive enum value).

## [2.0.2] - unreleased

Registry gap fixes found while validating per-runtime registries (`r/<runtime>/`) with the real CLI.

### Fixed
- **Runtime filter dropped type files** (`--runtime` / `config.runtime`): `*.types.ts`, `*.types.tsx` and `*.d.ts` are now always kept, and so is every file of the same item that a kept file imports (relative imports, transitively, extension/`index` resolution). A file imported by a selected file is never dropped. No more `init --framework none` workaround.
- **`registry:utils` / `registry:lib` not resolved through `registryDependencies`** (`Component utils not found in ui registry, skipping`): `utils`, `utils/<name>`, `lib/<name>` (and bare lib names in `index.json`) resolve against their own endpoints (`utils/utils.json`, `lib/presets.json`) and are installed by `add` when missing. Catalog exclusion (picker, `--all`) is kept; explicit names and dependencies are no longer filtered. Dependency-only utils/lib never overwrite existing files, even with `--force`. `ui8kit add utils` now works.
- **`paths` ignored when a registry file sets `target`**: precedence is now `--path key=dir` flag > `config.paths` mapped by target prefix > file `target` (documented in `docs/configuration.md`). Behaviour is unchanged when no `paths`/`--path` apply.
- **Dependency cycles** (type-only imports, e.g. `feature-grid` ↔ `feature-cards`): no more `Circular registry dependency` / `Unresolved dependency cycle` warnings. Each item is installed once and back edges no longer disturb install order. `--verbose` lists type-only edges; a cycle made only of value imports gets one concise warning.
- Registry item cache is now namespaced per `--registry-url`, so two registries (e.g. per runtime) no longer return each other's cached items.

### Added
- `add --path <key=dir>` (repeatable) to override install folders for one run.
- `logger.verbose` (informational lines shown only with `--verbose`).
- Tests with a generated synthetic fixture registry (`tests/fixtures/build-fixture-registry.mjs`) and an end-to-end script `npm run test:e2e` (`scripts/e2e-fixture-registry.mjs`, init/add for svelte and react).

### Docs
- README, `docs/commands.md`, `docs/configuration.md`, `docs/registry-format.md`, `docs/troubleshooting.md`: runtime filter, utils/lib resolution, cycles, `paths` precedence.

## [2.0.1] - 2026-08-11

### Added
- **Runtime file filter** on `add`: `--runtime` / `config.runtime` keeps only matching stack files plus shared assets (`*.shared.ts`, `*.variants.json`). Item-level `runtime` skip is unchanged.
- File rules: `react` → `*.tsx` (not `*.solid.tsx`); `solid` → `*.solid.tsx`; `svelte` / `vue` / `latte` / `twig` by extension; `templ` → `*.templ` + `*_templ.go` / `*_gen.go`. `registry:utils` / `lib` / `variants` are never sliced.

### Docs
- README, commands, multi-runtime scenario, and registry-format updated for file-level filtering.

## [2.0.0] - 2026-08-11

### Breaking
- Multi-runtime contract **2.0.0**: `framework` is `react` | `svelte` | `vue` | `solid` | `templ` | `latte` | `twig` | `none` (no `vite-react`).
- Install root is `dir` + canonical folders (`lib`, `utils`, `components/ui`, …) with optional `paths` remap.
- File install preserves nested `target` / path structure (no basename flatten).
- `init` no longer requires Vite + React; supports `--framework`, `--dir`, `--skip-core`.

### Added
- Config: `contractVersion`, `runtime`, `cdnBaseUrls`, `strictCdn`.
- Registry types: `registry:utils`, `registry:widget`.
- MIT `LICENSE`, publish scripts (`prepublishOnly`, `pack:check`), shebang via tsup banner.
- CDN probe defaults include `index.json` and utils paths.

### Changed
- Package metadata, README, and maintainer scripts aligned for npm publish of the universal CLI.
- Removed utility-map pipeline (`utility-props.map.ts` → `ui8kit.map.json`) — CLI no longer embeds kit-specific class-map generation.
- Dropped hardcoded `cn`/clsx stub on `init` when registry is unreachable; core files come only from registry items.
- Use Node built-in `fetch` (removed `node-fetch`).
- Slim runtime deps to `commander`, `prompts`, `zod` only; TypeScript moved to `devDependencies`.
- Replaced `chalk` / `ora` / `fs-extra` / `glob` / `execa` / `diff` with Node built-ins + thin `src/utils` helpers (`fs`, `walk`, `logger` Spinner, `diff-utils`).
- `build` is registry artifact assembly only (no schema JSON codegen / AST utility-map side effects).
- Engines / CI: Node `>=20` (Vitest 4 / rolldown need `util.styleText`; Node 18 dropped from matrix).

## [1.5.2] - 2026-03-09

- Updated scripts & cdn link to `raw.githubusercontent.com/ui8kit/core`

## [1.4.2] - 2026-03-08

### Changed
- Refactored utility map generation to use config-driven sources in `SCHEMA_CONFIG`
  and emit a deterministic flat `map: string[]` in `ui8kit.map.json`:
  `version`, `generatedAt`, and a class array.
- Added support for extracting runtime-aware class expansions from
  `src/lib/utility-props.ts` (for `flex` direction values and semantic `gap`
  aliases) while keeping the map wrapper shape stable.

## [1.4.1] - 2026-03-07

### Added
- Added import style configuration for component installation:
  - `--import-style` command option in `init` (`alias` default, `package` optional).
  - Support for package-style rewrites (`@ui8kit/core`) when `importStyle` is set to `package`.
- Added automatic dependency metadata flow from registry artifacts into installation paths (npm deps and registry dependencies), including `--all` and nested component installs.

### Changed
- Moved creation of base project directories from `init` to bulk install flow in `add --all`.
- `init` now focuses on config/core bootstrap and does not pre-create empty `blocks`, `layouts`, or `variants` directories.
- `add --all` now ensures all required install directories exist before writing files.

### Fixed
- Prevented unnecessary empty directories from appearing after `init` when only targeted component installs are required.
- Improved `--all` install consistency by normalizing install directory preparation before component writes.

## [1.3.8] - 2026-03-06

### Added
- Added configurable CDN override strategy for command execution via config and flags (`registryUrl`, `registryVersion`, `strictCdn`) across `init`, `add`, `list`, and `diff`.
- Extended CDN diagnostics with `--cdn` in `info` to expose resolved CDN order, active overrides, and working CDN cache state.
- Added registry artifact cleanup command `registry clean` with `--dry-run`, `--force`, and `--all`.
- Added full local-state reset command `reset` with `--yes`, `--dry-run`, `--force`, and optional `--with-cache`.
- Added `get-cdn` diagnostics coverage and README documentation updates for cache/version troubleshooting workflows.
- Added `ui8kit.map.json` generation from `src/lib/utility-props.map.ts` into the `build` pipeline.
- Added TypeScript AST-based utility-map parsing and transformation tests.

### Changed
- Reordered default CDN base URLs to prefer `unpkg` before `cdn.jsdelivr.net`, then GitHub raw fallback.
- Improved registry cache handling in `build` by clearing cache before assembling artifacts.
- Updated command docs to describe new cleanup/reset workflows and CDN override examples.

### Fixed
- Fixed scanning of `variants/index.ts` re-export style entries using TypeScript AST export validation in the manifest pipeline.
- Fixed build collisions for synthetic `index` items by binding artifacts and synthetic variant entries by component identity (`name + type`).
- Fixed `build`/`scan` consistency for `components/index` and `components/variants/index` preservation in the generated registry index.

## [1.3.5] - 2026-03-06

### Added
- Added `info --json` output mode (`src/commands/info.ts`, `src/index.ts`) for machine-readable diagnostics.
- Added regression coverage for `scan`/`build` around variants index behavior (`tests/commands/scan.test.ts`, `tests/commands/build.test.ts`).
- Added practical roadmap and quality backlog documentation (`.project/IMPROVEMENT.md`, `.project/BACKLOG.md`, `.cursor/plans/refactor_variant_index_flow_ac7a81fe.plan.md`).
- Added `tests/README.md` documenting CLI test intent, execution strategy, and command coverage.

### Changed
- Improved CLI diagnostics path with JSON output and richer command coverage visibility via `info` command tests (`tests/commands/info.test.ts`).
- `build` now resets cache state before processing (`clearCache` + `resetCache`) to avoid stale artifacts during rebuilds.
- `build` now updates variants index artifacts by composite identity (`type + name`) to prevent collisions across component and variants index entries.
- `scan` now uses TypeScript AST validation for exports so re-export-based `variants/index.ts` variants are detected reliably.

### Fixed
- Fixed missing `registry:variants` `index` entry in scanned manifest when `src/variants/index.ts` uses only re-export syntax.
- Fixed dependency extraction for synthetic variants index to ignore false-positive local imports and parse external dependencies safely via AST.

## [1.2.2] - 2026-03-05

### Final
- Release status: Ready.
- Build and checks: `npm run build`, `npm run type-check`, and `npm run test` pass.

### Added
- `info` command for environment diagnostics (`ui8kit info`) including CLI version, runtime, config status, CDN and cache health.
- Progressive multi-component install feedback in `add` (`[n/total]` progress markers).
- Initial Vitest test suite scaffold in `tests/` for cache, transform, diff, dependency resolver, package manager, errors, logger, project, add, and init.

### Changed
- Extracted CLI version helper to `src/utils/cli-version.ts`.
- Added `vitest`/`@types/diff` tooling and `test` scripts.
- `add` dry-run output now consistently displays file-level context with progress position.

### Fixed
- `info` command coverage enables easier support troubleshooting.
- Added deterministic project setup checks in tests for `buildInitConfig` and `findConfig`.

## [1.2.1] - 2026-03-05

### Added
- Global flags: `--cwd` and `--verbose` are now available at CLI root level and apply to all commands.
- `init` prompts now only ask for:
  - global CSS path (`globalCss`, default `src/index.css`)
  - component alias (`aliasComponents`, default `@/components`)
- `add` now opens an interactive multiselect when no components are provided.
- New P2 commands:
  - `list` for listing registry components (with optional `--json`)
  - `diff` for local-vs-registry file comparison and unified diff output
  - `cache clear` for wiping local registry cache
- Added filesystem registry cache at `~/.ui8kit/cache/` with default TTL `1h`
- Added import alias transform pipeline during install (`transformImports`, `transformCleanup`) for `.ts`/`.tsx` files

### Changed
- `init` now hardcodes `typescript: true` and `framework: vite-react`.
- Logging is standardized through the centralized logger with verbose debug mode.
- Error handling is routed through typed errors and centralized `handleError`.
- `README.md` updated with new prompts and global options behavior.
- `add --dry-run` now prints full install paths, overwrite/create status, dependency checks, and file-level diff preview for existing files.
- Registry fetch flow now supports `--no-cache` at root command level for bypassing filesystem cache.

### Fixed
- `add` now resolves registry dependencies with recursive ordering (`registryDependencies`) and deduplication.
- Global `--cwd` now correctly changes working directory before command action execution.
- Command-level runtime flow for `scan` / `build` / `add` now respects root-level `--cwd` consistently.
- P2 `diff` flow is now available to detect local component updates against registry snapshots.

## [1.2.0] - 2026-03-05

### Fixed
- Completed remaining P1 CLI improvements and stabilized trial run against `.test-app`.
- Added a full trial report in `REPORT.md` for `init`, `add`, `scan`, and `build` commands.