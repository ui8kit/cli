import path from "path"
import prompts from "prompts"
import { Component } from "../registry/schema.js"
import type { Config } from "../registry/schema.js"
import {
  getCdnUrls,
  getSchemaUrl,
  SCHEMA_CONFIG,
  type CdnResolutionOptions,
  type Framework,
  type ImportStyle,
  type RegistryType,
  type Runtime,
  FRAMEWORKS,
  RUNTIMES,
  AVAILABLE_FRAMEWORKS,
  experimentalRuntimeError,
  isExperimentalRuntime,
} from "../utils/schema-config.js"
import { CLI_MESSAGES } from "../utils/cli-messages.js"
import { handleError } from "../utils/errors.js"
import { logger, Spinner } from "../utils/logger.js"
import { installDependencies } from "../utils/package-manager.js"
import {
  assertInsideRoot,
  defaultAliasesForDir,
  normalizeDir,
} from "../utils/paths.js"
import { detectFrameworkHint, findConfig, saveConfig, hasPackageJson } from "../utils/project.js"
import { ensureDir as fsEnsureDir, writeFile, writeJson } from "../utils/fs.js"
import { planItemFiles, renderRulesContent } from "../utils/install-plan.js"
import { exactVersion, pinnedLockSource, readLock, updateLock, type LockEntryInput } from "../utils/lock.js"
import fs from "fs"
import { collectToolchainHints, isServerRuntime, printToolchainHints } from "../utils/server-runtime.js"

export { renderRulesContent }

export interface InitOptions {
  yes?: boolean
  registry?: string
  registryUrl?: string
  registryVersion?: string
  strictCdn?: boolean
  importStyle?: ImportStyle
  framework?: string
  runtime?: string
  dir?: string
  skipCore?: boolean
}

export interface InitConfigOptions {
  yes: boolean
  registry: string
  globalCss?: string
  aliasComponents?: string
  importStyle?: ImportStyle
  framework?: Framework
  runtime?: Runtime
  dir?: string
  registryUrl?: string
  registryVersion?: string
  strictCdn?: boolean
  cdnBaseUrls?: string[]
}

async function fetchJsonFromRegistry<T>(url: string): Promise<T | null> {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 10_000)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  } finally {
    clearTimeout(timeoutId)
  }
}

function resolveImportStyle(raw?: ImportStyle): ImportStyle {
  return raw === "package" ? "package" : "alias"
}

function asFramework(value?: string): Framework {
  if (value && (FRAMEWORKS as readonly string[]).includes(value)) {
    return value as Framework
  }
  return "none"
}

/** Explicit --framework / --runtime values must be known (no silent fallback). */
export function assertKnownInitOptions(options: { framework?: string; runtime?: string }): void {
  if (isExperimentalRuntime(options.framework)) throw experimentalRuntimeError(options.framework!, "--framework")
  if (isExperimentalRuntime(options.runtime)) throw experimentalRuntimeError(options.runtime!, "--runtime")
  if (options.framework && !(FRAMEWORKS as readonly string[]).includes(options.framework)) {
    throw new Error(`Unknown --framework "${options.framework}". Valid: ${AVAILABLE_FRAMEWORKS.join(", ")}`)
  }
  if (options.runtime && !(RUNTIMES as readonly string[]).includes(options.runtime)) {
    throw new Error(`Unknown --runtime "${options.runtime}". Valid: ${RUNTIMES.join(", ")}`)
  }
}

function asRuntime(value?: string, framework?: Framework): Runtime | undefined {
  if (value && (RUNTIMES as readonly string[]).includes(value)) {
    return value as Runtime
  }
  if (framework && (RUNTIMES as readonly string[]).includes(framework)) {
    return framework as Runtime
  }
  return undefined
}

/** Default `--dir` of the MiniJinja kit: the local crate root (`ui8kit_minijinja = { path = "crates/ui8kit" }`). */
export const MINIJINJA_DEFAULT_DIR = "crates/ui8kit"

