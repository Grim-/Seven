import type { ComponentClass } from '@shared/game/core'
import { capabilitiesOf } from '@shared/game/capabilities'

type Described = ComponentClass & { ICON?: string }

export const partIcon = (Class: ComponentClass | null): string => (Class as Described | null)?.ICON ?? 'Box'

export const partTone = (Class: ComponentClass | null): string => (Class ? capabilitiesOf(Class)[0].tone : 'var(--color-accent)')
