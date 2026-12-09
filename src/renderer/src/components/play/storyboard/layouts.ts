import type { ComponentType } from 'react'
import type { StoryNode, StoryNodeData } from '@shared/game/storyboards'

export interface StageLayoutMeta {
  kind: StoryNode['kind']
  id: string
  label: string
  description: string
  /** Sort position in pickers; the lowest is the kind's default. Unset layouts keep registration order after ordered ones. */
  order?: number
  /** Whether a node with no `layout` set already asks for this look through an older field. */
  matches?: (data: StoryNodeData) => boolean
}

const metas: StageLayoutMeta[] = []
const components = new Map<string, ComponentType<never>>()

const key = (kind: string, id: string): string => `${kind}:${id}`

/** A presentation node's layout registers itself from its own file; the lowest `order` (else the first) is the default. */
export function registerStageLayout<P>(meta: StageLayoutMeta, Component: ComponentType<P>): void {
  if (!components.has(key(meta.kind, meta.id))) metas.push(meta)
  components.set(key(meta.kind, meta.id), Component as ComponentType<never>)
}

export function stageLayouts(kind: StoryNode['kind']): StageLayoutMeta[] {
  return metas.filter((m) => m.kind === kind).sort((a, b) => (a.order ?? 1000) - (b.order ?? 1000))
}

/** The layout id a node uses: its own `layout`, else a layout that recognises its older fields, else the default. */
export function activeStageLayoutId(kind: StoryNode['kind'], data: StoryNodeData): string | null {
  const list = stageLayouts(kind)
  const picked = (data.layout ? list.find((m) => m.id === data.layout) : null) ?? list.find((m) => m.matches?.(data)) ?? list[0]
  return picked?.id ?? null
}

export function stageLayout<P>(kind: StoryNode['kind'], id?: string | null): ComponentType<P> | null {
  const list = stageLayouts(kind)
  const picked = (id ? list.find((m) => m.id === id) : null) ?? list[0]
  return picked ? ((components.get(key(picked.kind, picked.id)) ?? null) as ComponentType<P> | null) : null
}
