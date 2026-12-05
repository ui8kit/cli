import { getCliVersion } from "./cli-version.js"
import { logger } from "./logger.js"
// Universal UI8Kit CLI configuration — contracts, not frameworks.

export const FRAMEWORKS = [
  "react",
  "svelte",
  "vue",
  "solid",
  "webcomponent",
  "templ",
  "htmltemplate",
  "latte",
  "twig",
  "jinja2",
  "minijinja",
  "none",
] as const

export type Framework = (typeof FRAMEWORKS)[number]

/**
 * Runtimes known to the contract but not published in the registry yet
 * (no r/<runtime>/). Hidden from prompts/help and rejected with a clear error.
 */
export const EXPERIMENTAL_RUNTIMES = ["webcomponent"] as const

/**
 * Opt-in for testing an experimental runtime against a registry that ships it
 * (e.g. the @ui8kit/registry npm package): `UI8KIT_EXPERIMENTAL=webcomponent`.
 */
function experimentalOptIn(value: string): boolean {
  return (process.env.UI8KIT_EXPERIMENTAL ?? "").split(",").map((s) => s.trim()).includes(value)
}

export function isExperimentalRuntime(value: string | undefined): boolean {
  return value !== undefined && (EXPERIMENTAL_RUNTIMES as readonly string[]).includes(value) && !experimentalOptIn(value)
}

/** Frameworks the registry actually ships (what `init` / `add --framework` offer). */
export const AVAILABLE_FRAMEWORKS = FRAMEWORKS.filter(
  (f) => !(EXPERIMENTAL_RUNTIMES as readonly string[]).includes(f),
) as readonly Framework[]

export function experimentalRuntimeError(value: string, source = "--framework"): Error {
  return new Error(
    `${source} "${value}" is experimental: the registry has no r/${value}/ yet, so nothing can be installed. ` +
      `Available: ${AVAILABLE_FRAMEWORKS.filter((f) => f !== "none").join(", ")}. ` +
      `To try it against a registry that ships it anyway, set UI8KIT_EXPERIMENTAL=${value}.`,
  )
}

/** Runtime slice inside a digest registry (often equals framework for JS). */
export const RUNTIMES = [
  "react",
  "svelte",
  "vue",
  "solid",
  "webcomponent",
  "templ",
  "htmltemplate",
  "latte",
  "twig",
  "jinja2",
  "minijinja",
] as const

export type Runtime = (typeof RUNTIMES)[number]

export const COMPONENT_TYPES = [
  "registry:lib",
  "registry:utils",
  "registry:ui",
  "registry:component",
  "registry:composite",
  "registry:block",
  "registry:layout",
  "registry:variants",
  "registry:widget",
  "registry:rules",
  "registry:theme",
] as const

export type ComponentType = (typeof COMPONENT_TYPES)[number]

/**
 * Canonical folders under `{dir}/`.
 * Logical contract shared by all stacks; physical remap via config.paths.
 */
export const CANONICAL_PATHS = {
  lib: "lib",
  utils: "utils",
  components: "components",
  ui: "components/ui",
  blocks: "blocks",
  layouts: "layouts",
  variants: "variants",
  widgets: "widgets",
} as const

export type PathKey = keyof typeof CANONICAL_PATHS

/**
 * Install folder of `registry:theme` files under `{dir}` (registry targets `styles/skins/<file>`), remapped by
 * `paths.themes`. Not a canonical folder: `init` neither creates it nor writes an alias for it.
 */
export const THEME_TARGET_PREFIX = "styles/skins"
export const THEME_PATH_KEY = "themes"

/** Map registry item type → canonical path key / folder under dir */
export const TYPE_TO_FOLDER: Record<ComponentType, string> = {
  "registry:lib": CANONICAL_PATHS.lib,
  "registry:utils": CANONICAL_PATHS.utils,
  "registry:ui": CANONICAL_PATHS.ui,
  "registry:component": CANONICAL_PATHS.components,
  "registry:composite": CANONICAL_PATHS.components,
  "registry:block": CANONICAL_PATHS.blocks,
  "registry:layout": CANONICAL_PATHS.layouts,
  "registry:variants": CANONICAL_PATHS.variants,
  "registry:widget": CANONICAL_PATHS.widgets,
  /** Agent rules: registry folder `rules/`; installed by `init` under the app root (`.cursor/rules/`). */
  "registry:rules": "rules",
  /** Skins (tokens CSS): registry folder `themes/`; files install under `{dir}/styles/skins/` (remap: `paths.themes`). */
  "registry:theme": "themes",
}