export function buildInitConfig(options: InitConfigOptions): Config {
  const framework = asFramework(options.framework)
  const runtime = asRuntime(options.runtime, framework)
  const dir = normalizeDir(options.dir || (runtime === "minijinja" ? MINIJINJA_DEFAULT_DIR : SCHEMA_CONFIG.defaultDir))
  const aliases = defaultAliasesForDir(dir, runtime)
  const importStyle = resolveImportStyle(options.importStyle)
  if (importStyle === "package") {
    logger.warn('--import-style package (@ui8kit/core) is deprecated and will be removed; use "alias".')
  }
  const globalCss = options.globalCss || (dir === "src" ? "src/index.css" : `${dir}/app.css`)

  if (!options.yes && options.aliasComponents?.trim()) {
    aliases["@/components"] = options.aliasComponents.trim()
  }

  return {
    $schema: getSchemaUrl(),
    contractVersion: SCHEMA_CONFIG.cliContractVersion,
    framework,
    runtime,
    // Server runtimes ship no TS sources.
    typescript: !isServerRuntime(runtime),
    globalCss,
    dir,
    aliases,
    registry: SCHEMA_CONFIG.defaultRegistry,
    registryUrl: options.registryUrl,
    registryVersion: options.registryVersion,
    cdnBaseUrls: options.cdnBaseUrls,
    strictCdn: options.strictCdn,
    importStyle,
  }
}

