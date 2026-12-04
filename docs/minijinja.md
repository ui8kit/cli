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

The templates print UI8Kit utility classes (Tailwind), and many of them come from the recipes inside the crate
(`compose/compose.json`, `src/ext/**`), not from the `.html` files. Point `@source` at the **whole crate**, and import
the UI8Kit theme tokens + kit CSS (`styles/theme.css`, `styles/kit.css` of the registry utils item):

```bash
mkdir -p resources/ui8kit/public
curl -fsSL https://registry.buildy.tw/react/utils/utils.json | python3 -c '
import json, sys
for f in json.load(sys.stdin)["files"]:
    if f["target"] in ("styles/theme.css", "styles/kit.css"):
        open("resources/ui8kit/" + f["target"].split("/")[1], "w").write(f["content"])'
cat > resources/ui8kit/app.css <<'CSS'
@import "./theme.css";
@import "./kit.css";

@source "../../crates/ui8kit";
@source "../views";
CSS
tailwindcss -i resources/ui8kit/app.css -o resources/ui8kit/public/ui8kit.css --minify   # Tailwind v4 standalone binary
```

Dark mode: the `.dark` class (or `data-theme="dark"`) on `<html>`. The `compose/theme-toggle.html` button carries
`data-ui8kit="theme-toggle"` and `aria-pressed`; a few lines of JS toggle the class and the attribute.

## 6. Full app: Laravel Rust (fastyrusty/starter), verified end to end

Checked with ui8kit 3.6.1 from npm and the live registry on a fresh clone of
[fastyrusty/starter](https://github.com/fastyrusty/starter) (Laravel Rust 0.2, MiniJinja 2.24): `cargo build`,
`GET /ui8kit` = 200 with 10 real blocks (header, hero, logos, features, stats, testimonials, pricing, FAQ, CTA,
footer), the same normalized DOM as React and Jinja2 for every block, `npx ui8px lint` 0 violations.

```bash
git clone https://github.com/fastyrusty/starter && cd starter
npx -y ui8kit@latest init --yes --framework minijinja --dir crates/ui8kit
npx -y ui8kit@latest add --all
npx -y ui8kit@latest check                      # 393 items, 425 files OK
```

`Cargo.toml` (app crate):

```toml
ui8kit_minijinja = { path = "crates/ui8kit" }
```

`src/ui8kit.rs` (add `pub mod ui8kit;` to `src/lib.rs`):

```rust
use laravel::container::Registrar;
use laravel::foundation::ServiceProvider;
use laravel::prelude::*;
use laravel::view::View;

pub struct Ui8kitServiceProvider;

impl ServiceProvider for Ui8kitServiceProvider {
    fn register(&self, app: &mut Registrar) {
        app.routing().assets("ui8kit", laravel::embed!("resources/ui8kit/public")); // /vendor/ui8kit/…
        app.views().minijinja(ui8kit_minijinja::register);
    }
}

pub fn routes(route: &mut Router) {
    route.get("/ui8kit", page);
}

const PAGE: &str = include_str!("../resources/ui8kit/page.json"); // [{"template": "blocks/hero-simple.html", "p": {…}}, …]

pub async fn page() -> laravel::Result<View> {
    let blocks: serde_json::Value = serde_json::from_str(PAGE).expect("page.json");
    Ok(view("site::ui8kit", serde_json::json!({ "blocks": blocks })))
}
```

`src/app.rs`: `providers.add(crate::ui8kit::Ui8kitServiceProvider);` in `with_providers`, and
`crate::ui8kit::routes(route);` inside the `.web(|route| { … })` closure.

`resources/views/ui8kit.html` (the starter maps `resources/views` to the `site::` namespace):

```jinja
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>UI8Kit on MiniJinja</title>
  <link rel="stylesheet" href="{{ asset_path('ui8kit', 'ui8kit.css') }}">
  <script src="{{ asset_path('ui8kit', 'ui8kit.js') }}" defer></script>
</head>
<body class="bg-background text-foreground">
{%- for b in blocks %}{% with p = b.p %}{% include b.template %}{% endwith %}{% endfor %}
{% with p = {'Variant': 'outline', 'Class': 'fixed bottom-4 right-4 z-50'} %}{% include 'compose/theme-toggle.html' %}{% endwith %}
</body>
</html>
```

Block props (`p`) are the block's props as in the registry docs (`title`, `description`, `actionLabel`, `links`, …).
Then build the CSS (section 5) and run:

```bash
cargo build --bin site
./target/debug/site dev --preset corporate --port 8000
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8000/ui8kit   # 200
npx -y ui8px@^0.4 lint crates/ui8kit resources/views/ui8kit.html       # 0 violations (ui8px >= 0.4 reads Jinja expressions)
```

Notes for Laravel Rust: its engine runs `SemiStrict` with an `escape`/`e` filter that fails on undefined; the kit
templates never pipe a possibly-undefined value into `|e`. `asset_path` is a helper of the starter's `ui` kit; outside
the starter, link `/vendor/ui8kit/ui8kit.css` directly.

See also: [codegen docs/runtimes/minijinja.md](https://github.com/ui8kit/codegen/blob/main/docs/runtimes/minijinja.md).
