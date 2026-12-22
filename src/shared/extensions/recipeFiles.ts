import { ExtensionRegistry, type RegisteredExtension } from './registry'
import { SCRIPT_EXTENSION_KINDS } from './manifest'

/** A text recipe format Modules and `<SEVEN_HOME>/extensions/` can ship, declared by the registry it fills. */
export interface RecipeFileKind extends RegisteredExtension {
  /** The `editorExtensions` key in `module.json` / `extension.json`, such as `storyRecipes`. */
  readonly id: string
  /** The file ending, such as `.storyrecipe`. */
  readonly suffix: string
  /** What one file is, for Problems: "Story recipe". */
  readonly what: string
  /** Reads one file and registers it under `ownerId`; throws when the file is invalid. */
  load(code: string, fallbackId: string, ownerId: string): void
  unload(ownerId: string): void
}

export const recipeFileKinds = new ExtensionRegistry<RecipeFileKind>('recipeFileKinds')

/** Lets Modules ship files of a recipe format: `read` turns one file into an entry of `registry`. */
export function declareRecipeFiles<T extends RegisteredExtension>(spec: {
  kind: string
  suffix: string
  what: string
  registry: ExtensionRegistry<T>
  read: (code: string, fallbackId: string) => T
}): void {
  recipeFileKinds.register({
    id: spec.kind,
    suffix: spec.suffix,
    what: spec.what,
    load: (code, fallbackId, ownerId) => void spec.registry.register(spec.read(code, fallbackId), ownerId),
    unload: (ownerId) => void spec.registry.unregisterByOwner(ownerId)
  })
}

/** A recipe file's id when it names none itself: its file name without folder or ending. */
export function recipeFileId(file: string, suffix: string): string {
  const name = file.split(/[\\/]/).pop() ?? file
  return name.toLowerCase().endsWith(suffix) ? name.slice(0, -suffix.length) : name
}

/** Every contribution kind a manifest may list: the script kinds and each declared recipe format. */
export const contributionKinds = (): string[] => [...SCRIPT_EXTENSION_KINDS, ...recipeFileKinds.list().map((k) => k.id)]