export async function initCommand(options: InitOptions) {
  const registryName = options.registry || SCHEMA_CONFIG.defaultRegistryType
  const cdnOptions: CdnResolutionOptions = {
    registryUrl: options.registryUrl,
    registryVersion: options.registryVersion,
    strictCdn: options.strictCdn,
  }

  try {
    assertKnownInitOptions(options)
  } catch (error) {
    handleError(error)
    return
  }

  logger.info(CLI_MESSAGES.info.initializing(registryName))


  const existingConfig = await findConfig(registryName)
  if (existingConfig && !options.yes) {
    const { overwrite } = await prompts({
      type: "confirm",
      name: "overwrite",
      message: CLI_MESSAGES.prompts.overwrite(registryName),
      initial: false,
    })
    if (!overwrite) {
      logger.warn(CLI_MESSAGES.info.installationCancelled)
      return
    }
  }

  const detected = await detectFrameworkHint()
  let config: Config

  if (options.yes) {
    config = buildInitConfig({
      ...cdnOptions,
      yes: true,
      registry: registryName,
      framework: asFramework(options.framework || detected),
      runtime: asRuntime(options.runtime, asFramework(options.framework || detected)),
      dir: options.dir,
      importStyle: options.importStyle,
    })
  } else {
    const responses = await prompts([
      {
        type: "select",
        name: "framework",
        message: "Framework / stack",
        choices: AVAILABLE_FRAMEWORKS.map((f) => ({ title: f, value: f })),
        initial: Math.max(0, AVAILABLE_FRAMEWORKS.indexOf(asFramework(options.framework || detected))),
      },
      {
        type: "text",
        name: "dir",
        message: "Install root (dir)",
        initial: (prev: string) => options.dir || (prev === "minijinja" ? MINIJINJA_DEFAULT_DIR : "src"),
      },
      {
        type: "text",
        name: "globalCss",
        message: CLI_MESSAGES.prompts.globalCss,
        initial: "src/index.css",
      },
      {
        type: "text",
        name: "registryUrl",
        message: "Registry CDN base URL (empty = defaults)",
        initial: options.registryUrl || "",
      },
      {
        type: "select",
        name: "importStyle",
        message: "Import style for TS/TSX rewrites",
        choices: [
          { title: "Alias imports (recommended)", value: "alias" as ImportStyle },
          { title: "Package imports (@ui8kit/core, deprecated)", value: "package" as ImportStyle },
        ],
        initial: 0,
      },
    ])

    const framework = asFramework(responses.framework)
    config = buildInitConfig({
      yes: false,
      registry: registryName,
      framework,
      runtime: asRuntime(undefined, framework),
      dir: responses.dir || (framework === "minijinja" ? MINIJINJA_DEFAULT_DIR : "src"),
      globalCss: responses.globalCss,
      importStyle: resolveImportStyle(responses.importStyle),
      registryUrl: responses.registryUrl || options.registryUrl,
      registryVersion: options.registryVersion,
      strictCdn: options.strictCdn,
    })
  }

  // Decided after the framework/runtime choice (flags or prompts). Server runtimes
  // (templ/htmltemplate/latte/twig/jinja2/minijinja) never get a package.json: their deps are go/composer/pip/cargo.
  if (!isServerRuntime(config.runtime) && !(await hasPackageJson())) {
    logger.warn("No package.json found — creating minimal package.json for CLI tooling.")
    await writeJson(
      path.join(process.cwd(), "package.json"),
      { name: path.basename(process.cwd()) || "app", private: true },
      { spaces: 2 },
    )
  }

  // Never switch the registry of an installed project silently: keep the source its lock records.
  if (!config.registryUrl) {
    const pinned = pinnedLockSource(await readLock(), getCdnUrls(registryName as RegistryType, { runtime: config.runtime }))
    if (pinned) {
      config.registryUrl = pinned
      logger.warn(
        `ui8kit.lock.json records items from ${pinned}: keeping that registry (registryUrl) so utils stay compatible ` +
          `with the installed primitives. Pass --registry-url to switch (then re-add the primitives with --force).`,
      )
    }
  }

  const spinner = new Spinner(CLI_MESSAGES.info.initializing(registryName)).start()

  try {
    await saveConfig(config)

    // No empty scaffolding: only folders the installed files actually use are created.
    let written: string[] = []
    let coreComponents: Component[] = []
    if (!options.skipCore) {
      spinner.text = "Installing core utils from registry (best-effort)..."
      ;({ written, components: coreComponents } = await installCoreFiles(registryName as RegistryType, config, spinner, {
        ...cdnOptions,
        // Interactive answers (registry URL prompt) live in config, not in the CLI options.
        registryUrl: config.registryUrl || cdnOptions.registryUrl,
        cdnBaseUrls: config.cdnBaseUrls,
        runtime: config.runtime,
      }))
    }

    const css = pickGlobalCss(config.globalCss, written)
    if (css !== config.globalCss) {
      config.globalCss = css
      await saveConfig(config)
    }

    spinner.succeed(CLI_MESSAGES.success.initialized(registryName))
    logger.success(`\n✅ ${CLI_MESSAGES.success.setupComplete(registryName)}`)
    console.log(`\nContract ${SCHEMA_CONFIG.cliContractVersion} · dir=${config.dir} · framework=${config.framework}`)
    const dirs = [...new Set(written.map((file) => path.posix.dirname(file)))].sort()
    if (dirs.length > 0) {
      console.log("\nInstalled into:")
      for (const dir of dirs) console.log(`  ${dir}/`)
    }
    printToolchainHints(collectToolchainHints(coreComponents, config), logger)
    console.log("\nNext steps:")
    CLI_MESSAGES.examples.init.forEach((example) => console.log(`  ${example}`))
  } catch (error) {
    spinner.fail(CLI_MESSAGES.errors.buildFailed)
    handleError(error)
  }
}

interface RegistryIndex {
  components: Array<{ name: string; type: string }>
  version?: string
}

interface CoreComponentDescriptor {
  name: string
  type: string
  component: Component
  base: string
}

