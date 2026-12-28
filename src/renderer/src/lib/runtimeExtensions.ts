import { recipeFileId, recipeFileKinds } from '@shared/extensions/recipeFiles'
import '@shared/extensions/contributions'
import { clearScriptOwner, scriptSdk, type ScriptSdk } from './scriptSdk'
import { engine } from './ipc'
import { noteFailure } from '../store/problems'

const loadedOwners = new Set<string>()

function clearOwner(ownerId: string): void {
  clearScriptOwner(ownerId)
  for (const kind of recipeFileKinds.list()) kind.unload(ownerId)
}

const builtinModuleActivators = new Map<string, Array<(sdk: ScriptSdk) => void>>()
const activeBuiltinModules = new Set<string>()

/**
 * Mirrors `registerModuleKind(moduleId, kind)` so any built-in Seven module can self-register
 * editor tools, brushes, tileset resolvers, etc. that automatically turn ON/OFF with that module.
 */
export function registerModuleEditorExtension(
  moduleId: string,
  activate: (sdk: ScriptSdk) => void
): void {
  const list = builtinModuleActivators.get(moduleId) ?? []
  list.push(activate)
  builtinModuleActivators.set(moduleId, list)
}

export function syncBuiltinModuleExtensions(enabledModuleIds: ReadonlySet<string>): void {
  for (const [moduleId, activators] of builtinModuleActivators.entries()) {
    const ownerId = `builtin-module:${moduleId}`
    const wanted = enabledModuleIds.has(moduleId)
    const isLive = activeBuiltinModules.has(moduleId)
    if (wanted === isLive) continue
    if (wanted) {
      const sdk = scriptSdk(ownerId)
      for (const fn of activators) fn(sdk)
      activeBuiltinModules.add(moduleId)
    } else {
      clearOwner(ownerId)
      activeBuiltinModules.delete(moduleId)
    }
  }
}

/**
 * Loads (or hot-reloads) all runtime editor extensions from enabled Seven Modules (`module.json` -> `editorExtensions`)
 * and standalone `<SEVEN_HOME>/extensions/` packs.
 */
export async function loadRuntimeExtensions(): Promise<number> {
  for (const owner of loadedOwners) clearOwner(owner)
  loadedOwners.clear()

  let extensions
  try {
    extensions = await engine('extensions.list')
  } catch (err) {
    noteFailure('extensions', 'Could not discover runtime editor extensions')(err)
    return 0
  }

  let loadedCount = 0
  for (const ext of extensions) {
    const ownerId = `ext:${ext.manifest.id}`
    const sdk = scriptSdk(ownerId)
    let activatedAny = false

    for (const mod of ext.modules) {
      const recipeKind = recipeFileKinds.get(mod.kind)
      if (recipeKind) {
        try {
          recipeKind.load(mod.code, recipeFileId(mod.file, recipeKind.suffix), ownerId)
          activatedAny = true
        } catch (err) {
          noteFailure('extensions', `Failed to load ${recipeKind.what.toLowerCase()} "${ext.manifest.name}" (${mod.file})`)(err)
        }
        continue
      }
      const blob = new Blob([mod.code], { type: 'text/javascript' })
      const url = URL.createObjectURL(blob)
      try {
        const ns = (await import(/* @vite-ignore */ url)) as { activate?: (s: ScriptSdk) => void | Promise<void> }
        if (typeof ns.activate === 'function') {
          await ns.activate(sdk)
          activatedAny = true
        }
      } catch (err) {
        noteFailure('extensions', `Failed to load extension "${ext.manifest.name}" (${mod.file})`)(err)
      } finally {
        URL.revokeObjectURL(url)
      }
    }

    // Tracked even when a file failed half-way, so what it did register is cleared on the next load.
    loadedOwners.add(ownerId)
    if (activatedAny) loadedCount++
  }
  return loadedCount
}
