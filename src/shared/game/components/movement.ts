export interface Traversal {
  id: string
  label: string
}

export interface MovementMode {
  id: string
  label: string
  crosses(traversal: string): boolean
  seconds(distance: number, pace: number): number
}

const traversals = new Map<string, Traversal>()
const modes = new Map<string, MovementMode>()

export function registerTraversal(t: Traversal): void {
  traversals.set(t.id, t)
}

export function registerMovementMode(mode: MovementMode): void {
  modes.set(mode.id, mode)
}

export function traversalKinds(): Traversal[] {
  return [...traversals.values()]
}

export function movementModes(): MovementMode[] {
  return [...modes.values()]
}

export function movementMode(id: string): MovementMode | null {
  return modes.get(id) ?? null
}

const paced = (distance: number, pace: number): number => (pace > 0 ? (distance / pace) * 3600 : Number.POSITIVE_INFINITY)

const over = (...ids: string[]) => (t: string): boolean => ids.includes(t)

registerTraversal({ id: 'ground', label: 'Ground' })
registerTraversal({ id: 'water', label: 'Water' })
registerTraversal({ id: 'cliff', label: 'Cliff or wall' })
registerTraversal({ id: 'underground', label: 'Underground' })
registerTraversal({ id: 'sky', label: 'Open sky' })

registerMovementMode({ id: 'walk', label: 'Walk', crosses: over('ground'), seconds: paced })
registerMovementMode({ id: 'swim', label: 'Swim', crosses: over('water'), seconds: paced })
registerMovementMode({ id: 'sail', label: 'Sail', crosses: over('water'), seconds: paced })
registerMovementMode({ id: 'climb', label: 'Climb', crosses: over('ground', 'cliff'), seconds: paced })
registerMovementMode({ id: 'burrow', label: 'Burrow', crosses: over('ground', 'underground'), seconds: paced })
registerMovementMode({ id: 'fly', label: 'Fly', crosses: over('ground', 'water', 'cliff', 'sky'), seconds: paced })
registerMovementMode({ id: 'teleport', label: 'Teleport', crosses: () => true, seconds: () => 0 })
