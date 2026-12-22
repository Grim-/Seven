import type { PropCollision } from '@shared/maps'

/** The four ways an object can block movement, for every collision picker. */
export const COLLISION_CHOICES: { value: PropCollision; label: string; hint: string }[] = [
  { value: 'solid', label: 'Solid', hint: 'Blocks movement and line of sight' },
  { value: 'passable', label: 'Passable', hint: 'Walk over it: a rug, debris, a doorway' },
  { value: 'bridge', label: 'Bridge', hint: 'A crossing that lets you walk over water' },
  { value: 'water', label: 'Water', hint: 'Blocks walking; needs flying or swimming' }
]
