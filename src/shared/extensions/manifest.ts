/**
 * Contribution kinds for interactive editor extensions.
 * Terminology (never conflate these three concepts):
 * - **Module**: an installable Seven bundle (`module.json`) that can provide Data Kinds, Views, Agent Tools, and Editor Extensions.
 * - **Agent Tool**: an LLM-callable function (`ToolDef`) provided by a Module.
 * - **Canvas Tool**: an interactive viewport pointer tool (`CanvasTool`) inside an editor (Map, Atlas, VFX, Node Graph).
 */
/**
 * A contribution kind: a script kind declared with `declareScriptFiles`, or a recipe format declared with
 * `declareRecipeFiles`, each in one file of `contributions/defs/`.
 */
export type EditorExtensionContributionKind = string

export interface EditorExtensionManifest {
  id: string
  name: string
  version: string
  description?: string
  contributes: Partial<Record<EditorExtensionContributionKind, string[]>>
}

export interface DiscoveredExtensionModule {
  kind: EditorExtensionContributionKind
  file: string
  code: string
}

export interface DiscoveredEditorExtension {
  manifest: EditorExtensionManifest
  modules: DiscoveredExtensionModule[]
}
