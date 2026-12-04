# Registry format

Public contract for artifacts served under a registry base URL ending in `/r`.

## Index: `GET {base}/index.json`

```json
{
  "$schema": "https://registry.buildy.tw/schema/registry.json",
  "components": [
    {
      "name": "button",
      "type": "registry:ui",
      "title": "Button",
      "description": "Primary button",
      "dependencies": ["clsx"],
      "registryDependencies": ["utils"]
    }
  ],
  "categories": ["lib", "utils", "ui", "components", "blocks", "layouts", "variants", "widgets"],
  "version": "1.0.0",
  "lastUpdated": "2026-08-11T00:00:00.000Z",
  "registry": "ui"
}
```

Consumers use this list for `list`, `add --all`, and dependency planning.

## Item: `GET {base}/{folder}/{name}.json`

Folder mapping used by `build` / fetchers:

| `type` | Folder under `/r` |
|--------|-------------------|
| `registry:ui` | `components/ui` |
| `registry:component` / `composite` | `components` |
| `registry:block` | `blocks` |
| `registry:layout` | `layouts` |
| `registry:lib` | `lib` |
| `registry:utils` | `utils` |
| `registry:variants` | `components/variants` |
| `registry:widget` | `widgets` |
| `registry:theme` | `themes` (files install under `{dir}/styles/skins/`, remap `paths.themes`; 3.5.0+) |

Example item:

```json
{
  "$schema": "https://registry.buildy.tw/schema/registry-item.json",
  "name": "button",
  "type": "registry:ui",
  "title": "Button",
  "description": "Primary button primitive",
  "runtime": "svelte",
  "digest": "0.1.0",
  "dependencies": ["clsx", "tailwind-merge"],
  "devDependencies": [],
  "registryDependencies": ["utils"],
  "files": [
    {
      "path": "ui/button/Button.svelte",
      "target": "components/ui/button/Button.svelte",
      "content": "<script lang=\"ts\">…</script>\n"
    },
    {
      "path": "ui/button/button.variants.json",
      "target": "components/ui/button/button.variants.json",
      "content": "{ \"variants\": { … } }\n"
    }
  ],
  "meta": {
    "tags": ["form", "primitive"]
  }
}
```

### Item fields

| Field | Required | Description |
|-------|----------|-------------|
| `name` | yes | Stable id (list / add argument) |
| `type` | yes | One of the `registry:*` types |
| `files` | yes | At least one file with `path` + `content` when published |
| `target` (per file) | recommended | Install path relative to consumer `dir` |
| `runtime` | recommended for multi-stack digests | Filter files / skip items with `--runtime` |
| `digest` | optional | Digest / release id |
| `dependencies` | optional | npm deps |
| `devDependencies` | optional | npm devDeps |
| `registryDependencies` | optional | Other item names. `utils`, `utils/<name>` and `lib/<name>` address `registry:utils` / `registry:lib` items (endpoints `utils/<name>.json`, `lib/<name>.json`); cycles are allowed |
| `title` / `description` | optional | Docs / list UI |
| `tailwind` / `cssVars` | optional | Metadata for consumers/tooling |
| `meta` | optional | Free-form |

### Authoring manifest (`src/registry.json`)

Produced by `scan`. Files usually omit `content` until `build` embeds them:

```json
{
  "$schema": "https://registry.buildy.tw/schema/registry.json",
  "items": [
    {
      "name": "button",
      "type": "registry:ui",
      "dependencies": [],
      "devDependencies": [],
      "registryDependencies": [],
      "files": [
        { "path": "src/components/ui/button.tsx" }
      ]
    }
  ],
  "version": "1.0.0",
  "lastUpdated": "2026-08-11T00:00:00.000Z",
  "registry": "ui"
}
```

Paths in the manifest are relative to the **author package cwd** (kit repo), not the consumer `dir`.

## Multi-runtime digests

Two compatible approaches:

1. **One item, many files** (codegen-style): `button.json` embeds React/Svelte/Vue/… sources. Consumers pass `--runtime` so the CLI writes only matching files + shared (`*.shared.ts`, `*.variants.json`).
2. **Separate items / URL prefixes** per runtime:

```text
/r/components/ui/button.json          # runtime: "react"  (item-level)
# or versioned bases:
https://cdn.example.com/ui8kit@0.1.0-svelte/r/...
https://cdn.example.com/ui8kit@0.1.0-react/r/...
```

Consumers select with `--runtime` and/or `--registry-version`. Item-level `runtime` skips the whole package when it differs from the requested runtime; when it is equal, every file of the item is installed (no file-level slicing, since 2.0.3). The file-level filter applies only when the field is omitted and multiple stacks share one JSON.

Runtimes (`runtime` field and `--runtime`): `react`, `vue`, `svelte`, `solid`, `templ`, `latte`, `twig`, `jinja2`, `minijinja` (`webcomponent` is reserved/experimental: not published yet). For the server-template runtimes (`templ`, `latte`, `twig`, `jinja2`, `minijinja`) file `target`s are relative to the template root (Go module root, Twig/Latte/Jinja2 loader root), e.g. `ui/button/button.html.twig`, `blocks/hero-split.latte`; npm `dependencies` stay empty (toolchain requirements are not npm packages; the CLI never npm-installs them for these runtimes). Toolchain metadata on the `utils` item, printed by the CLI as commands: `meta.go` (`importPath` — rewritten to `<go.mod module>/<utils dir>` — and `require: ["mod@vX"]`), `meta.composer` (`require`, `autoload.psr-4` with a `<dir>` placeholder), `meta.python` (`requirements`), `meta.cargo` (minijinja: `crate`, `minijinja`, `dependency` with a `<dir>` placeholder, `register`, `laravel`; the `utils` targets `Cargo.toml`, `build.rs`, `src/*.rs`, `ui8kit.html` are relative to the crate root `dir`).

## Validation

- Consumer fetches validate item shape with Zod (`componentSchema`)
- `build` validates with `registrySchema` / `registryItemSchema`

Invalid CDN payloads fail the install with a clear error rather than writing partial junk.
