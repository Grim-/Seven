import { ExtensionRegistry, type RegisteredExtension } from './registry'

/** A manifest key whose files are scripts (`.mjs` / `.js`) run with the editor SDK. */
export interface ScriptFileKind extends RegisteredExtension {
  /** The `editorExtensions` key in `module.json` / `contributes` key in `extension.json`, such as `brushes`. */
  readonly id: string
}

export const scriptFileKinds = new ExtensionRegistry<ScriptFileKind>('scriptFileKinds')

/** Lets Modules list script files under `kind`. */
export const declareScriptFiles = (kind: string): void => void scriptFileKinds.register({ id: kind })

export const isScriptFile = (file: string): boolean => file.endsWith('.mjs') || file.endsWith('.js')
