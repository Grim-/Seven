import { extractStoryboardVars } from './agent'
import { exposableFieldsForNode } from './fields'
import type {
  ExposableFieldSpec,
  StoryDialogueLine,
  StoryNode,
  StoryNodeData,
  StoryNodeOverridePatch,
  StoryVarOp,
  Storyboard,
  StoryboardInputParam
} from './types'
import { interpolateStoryVars } from './vars'

export interface SubGraphExposedNodeEntry {
  node: StoryNode
  fields: ExposableFieldSpec[]
}

const RUNTIME_AUTO_VAR_PREFIXES = ['player.', 'party.']
const RUNTIME_AUTO_VAR_KEYS = new Set(['player_name', 'player_sheet'])

/** Converts a variable key like `guard_captain_name` into a clean display label `"Guard Captain Name"`. */
export function formatStoryVarLabel(key: string): string {
  return key
    .trim()
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

/**
 * Inspects a target Sub-Graph and returns:
 * 1. `inputs`: declared `board.inputs[]` + auto-detected `{{var}}` reads (deduped, with human-readable labels)
 * 2. `exposedNodes`: every child node that pinned fields with "Expose to Parent"
 */
export function collectSubGraphSchema(subBoard: Storyboard): {
  inputs: StoryboardInputParam[]
  exposedNodes: SubGraphExposedNodeEntry[]
} {
  const seenKeys = new Set<string>()
  const inputs: StoryboardInputParam[] = []
  for (const param of subBoard.inputs ?? []) {
    if (!param.key.trim() || seenKeys.has(param.key)) continue
    seenKeys.add(param.key)
    inputs.push({
      ...param,
      label: param.label?.trim() || formatStoryVarLabel(param.key)
    })
  }
  const { reads } = extractStoryboardVars(subBoard)
  for (const key of reads) {
    if (seenKeys.has(key)) continue
    if (RUNTIME_AUTO_VAR_KEYS.has(key) || RUNTIME_AUTO_VAR_PREFIXES.some((p) => key.startsWith(p))) continue
    seenKeys.add(key)
    inputs.push({ key, label: formatStoryVarLabel(key), kind: 'text' })
  }

  const exposedNodes: SubGraphExposedNodeEntry[] = []
  for (const node of subBoard.nodes) {
    if (!node.exposedFields?.length) continue
    const allSpecs = exposableFieldsForNode(node)
    const picked = node.exposedFields
      .map((fk) => allSpecs.find((s) => s.key === fk))
      .filter((s): s is ExposableFieldSpec => Boolean(s))
    if (picked.length) exposedNodes.push({ node, fields: picked })
  }

  return { inputs, exposedNodes }
}

/**
 * Computes the effective input variable values for a `sub_storyboard` call:
 * starts from child `inputs[]` defaults, then overlays parent `subInputs` (interpolated with parent `vars`).
 */
export function resolveSubGraphCallVars(
  subBoard: Storyboard,
  subInputs: Record<string, string> | undefined,
  parentVars: Record<string, string | number | boolean>
): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {}
  const parseTyped = (raw: string, kind?: StoryboardInputParam['kind']): string | number | boolean => {
    const interpolated = interpolateStoryVars(raw, parentVars)
    if (kind === 'number') {
      const n = Number(interpolated)
      return Number.isFinite(n) ? n : interpolated
    }
    if (kind === 'boolean') return interpolated.trim().toLowerCase() === 'true' || interpolated.trim() === '1'
    if (interpolated.trim() === 'true') return true
    if (interpolated.trim() === 'false') return false
    if (interpolated.trim() !== '' && Number.isFinite(Number(interpolated))) return Number(interpolated)
    return interpolated
  }

  const declaredByKey = new Map((subBoard.inputs ?? []).map((p) => [p.key, p]))
  for (const p of subBoard.inputs ?? []) {
    if (p.defaultValue !== undefined && p.defaultValue !== '') {
      out[p.key] = parseTyped(p.defaultValue, p.kind)
    }
  }
  for (const [k, raw] of Object.entries(subInputs ?? {})) {
    if (!k.trim() || raw === '') continue
    out[k.trim()] = parseTyped(raw, declaredByKey.get(k.trim())?.kind)
  }
  return out
}

/**
 * Clones a loaded Sub-Graph in memory and applies per-call-site `nodeOverrides` strictly for
 * this invocation (interpolating `{{var}}` expressions and keeping multi-step mirrors synced).
 * The reusable template sub-graph on disk is NEVER mutated!
 */
export function applySubGraphOverrides(
  subBoard: Storyboard,
  nodeOverrides: Record<string, StoryNodeOverridePatch> | undefined,
  activeVars: Record<string, string | number | boolean>
): Storyboard {
  if (!nodeOverrides || !Object.keys(nodeOverrides).length) return subBoard
  return {
    ...subBoard,
    nodes: subBoard.nodes.map((node) => {
      const patch = nodeOverrides[node.id]
      if (!patch || !Object.keys(patch).length) return node

      const fieldSpecs = new Map(exposableFieldsForNode(node).map((f) => [f.key, f]))
      let nextTitle = node.title
      const nextData: Record<string, unknown> = { ...node.data }

      for (const [key, rawVal] of Object.entries(patch)) {
        if (rawVal === undefined) continue
        const spec = fieldSpecs.get(key)
        const resolved = typeof rawVal === 'string' ? interpolateStoryVars(rawVal, activeVars) : rawVal
        let finalVal: unknown = resolved
        if (spec?.kind === 'number' && typeof resolved === 'string') {
          const n = Number(resolved)
          if (Number.isFinite(n)) finalVal = n
        } else if (spec?.kind === 'boolean' && typeof resolved === 'string') {
          finalVal = resolved.trim().toLowerCase() === 'true' || resolved.trim() === '1'
        }

        if (key === 'title') {
          nextTitle = String(finalVal)
          continue
        }
        nextData[key] = finalVal

        // Keep multi-step arrays in sync when primary fields are overridden from parent
        if (
          node.kind === 'scene_line' &&
          patch.lines === undefined &&
          (key === 'speakerSheet' || key === 'speakerName' || key === 'speakerImage' || key === 'text')
        ) {
          const prevLines = Array.isArray(nextData.lines) ? [...(nextData.lines as StoryDialogueLine[])] : []
          if (prevLines.length) {
            prevLines[0] = { ...prevLines[0], [key]: String(finalVal) }
            nextData.lines = prevLines
          }
        }
        if (node.kind === 'set_var' && patch.varOps === undefined && (key === 'varName' || key === 'varValue')) {
          const prevOps = Array.isArray(nextData.varOps) ? [...(nextData.varOps as StoryVarOp[])] : []
          if (prevOps.length) {
            prevOps[0] = { ...prevOps[0], [key]: String(finalVal) }
            nextData.varOps = prevOps
          }
        }
      }

      return { ...node, title: nextTitle, data: nextData as StoryNodeData }
    })
  }
}
