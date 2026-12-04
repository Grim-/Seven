import type { ComponentType } from 'react'
import type { StoryNode } from '@shared/game/storyboards'

export interface StageLayoutMeta {
  kind: StoryNode['kind']
  id: string
  label: string
  description: string
}

const metas: StageLayoutMeta[] = []
const components = new Map<string, ComponentType<never>>()

const key = (kind: string, id: string): string => `${kind}:${id}`

/** A presentation node's layout registers itself from its own file; the first one registered is that kind's default. */
export function registerStageLayout<P>(meta: StageLayoutMeta, Component: ComponentType<P>): void {
  if (!components.has(key(meta.kind, meta.id))) metas.push(meta)
  components.set(key(meta.kind, meta.id), Component as ComponentType<never>)
}

export function stageLayouts(kind: StoryNode['kind']): StageLayoutMeta[] {
  return metas.filter((m) => m.kind === kind)
}

export function stageLayout<P>(kind: StoryNode['kind'], id?: string | null): ComponentType<P> | null {
  const list = stageLayouts(kind)
  const picked = (id ? list.find((m) => m.id === id) : null) ?? list[0]
  return picked ? ((components.get(key(picked.kind, picked.id)) ?? null) as ComponentType<P> | null) : null
}
