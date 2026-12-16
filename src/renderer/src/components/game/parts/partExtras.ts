import type { ComponentType } from 'react'
import type { ComponentDef } from '@shared/game/core'

export interface PartExtraProps {
  def: ComponentDef
  onChange: (next: ComponentDef) => void
}

const partExtras = new Map<string, ComponentType<PartExtraProps>>()

export function registerPartExtra(type: string, Component: ComponentType<PartExtraProps>): void {
  partExtras.set(type, Component)
}

export function partExtra(type: string): ComponentType<PartExtraProps> | undefined {
  return partExtras.get(type)
}
