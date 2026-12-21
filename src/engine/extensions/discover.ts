import fs from 'node:fs'
import path from 'node:path'
import type {
  DiscoveredEditorExtension,
  DiscoveredExtensionModule,
  EditorExtensionContributionKind,
  EditorExtensionManifest
} from '@shared/extensions/manifest'
import { modules as moduleRegistry } from '../modules/registry'
import { registerRunNode, unregisterRunNodesByOwner, type RunNodeDef } from '../storyboards/registry'
import { paths } from '../util/paths'
import { reportError } from '../util/report'
import { clearMapGenOwner, mapGenSdk } from '@shared/extensions/mapGen/sdk'
import { TextStoryRecipeDef, registerStoryRecipe, storyRecipeRegistry } from '@shared/extensions/storyboards/recipes'
import { TextLogicRecipeDef, registerLogicRecipe, logicRecipeRegistry } from '@shared/extensions/logicBoards/recipes'

const loadedNodeOwners = new Set<string>()

/**
 * Registers engine-side `RunNodeDef` handlers from any discovered `nodes` extension modules
 * so custom Storyboard nodes execute live inside `src/engine/storyboards/runner.ts`.
 * Extensions opt in by calling `sdk.registerRunNode(kind, { effect, step })` inside their entry function.
 */
function syncEngineNodeRunners(discovered: DiscoveredEditorExtension[]): void {
  for (const owner of loadedNodeOwners) {
    unregisterRunNodesByOwner(owner)
  }
  loadedNodeOwners.clear()

  for (const ext of discovered) {
    const ownerId = `ext:${ext.manifest.id}`
    const nodeMods = ext.modules.filter((m) => m.kind === 'nodes')
    if (nodeMods.length === 0) continue

    const engineSdk = {
      ownerId,
      registerRunNode: (kind: string, def: RunNodeDef) => registerRunNode(kind, def, ownerId),
      // No-op stubs for renderer-only methods so a single unified node file can run cleanly in both contexts!
      registerGraphNode: () => () => undefined
    }

    for (const mod of nodeMods) {
      try {
        const fn = new Function('sdk', `${mod.code}\n;if (typeof register === 'function') register(sdk);`) as (
          sdk: typeof engineSdk
        ) => void
        fn(engineSdk)
        loadedNodeOwners.add(ownerId)
      } catch {
        // Renderer-only extension files or syntax issues are reported on the renderer side
        continue
      }
    }
  }
}

const loadedMapGenOwners = new Set<string>()
let mapGenSync: Promise<void> = Promise.resolve()

/**
 * Registers map generator content (archetypes, nodes, recipes, materials, Biomes) from discovered `mapGenerators`
 * modules in the engine as well, so map graphs run without the window see them. Same contract as the window: an
 * ES module exporting `activate(sdk)`; the window-only Inspector and Problems registrations do nothing here.
 */
async function syncEngineMapGen(discovered: DiscoveredEditorExtension[]): Promise<void> {
  for (const owner of loadedMapGenOwners) clearMapGenOwner(owner)
  loadedMapGenOwners.clear()

  for (const ext of discovered) {
    const ownerId = `ext:${ext.manifest.id}`
    const sdk = { ...mapGenSdk(ownerId), ownerId, registerMapGenInspector: () => () => undefined, registerMapGenGraphCheck: () => () => undefined }
    for (const mod of ext.modules.filter((m) => m.kind === 'mapGenerators')) {
      try {
        const url = `data:text/javascript;base64,${Buffer.from(mod.code).toString('base64')}`
        const ns = (await import(/* @vite-ignore */ url)) as { activate?: (s: typeof sdk) => void | Promise<void> }
        if (typeof ns.activate !== 'function') continue
        await ns.activate(sdk)
        loadedMapGenOwners.add(ownerId)
      } catch (err) {
        reportError('warning', 'extensions', err, `Map generator extension "${ext.manifest.name}" (${mod.file})`)
      }
    }
  }
}

const loadedRecipeOwners = new Set<string>()

/**
 * Registers `.storyrecipe` and `.logicrecipe` files contributed by Modules (`module.json` -> `editorExtensions`)
 * or `<SEVEN_HOME>/extensions/` directly into `storyRecipeRegistry` / `logicRecipeRegistry` on the engine side.
 */
function syncEngineBoardRecipes(discovered: DiscoveredEditorExtension[]): void {
  for (const owner of loadedRecipeOwners) {
    storyRecipeRegistry.unregisterByOwner(owner)
    logicRecipeRegistry.unregisterByOwner(owner)
  }
  loadedRecipeOwners.clear()

  for (const ext of discovered) {
    const ownerId = `ext:${ext.manifest.id}`
    let added = false
    for (const mod of ext.modules) {
      const base = path.basename(mod.file).replace(/\.(storyrecipe|logicrecipe)$/i, '')
      if (mod.kind === 'storyRecipes') {
        try {
          registerStoryRecipe(new TextStoryRecipeDef(mod.code, base), ownerId)
          added = true
        } catch (err) {
          reportError('warning', 'extensions', err, `Story recipe "${ext.manifest.name}" (${mod.file})`)
        }
      } else if (mod.kind === 'logicRecipes') {
        try {
          registerLogicRecipe(new TextLogicRecipeDef(mod.code, base), ownerId)
          added = true
        } catch (err) {
          reportError('warning', 'extensions', err, `Logic recipe "${ext.manifest.name}" (${mod.file})`)
        }
      }
    }
    if (added) loadedRecipeOwners.add(ownerId)
  }
}

