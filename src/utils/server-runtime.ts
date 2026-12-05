import fs from "node:fs"
import path from "node:path"
import type { Component, Config } from "../registry/schema.js"
import { normalizeDir, resolveFileInstallPath, toPosix } from "./paths.js"

/** Server-template runtimes: toolchain deps are Go modules / Composer / pip / Cargo, never npm. */
export const SERVER_RUNTIMES = ["templ", "htmltemplate", "latte", "twig", "jinja2", "minijinja"] as const
export type ServerRuntime = (typeof SERVER_RUNTIMES)[number]

export function isServerRuntime(value: string | undefined): value is ServerRuntime {
  return value !== undefined && (SERVER_RUNTIMES as readonly string[]).includes(value)
}

/** Import path baked into generated templ code (registry `utils` item `meta.go.importPath`). */
export const TEMPL_UTILS_IMPORT = "github.com/ui8kit/codegen/generated/templ/utils"
/** Import path baked into generated Go html/template code (`ui/*.go`). */
export const HTMLTEMPLATE_UTILS_IMPORT = "github.com/ui8kit/codegen/generated/htmltemplate/utils"

/** Go runtimes: the installed `.go` / `.templ` files import the kit's utils package. */
export const GO_RUNTIMES = new Set(["templ", "htmltemplate"])

/** Utils import baked into a runtime's generated Go code. */
export function goUtilsImportFor(runtime: string | undefined): string {
  return runtime === "htmltemplate" ? HTMLTEMPLATE_UTILS_IMPORT : TEMPL_UTILS_IMPORT
}

/** `module` directive of a go.mod file, or undefined. */
export function parseGoModulePath(goMod: string): string | undefined {
  const stripped = goMod.replace(/\r\n/g, "\n").replace(/\/\/.*$/gm, "")
  const m = stripped.match(/^\s*module\s+("?)([^\s"]+)\1\s*$/m)
  return m?.[2]
}

export function readGoModulePath(cwd = process.cwd()): string | undefined {
  try {
    return parseGoModulePath(fs.readFileSync(path.join(cwd, "go.mod"), "utf-8"))
  } catch {
    return undefined
  }
}

/** App-relative folder (posix) where the `utils` item lands, e.g. `internal/utils`. */
export function templUtilsDir(config: Config): string {
  const probe = "utils/utils.go"
  return path.posix.dirname(toPosix(resolveFileInstallPath({ path: probe, target: probe, content: "" } as any, "registry:utils", config)))
}

/** Go import path of the installed utils package: `<module>/<utils dir>`. */
export function templUtilsImport(modulePath: string, config: Config): string {
  return `${modulePath.replace(/\/+$/, "")}/${templUtilsDir(config)}`
}

export function isGoSourceFile(rel: string): boolean {
  return /\.(go|templ)$/i.test(rel)
}

/** Rewrite the quoted Go import `"<from>"` (and `"<from>/…"`) to `to`. */
export function rewriteGoImport(content: string, from: string, to: string): string {
  if (!from || from === to) return content
  const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  return content.replace(new RegExp(`"${escaped}(/[^"]*)?"`, "g"), (_m, rest: string | undefined) => `"${to}${rest ?? ""}"`)
}

function itemImportPath(component: Component, runtime?: string): string {
  const p = component.meta?.go?.importPath
  return typeof p === "string" && p ? p : goUtilsImportFor(component.runtime ?? runtime)
}

/**
 * Content transform for Go installs (templ, html/template): point generated imports at the app's own utils package.
 * Without go.mod (or module directive) the content is left unchanged (see `toolchainHints`).
 */
export function transformTemplContent(content: string, component: Component, config: Config, cwd = process.cwd(), runtime?: string): string {
  const mod = readGoModulePath(cwd)
  if (!mod) return content
  const from = itemImportPath(component, runtime)
  const to = templUtilsImport(mod, config)
  const out = rewriteGoImport(content, from, to)
  // html/template: the compositions and blocks (registry.buildy.tw) also import the kit's sibling packages
  // (<kit>/ui, /compose, /blocks, /orgutils, /icons); they land next to utils, so the kit module root maps to the utils parent.
  if ((component.runtime ?? runtime) !== "htmltemplate" || !from.endsWith("/utils") || !to.endsWith("/utils")) return out
  return rewriteGoImport(out, from.slice(0, -"/utils".length), to.slice(0, -"/utils".length))
}

export interface ToolchainHints {
  /** Shell commands to run manually (deduped, order of first appearance). */
  commands: string[]
  /** Extra notes / snippets (deduped). */
  notes: string[]
  warnings: string[]
}

function substituteDir(value: string, config: Config): string {
  const dir = normalizeDir(config.dir || "src")
  return toPosix(value.replace(/<dir>/g, dir)).replace(/\/{2,}/g, "/")
}

/**
 * Non-npm requirements of installed server-runtime items, read from item `meta`
 * (`meta.go.require`, `meta.composer.require` / `autoload`, `meta.python.requirements`).
 * Quoted with double quotes so the commands work in bash, zsh, PowerShell and cmd.
 */