/** `registry:rules` has no install folder under `dir` (see `init`). */
export const TYPE_TO_PATH_KEY: Partial<Record<ComponentType, PathKey>> = {
  "registry:lib": "lib",
  "registry:utils": "utils",
  "registry:ui": "ui",
  "registry:component": "components",
  "registry:composite": "components",
  "registry:block": "blocks",
  "registry:layout": "layouts",
  "registry:variants": "variants",
  "registry:widget": "widgets",
}

/**
 * Default install folders under `dir`, matching the default registry
 * (registry.buildy.tw): TS runtimes target `primitives/<name>/…` and
 * `presets/…`, so `@/ui` → `{dir}/primitives`, `@/lib` → `{dir}/presets`.
 * (Server runtimes target `ui/<name>/…`; their files are written to the
 * registry `target`, aliases do not apply.)
 */
export const DEFAULT_INSTALL_FOLDERS: Record<PathKey, string> = {
  ...CANONICAL_PATHS,
  ui: "primitives",
  lib: "presets",
}

/** Default install root (`init --dir` default). */
const DEFAULT_DIR = "src"

/**
 * Directories under `dir` derived from DEFAULT_INSTALL_FOLDERS (single source for
 * `init`, schema defaults and fallbacks), e.g. `{ ui: "./src/ui", … }`.
 */
/** Server-template runtimes on registry.buildy.tw target `ui/<name>/…` and `blocks/presets/…`. */
const SERVER_TEMPLATE_RUNTIMES = new Set(["templ", "htmltemplate", "latte", "twig", "jinja2", "minijinja"])
const SERVER_INSTALL_FOLDERS: Record<PathKey, string> = { ...DEFAULT_INSTALL_FOLDERS, ui: "ui", lib: "blocks/presets" }

/** Install folders for a runtime (registry.buildy.tw layout). */
export function installFoldersFor(runtime?: string): Record<PathKey, string> {
  return runtime && SERVER_TEMPLATE_RUNTIMES.has(runtime) ? SERVER_INSTALL_FOLDERS : DEFAULT_INSTALL_FOLDERS
}

export function buildDefaultDirectories(dir: string = DEFAULT_DIR, runtime?: string): Record<"dir" | PathKey, string> {
  const d = dir.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "")
  const out = { dir: `./${d}` } as Record<"dir" | PathKey, string>
  for (const [key, folder] of Object.entries(installFoldersFor(runtime)) as Array<[PathKey, string]>) {
    out[key] = `./${d}/${folder}`
  }
  return out
}

/** `@` aliases derived from DEFAULT_INSTALL_FOLDERS (`@/ui` → `./src/ui`). */
export function buildDefaultAliases(dir: string = DEFAULT_DIR, runtime?: string): Record<string, string> {
  const dirs = buildDefaultDirectories(dir, runtime)
  const out: Record<string, string> = { "@": dirs.dir }
  for (const key of Object.keys(DEFAULT_INSTALL_FOLDERS) as PathKey[]) {
    out[`@/${key}`] = dirs[key]
  }
  return out
}

/** Primary registry: `https://registry.buildy.tw/<runtime>/index.json`. */
export const DEFAULT_REGISTRY_BASE = "https://registry.buildy.tw"

/**
 * npm mirrors of @ui8kit/registry. Not used by default (different, older layout:
 * `ui/<name>/`); opt in via `--registry-url` or `config.cdnBaseUrls`.
 */
export const NPM_CDN_BASE_URLS = [
  "https://unpkg.com/@ui8kit/registry@latest/r",
  "https://cdn.jsdelivr.net/npm/@ui8kit/registry@latest/r",
] as const