const KINDS: readonly EditorExtensionContributionKind[] = [
  'brushes',
  'canvasTools',
  'tilesets',
  'vfx',
  'nodes',
  'mapGenerators',
  'storyRecipes',
  'logicRecipes'
]

function isSafeRelativeFile(kind: EditorExtensionContributionKind, rel: string): boolean {
  if (!rel || path.isAbsolute(rel)) return false
  if (kind === 'storyRecipes') {
    if (!rel.endsWith('.storyrecipe')) return false
  } else if (kind === 'logicRecipes') {
    if (!rel.endsWith('.logicrecipe')) return false
  } else if (!rel.endsWith('.mjs') && !rel.endsWith('.js')) {
    return false
  }
  const norm = path.posix.normalize(rel.replace(/\\/g, '/'))
  return !norm.startsWith('..') && !norm.includes('/../')
}

function readContributedModules(
  baseDir: string,
  contributes: Partial<Record<EditorExtensionContributionKind, string[]>>
): DiscoveredExtensionModule[] {
  const out: DiscoveredExtensionModule[] = []
  for (const kind of KINDS) {
    const files = contributes[kind]
    if (!Array.isArray(files)) continue
    for (const rel of files) {
      if (typeof rel !== 'string' || !isSafeRelativeFile(kind, rel)) continue
      const abs = path.resolve(baseDir, rel)
      if (!abs.startsWith(baseDir + path.sep) || !fs.existsSync(abs)) continue
      try {
        const code = fs.readFileSync(abs, 'utf8')
        out.push({ kind, file: rel, code })
      } catch {
        continue
      }
    }
  }
  return out
}

/**
 * Discovers editor extensions from BOTH:
 * 1. Any currently enabled Seven Module (`module.json` -> `editorExtensions`) — automatically activates
 *    when the module is enabled and unregisters when disabled.
 * 2. Standalone drop-in extension packs in `<SEVEN_HOME>/extensions/<id>/extension.json`.
 */
export function discoverEditorExtensions(): DiscoveredEditorExtension[] {
  const results: DiscoveredEditorExtension[] = []

  // 1. Enabled Seven Modules that self-declare `editorExtensions` in module.json
  for (const mod of moduleRegistry.activeEditorExtensions()) {
    const contributed = readContributedModules(mod.dir, mod.editorExtensions)
    if (contributed.length > 0) {
      results.push({
        manifest: {
          id: `module:${mod.id}`,
          name: mod.name,
          version: mod.version,
          ...(mod.description ? { description: mod.description } : {}),
          contributes: mod.editorExtensions
        },
        modules: contributed
      })
    }
  }

  // 2. Standalone drop-in packs in <SEVEN_HOME>/extensions/<id>/extension.json
  const root = path.join(paths.root, 'extensions')
  if (!fs.existsSync(root)) return results

  let entries: fs.Dirent[]
  try {
    entries = fs.readdirSync(root, { withFileTypes: true })
  } catch {
    return results
  }

  for (const dirent of entries) {
    if (!dirent.isDirectory()) continue
    const extDir = path.join(root, dirent.name)
    const manifestPath = path.join(extDir, 'extension.json')
    if (!fs.existsSync(manifestPath)) continue

    let raw: Partial<EditorExtensionManifest>
    try {
      raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Partial<EditorExtensionManifest>
    } catch {
      continue
    }

    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : dirent.name
    const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : id
    const version = typeof raw.version === 'string' && raw.version.trim() ? raw.version.trim() : '1.0.0'
    const contributes = raw.contributes && typeof raw.contributes === 'object' ? raw.contributes : {}
    const contributed = readContributedModules(extDir, contributes)

    if (contributed.length > 0) {
      results.push({
        manifest: {
          id,
          name,
          version,
          ...(typeof raw.description === 'string' ? { description: raw.description } : {}),
          contributes
        },
        modules: contributed
      })
    }
  }

  syncEngineNodeRunners(results)
  syncEngineBoardRecipes(results)
  mapGenSync = mapGenSync.then(() => syncEngineMapGen(results))
  return results
}

/**
 * Copies an extension folder (one with an `extension.json`) into `<SEVEN_HOME>/extensions/<id>`, replacing
 * an earlier copy of the same id. The window loads it on its next `extensions.list`.
 */
export function installEditorExtension(folder: string): { id: string; name: string } {
  const manifestPath = path.join(folder, 'extension.json')
  if (!fs.existsSync(manifestPath)) throw new Error('That folder has no extension.json')
  const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Partial<EditorExtensionManifest>
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : path.basename(folder)
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(id)) throw new Error(`"${id}" is not a usable extension id (letters, digits, . _ - only)`)
  const contributed = readContributedModules(folder, raw.contributes && typeof raw.contributes === 'object' ? raw.contributes : {})
  if (!contributed.length) throw new Error('extension.json lists no script files under "contributes" that exist in the folder')
  const root = path.join(paths.root, 'extensions')
  const target = path.join(root, id)
  if (path.resolve(folder) !== path.resolve(target)) {
    fs.mkdirSync(root, { recursive: true })
    fs.rmSync(target, { recursive: true, force: true })
    fs.cpSync(folder, target, { recursive: true })
  }
  return { id, name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : id }
}