export function collectToolchainHints(components: Component[], config: Config, cwd = process.cwd()): ToolchainHints {
  const commands: string[] = []
  const notes: string[] = []
  const warnings: string[] = []
  const add = (list: string[], v: string) => {
    if (!list.includes(v)) list.push(v)
  }
  let goRuntime: string | undefined
  for (const c of components) {
    const meta = (c.meta ?? {}) as Record<string, any>
    if (c.runtime && GO_RUNTIMES.has(c.runtime)) goRuntime ??= c.runtime
    else if (meta.go) goRuntime ??= "templ"
    if (c.runtime === "htmltemplate" && c.type === "registry:utils") {
      add(
        notes,
        `Go html/template: import the kit package "<module>/${normalizeDir(config.dir || "src")}/ui" and parse your views with ui.Funcs():\n` +
          `  template.New("page").Funcs(ui.Funcs())\n` +
          `  Laravel Go: laravel.Options{ViewFuncs: func(ctx context.Context) template.FuncMap { return ui.Funcs() }}\n` +
          `  Templates: {{ ui8kit_render "button" (ui8kit_dict "Variant" "outline" "Children" "Save") }}`,
      )
    }
    for (const req of Array.isArray(meta.go?.require) ? meta.go.require : []) {
      if (typeof req === "string") add(commands, `go get ${req}`)
    }
    const composerReq = meta.composer?.require
    if (composerReq && typeof composerReq === "object") {
      for (const [pkg, constraint] of Object.entries(composerReq)) {
        if (pkg === "php" || pkg.startsWith("ext-")) {
          add(notes, `Requires ${pkg} ${constraint}`)
          continue
        }
        add(commands, `composer require "${pkg}:${constraint}"`)
      }
    }
    const psr4 = meta.composer?.autoload?.["psr-4"]
    if (psr4 && typeof psr4 === "object") {
      const mapped = Object.fromEntries(Object.entries(psr4).map(([ns, dir]) => [ns, substituteDir(String(dir), config)]))
      add(
        notes,
        `Add to composer.json, then run "composer dump-autoload":\n${JSON.stringify({ autoload: { "psr-4": mapped } }, null, 2)}`,
      )
    }
    for (const req of Array.isArray(meta.python?.requirements) ? meta.python.requirements : []) {
      if (typeof req === "string") add(commands, `pip install "${req}"`)
    }
    if (meta.cargo && typeof meta.cargo === "object") {
      for (const n of cargoHints(meta.cargo, config, cwd, warnings)) add(notes, n)
    }
  }
  if (goRuntime && !readGoModulePath(cwd)) {
    const utilsDir = templUtilsDir(config)
    const from = goUtilsImportFor(goRuntime)
    const label = goRuntime === "htmltemplate" ? "html/template" : "templ"
    add(
      warnings,
      `No go.mod (module directive) in ${cwd}: generated ${label} code still imports "${from}".\n` +
        `   Fix: run "go mod init <module>" here and re-run "ui8kit add <items> --force",\n` +
        `   or replace "${from}" with "<module>/${utilsDir}" in every *.templ / *.go file under ${normalizeDir(config.dir || "src")}/.`,
    )
  }
  return { commands, notes, warnings }
}

/** Cargo.toml in `cwd`, or undefined. */
export function readCargoToml(cwd = process.cwd()): string | undefined {
  try {
    return fs.readFileSync(path.join(cwd, "Cargo.toml"), "utf-8")
  } catch {
    return undefined
  }
}

/** Whether a Cargo.toml manifest depends on MiniJinja (directly, or Laravel Rust with its `minijinja` feature). */
export function cargoUsesMiniJinja(cargoToml: string): boolean {
  const text = cargoToml.replace(/#.*$/gm, "")
  return /^\s*minijinja\s*=/m.test(text) || /^\s*laravel-rust\s*=.*["']minijinja["']/m.test(text)
}

/**
 * MiniJinja (`meta.cargo`): the kit is a local crate at `<dir>` — the app's Cargo.toml needs the path dependency
 * and the environment needs `register`. Cargo.toml is never edited; an existing dependency line is detected.
 */
function cargoHints(cargo: Record<string, any>, config: Config, cwd: string, warnings: string[]): string[] {
  const crate = typeof cargo.crate === "string" && cargo.crate ? cargo.crate : "ui8kit_minijinja"
  const dir = normalizeDir(config.dir || "src")
  const dependency = typeof cargo.dependency === "string" ? substituteDir(cargo.dependency, config) : `${crate} = { path = "${dir}" }`
  const notes: string[] = []
  const manifest = readCargoToml(cwd)
  if (manifest === undefined) {
    const w = `No Cargo.toml in ${cwd}: ${crate} is a local crate at ${dir}/; add it to your app's Cargo.toml as a path dependency.`
    if (!warnings.includes(w)) warnings.push(w)
  }
  const escaped = crate.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  if (!manifest || !new RegExp(`^\\s*${escaped}\\s*=`, "m").test(manifest)) {
    notes.push(`Add to Cargo.toml (local crate, not on crates.io):\n[dependencies]\n${dependency}`)
  }
  const register = typeof cargo.register === "string" ? cargo.register : `${crate}::register(&mut env)`
  const laravel = typeof cargo.laravel === "string" ? cargo.laravel : `app.views().minijinja(${crate}::register)`
  notes.push(
    `Register the kit in your MiniJinja environment: ${register}\n` +
      `  Laravel Rust: ${laravel}\n` +
      `  Templates: {% import "ui8kit.html" as ui %}{{ ui.button({'Variant': 'outline'}, children='Save') }}\n` +
      `  cargo build (build.rs embeds the installed templates; rebuild after every add).`,
  )
  return notes
}

/** Print hints once (callers pass every component installed in this run). */
export function printToolchainHints(hints: ToolchainHints, log: { warn: (m: string) => void } = console as any): void {
  for (const w of hints.warnings) log.warn(w)
  if (hints.commands.length > 0) {
    console.log("\nToolchain dependencies (not installed automatically, run manually):")
    for (const cmd of hints.commands) console.log(`  ${cmd}`)
  }
  for (const n of hints.notes) console.log(`\n${n}`)
}