export const SCHEMA_CONFIG = {
  schemaVersion: "http://json-schema.org/draft-07/schema#",
  /** JSON Schemas shipped by @ui8kit/registry (same major as the CLI, from package.json). */
  /** JSON Schemas (registry.json, registry-item.json, config.json) hosted with the registry. */
  baseUrl: "https://registry.buildy.tw/schema",
  cliContractVersion: "2.0.0",

  supportedFrameworks: FRAMEWORKS,
  supportedRuntimes: RUNTIMES,
  componentTypes: COMPONENT_TYPES,

  defaultFramework: "none" as Framework,
  defaultDir: DEFAULT_DIR,
  defaultGlobalCss: "src/index.css",

  defaultAliases: buildDefaultAliases() as Record<string, string>,

  defaultRegistry: "@ui8kit",
  registryTypes: ["ui"] as const,
  defaultRegistryType: "ui" as const,

  /**
   * Default CDN bases (still overridable per-project via config.cdnBaseUrls
   * or --registry-url). `@latest` is a placeholder: it is rewritten to
   * `registryVersion` when set, otherwise to the CLI's own major range
   * (ui8kit 3.x → `@ui8kit/registry@3`), see getCdnUrls.
   */
  cdnBaseUrls: [DEFAULT_REGISTRY_BASE] as readonly string[],

  componentCategories: [
    "lib",
    "utils",
    "ui",
    "components",
    "blocks",
    "layouts",
    "variants",
    "widgets",
  ] as const,

  defaultDirectories: buildDefaultDirectories(),

  descriptions: {
    config: {
      title: "UI8Kit Configuration",
      description: "Universal UI8Kit CLI config (multi-runtime, path contracts)",
    },
    registry: {
      title: "UI8Kit Registry",
      description: "Registry schema for UI8Kit component system",
    },
    registryItem: {
      title: "UI8Kit Registry Item",
      description: "Schema for individual registry items",
    },
  } as const,

  fieldDescriptions: {
    schema: "JSON Schema URL",
    framework: "Project framework / stack hint",
    runtime: "Registry runtime: react|vue|svelte|solid|templ|htmltemplate|latte|twig|jinja2|minijinja (webcomponent: experimental, not published)",
    typescript: "Whether the project uses TypeScript",
    globalCss: "Path to global styles entry (Tailwind)",
    dir: "Install root for kit files (src, web/src, internal, …)",
    paths: "Optional remap of canonical folders under dir",
    aliases: "Path aliases for import rewrites",
    registry: "Default component registry name",
    componentsDir: "Deprecated: use dir + paths",
    libDir: "Deprecated: use dir + paths.lib",
    registryUrl: "Explicit registry CDN/base URL override",
    registryVersion: "Registry version, range or dist-tag (default: CLI major, e.g. 3)",
    cdnBaseUrls: "Full ordered list of registry base URLs (replaces defaults when set)",
    strictCdn: "When registryUrl is set, do not fall back to other CDNs",
    importStyle: "How TS/TSX imports are rewritten: alias or package",
    registryName: "Registry name",
    registryHomepage: "Registry homepage URL",
    registryType: "Registry type (e.g., ui)",
    lastUpdated: "Last update timestamp",
    categories: "Available component categories",
    components: "Component metadata for quick lookup",
    items: "Full component definitions",
  } as const,

  packageAliases: {
    core: "@ui8kit/core",
  } as const,

  importStyle: {
    alias: "alias",
    package: "package",
  } as const,
} as const

export type RegistryType = (typeof SCHEMA_CONFIG.registryTypes)[number]
export type ImportStyle = (typeof SCHEMA_CONFIG.importStyle)[keyof typeof SCHEMA_CONFIG.importStyle]

export const TYPE_TO_FOLDER_LEGACY = TYPE_TO_FOLDER

export interface CdnResolutionOptions {
  registryUrl?: string
  registryVersion?: string
  strictCdn?: boolean
  /** Project-level CDN list; when set, replaces SCHEMA_CONFIG.cdnBaseUrls */
  cdnBaseUrls?: string[]
  /**
   * Runtime of the project. Registry digests >= 3.0.0 are published per
   * runtime (`r/<runtime>/`), so the default CDN bases get `/<runtime>`
   * appended when `registryVersion` is 3+. An explicit `registryUrl` is used
   * as-is (point it at the runtime folder).
   */
  runtime?: string
}

/** `@<cli major>` (e.g. `@3`), or `@latest` when the CLI version is unknown/0.x. */
export function registryMajorSuffix(): string {
  const major = getCliMajor()
  return major ? `@${major}` : "@latest"
}

/** Major of the running CLI (`3.0.1` → `3`), from its own package.json. */
export function getCliMajor(): string {
  const m = getCliVersion().match(/^(\d+)\./)
  return m && m[1] !== "0" ? m[1]! : ""
}

/**
 * Registry version used for `@latest` placeholders: explicit `registryVersion`,
 * else the CLI's major range (same major as the CLI), else unchanged.
 */
export function effectiveRegistryVersion(version?: string): string | undefined {
  const explicit = version?.trim()
  if (explicit) return explicit
  return getCliMajor() || undefined
}

/**
 * Registry digests >= 3 publish one registry per runtime under `r/<runtime>/`.
 * Numeric versions/ranges (`3`, `3.0.0`, `^3.1`) decide by major; dist-tags
 * (`canary`, `next`, `latest`) follow the CLI's major.
 */
export function isPerRuntimeRegistryVersion(version?: string): boolean {
  const v = version?.trim().replace(/^@/, "").replace(/^[\^~=v]+/, "")
  if (!v) return false
  const m = v.match(/^(\d+)(?:\.|$)/)
  if (m) return Number(m[1]) >= 3
  return Number(getCliMajor() || 0) >= 3
}

function normalizeCdnVersion(version?: string): string {
  if (!version) return ""
  const normalized = version.trim()
  if (!normalized) return ""
  return normalized.startsWith("@") ? normalized : `@${normalized}`
}

