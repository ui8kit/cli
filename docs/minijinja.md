# MiniJinja (Rust) with the ui8kit CLI

Since ui8kit 3.6 / `@ui8kit/registry` 3.6 the `minijinja` runtime installs the UI8Kit primitives as a **local Rust
crate** `ui8kit_minijinja` (no crates.io package) for [MiniJinja](https://docs.rs/minijinja) 2.24+ and
[Laravel Rust](https://laravel.com/rust) views. Same DOM/ARIA as every other UI8Kit runtime.

## 1. Install the kit

```bash
# in the app root (next to Cargo.toml)
npx ui8kit@3 init --yes --framework minijinja --dir crates/ui8kit
npx ui8kit@3 add --all
```

- `--framework minijinja` is picked automatically when `Cargo.toml` depends on `minijinja` (or `laravel-rust` with
  the `minijinja` feature); `--dir` defaults to `crates/ui8kit`.
- `init` writes the crate root: `crates/ui8kit/{Cargo.toml,build.rs,src/*.rs,ui8kit.html}`, the agent rules
  `.cursor/rules/ui8kit-primitives.mdc`, `ui8kit.config.json` and `ui8kit.lock.json`. No `package.json`.
- `add` writes `crates/ui8kit/ui/<brick>/<part>.html`. `build.rs` embeds the installed templates, so a partial
  install (`add button`) compiles and `cargo build` picks up every later `add`.

## 2. Depend on the crate

The CLI prints the line (it never edits `Cargo.toml`):

```toml
[dependencies]
ui8kit_minijinja = { path = "crates/ui8kit" }
```

In a Cargo workspace the crate under the workspace directory becomes a member automatically (it keeps its own
`edition = "2021"`). It needs only `minijinja` 2.24 (with `preserve_order`, enabled by the crate) and `serde_json`.

## 3. Register it

```rust
// Plain MiniJinja
let mut env = minijinja::Environment::new();
ui8kit_minijinja::register(&mut env); // ui_* helpers, <name>_classes(p), the installed templates

// Laravel Rust (service provider)
app.views().minijinja(ui8kit_minijinja::register);
```

## 4. Use the macros

```jinja
{% import "ui8kit.html" as ui %}
{% call ui.box({'Tag': 'section', 'Class': 'p-6'}) %}
  {{ ui.button({'Variant': 'outline'}, children='Save') }}
  {% call ui.text({'Tag': 'p'}) %}Hello, {{ name }}{% endcall %}
{% endcall %}
```

- One macro per part, snake case (`ui.card_header`, `ui.select_option`), signature `(p={}, children='')`.
- `p`: canonical PascalCase props (`Variant`, `Tag`, `Class`, `Attrs`, …). `children` is trusted HTML; the body of
  `{% call %}` is escaped as usual — never pass raw user input as the `children` string.
- Classes without rendering (no asChild): `<a class="{{ button_classes({'Variant': 'outline'}) }}" href="/x">`.
- Engine settings that work: HTML auto-escape for `.html` (MiniJinja default, always on in Laravel Rust), any
  undefined behavior incl. `SemiStrict`.

## 5. Styles

The templates print UI8Kit utility classes (Tailwind). Compile your CSS with Tailwind (e.g. the standalone binary)
and point `@source` at the templates: `@source "../crates/ui8kit/**/*.html";`.

See also: [codegen docs/runtimes/minijinja.md](https://github.com/ui8kit/codegen/blob/main/docs/runtimes/minijinja.md).