async function installCoreFiles(
  registryType: RegistryType,
  config: Config,
  spinner: Spinner,
  cdnResolution: CdnResolutionOptions = {},
): Promise<{ written: string[]; components: Component[] }> {
  const cdnUrls = getCdnUrls(registryType, cdnResolution)

  let registryIndex: RegistryIndex | null = null
  for (const baseUrl of cdnUrls) {
    const indexData = await fetchJsonFromRegistry<RegistryIndex>(`${baseUrl}/index.json`)
    if (indexData?.components) {
      registryIndex = indexData
      break
    }
  }

  if (!registryIndex) {
    spinner.text = "Registry unreachable — skipping core install"
    logger.warn("Could not reach registry to install core lib/utils/variants")
    return { written: [], components: [] }
  }

  const coreRefs = registryIndex.components.filter(
    (c) =>
      c.type === "registry:lib" ||
      c.type === "registry:utils" ||
      c.type === "registry:variants" ||
      c.type === "registry:rules",
  )

  if (coreRefs.length === 0) {
    spinner.text = "No core registry items found — skipping"
    return { written: [], components: [] }
  }

  const loaded: CoreComponentDescriptor[] = []
  const deps = new Set<string>()

  for (const item of coreRefs) {
    spinner.text = `Fetching ${item.name}...`
    const found = await fetchCoreComponent(item.name, item.type, cdnUrls)
    if (!found) continue
    const { component, base } = found
    loaded.push({ name: item.name, type: item.type, component, base })
    for (const d of component.dependencies ?? []) deps.add(d)
  }

  const written: string[] = []
  const lockEntries: LockEntryInput[] = []
  for (const descriptor of loaded) {
    spinner.text = `Installing ${descriptor.name}...`
    const files = await writePlannedFiles(descriptor.component, config)
    written.push(...files.map((f) => f.rel))
    lockEntries.push({
      name: descriptor.component.name,
      type: descriptor.component.type,
      source: descriptor.base,
      version: exactVersion(descriptor.component.digest, registryIndex.version),
      runtime: descriptor.component.runtime ?? config.runtime,
      files,
    })
  }
  try {
    await updateLock(lockEntries)
  } catch (error) {
    logger.warn(`Could not write ui8kit.lock.json: ${(error as Error).message}`)
  }

  if (isServerRuntime(config.runtime)) {
    if (deps.size > 0) logger.warn(`npm dependencies ignored for server runtime ${config.runtime}: ${[...deps].join(", ")}`)
    deps.clear()
  }
  if (deps.size > 0) {
    spinner.text = "Installing core dependencies..."
    try {
      await installDependencies(Array.from(deps), { useSpinner: false })
    } catch {
      logger.warn("Could not install some core npm dependencies — install manually if needed")
    }
  }

  spinner.text = `Installed ${loaded.length} core items`
  return { written, components: loaded.map((d) => d.component) }
}

async function fetchCoreComponent(
  name: string,
  type: string,
  cdnUrls: string[],
): Promise<{ component: Component; base: string } | null> {
  const folders =
    type === "registry:rules"
      ? ["rules"]
      : type === "registry:lib"
      ? ["lib", "components/lib"]
      : type === "registry:utils"
        ? ["utils", "lib"]
        : type === "registry:variants"
          ? ["variants", "components/variants"]
          : ["components/ui", "ui"]

  for (const baseUrl of cdnUrls) {
    for (const folder of folders) {
      const component = await fetchJsonFromRegistry<Component>(`${baseUrl}/${folder}/${name}.json`)
      if (component?.files?.length) return { component, base: baseUrl }
    }
  }
  return null
}

/** Write an item's planned files (rules → app root with placeholders; others → `dir`). */
async function writePlannedFiles(component: Component, config: Config): Promise<Array<{ rel: string; content: string }>> {
  const planned = planItemFiles(component, config, config.runtime)
  for (const { rel, content } of planned) {
    const targetPath = assertInsideRoot(process.cwd(), rel)
    await fsEnsureDir(path.dirname(targetPath))
    await writeFile(targetPath, content, "utf-8")
  }
  return planned.map(({ rel, content }) => ({ rel, content }))
}

/**
 * `globalCss` must name a file of the project. When the configured one does not exist and the registry just
 * installed a styles entry (`<dir>/styles/index.css`, else the only `index.css`), point at that entry.
 */
export function pickGlobalCss(globalCss: string, written: string[], cwd = process.cwd()): string {
  if (globalCss && fs.existsSync(path.join(cwd, globalCss))) return globalCss
  const css = written.filter((f) => f.endsWith(".css"))
  const entry = css.find((f) => /(^|\/)styles\/index\.css$/.test(f)) ?? (css.filter((f) => f.endsWith("/index.css")).length === 1 ? css.find((f) => f.endsWith("/index.css")) : undefined)
  return entry ?? globalCss
}