function applyRegistryVersion(baseUrl: string, version?: string): string {
  const normalizedVersion = normalizeCdnVersion(version)
  if (!normalizedVersion) return baseUrl
  return baseUrl.replace(/@latest(?=\/|$)/g, normalizedVersion)
}

/**
 * npm-style package segment with a version in a URL path:
 * `/@scope/name@<version>` or `/name@<version>` (dist-tag, range or exact).
 */
const NPM_VERSION_SEGMENT = /(\/(?:@[^/@]+\/)?[^/@]+)@([^/]+)(?=\/|$)/

/** True when `url` has an npm-style `name@<version>` segment `--registry-version` can rewrite. */
export function hasNpmVersionSegment(url: string): boolean {
  return NPM_VERSION_SEGMENT.test(url)
}

const warnedIgnoredVersion = new Set<string>()

/**
 * Explicit `registryUrl` + version:
 *  - URL has an npm-style `@<version>` segment → that segment is replaced
 *    (explicit version), or `@latest` → effective version (CLI major);
 *  - otherwise the URL is used as-is and an explicit version is ignored with a warning
 *    (brand/self-hosted domains version through their own paths).
 */
function applyVersionToExplicitUrl(url: string, explicitVersion: string | undefined, effective?: string): string {
  const explicit = normalizeCdnVersion(explicitVersion)
  if (explicit) {
    if (hasNpmVersionSegment(url)) {
      return url.replace(NPM_VERSION_SEGMENT, (_m, pkg: string) => `${pkg}${explicit}`)
    }
    if (!warnedIgnoredVersion.has(url)) {
      warnedIgnoredVersion.add(url)
      logger.warn(
        `--registry-version ${explicitVersion!.trim()} ignored for ${url}: the URL has no npm-style "@<version>" segment ` +
          `(version it through its own path, e.g. .../@ui8kit/registry@3/r/<runtime>)`,
      )
    }
    return url
  }
  return applyRegistryVersion(url, effective)
}

function normalizeCdnBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "")
}

/**
 * Resolve ordered CDN base URLs.
 * Priority: explicit registryUrl → config.cdnBaseUrls → built-in defaults.
 * strictCdn + registryUrl → only that URL.
 */
export function getCdnUrls(_registryType: RegistryType, options: CdnResolutionOptions = {}): string[] {
  const version = effectiveRegistryVersion(options.registryVersion)
  const defaults = (options.cdnBaseUrls?.length
    ? options.cdnBaseUrls
    : [...SCHEMA_CONFIG.cdnBaseUrls]
  )
    .map((url) => applyRegistryVersion(url, version))
    .map((url) =>
      options.runtime && isPerRuntimeRegistryVersion(version)
        ? `${normalizeCdnBaseUrl(url)}/${options.runtime}`
        : url,
    )

  const resolved: string[] = []
  const explicitUrl = options.registryUrl
    ? normalizeCdnBaseUrl(
        applyVersionToExplicitUrl(normalizeCdnBaseUrl(options.registryUrl), options.registryVersion, version),
      )
    : ""

  if (explicitUrl) resolved.push(explicitUrl)

  if (!options.strictCdn || !explicitUrl) {
    resolved.push(...defaults)
  }

  return [...new Set(resolved)]
}

export function filterRealDependencies(dependencies: string[]): string[] {
  return dependencies.filter((dep) => {
    if (dep.startsWith("@/") || dep.startsWith("./") || dep.startsWith("../")) return false
    if (dep.startsWith("~/")) return false
    if (dep.startsWith("@ui8kit/") || dep.startsWith("ui8kit/")) return false
    if (dep.includes("\\") || (dep.includes("/") && !dep.startsWith("@") && !dep.includes("://"))) {
      return false
    }
    if (dep.trim() === "") return false
    if (dep.startsWith("file:")) return false
    return true
  })
}

export function isExternalDependency(moduleName: string): boolean {
  return (
    !moduleName.startsWith(".") &&
    !moduleName.startsWith("@/") &&
    !moduleName.startsWith("~/") &&
    !moduleName.startsWith("@ui8kit/") &&
    !moduleName.includes("\\") &&
    moduleName !== "" &&
    !moduleName.startsWith("file:")
  )
}

export function getSchemaRef(schemaName: string): string {
  return `${SCHEMA_CONFIG.baseUrl}/${schemaName}.json`
}

export function getSchemaUrl(schemaName?: string): string {
  if (schemaName) return getSchemaRef(schemaName)
  return `${SCHEMA_CONFIG.baseUrl}/config.json`
}

/** @deprecated use TYPE_TO_FOLDER + config.dir */
export function getInstallPath(registryType: RegistryType, componentType: string): string {
  const folder = TYPE_TO_FOLDER[componentType as ComponentType] || "components"
  return `src/${folder}`
}
