export type BoardKind = 'storyboard' | 'logic' | 'vfx'
export type EditableBoardKind = 'storyboard' | 'logic'

export interface BoardKindMeta {
  kind: BoardKind
  label: string
  plural: string
  short: string
  icon: 'Film' | 'Cpu' | 'Sparkles'
  purpose: string
  /** Semantic token name (mapped to Tailwind role classes in the renderer). */
  tone: 'accent' | 'blue' | 'purple'
}

export const BOARD_KINDS: Record<BoardKind, BoardKindMeta> = {
  storyboard: {
    kind: 'storyboard',
    label: 'Storyboard',
    plural: 'Storyboards',
    short: 'Story',
    icon: 'Film',
    purpose: 'Interactive storytelling, scenes, choices & character creation',
    tone: 'accent'
  },
  logic: {
    kind: 'logic',
    label: 'Logic Board',
    plural: 'Logic Boards',
    short: 'Logic',
    icon: 'Cpu',
    purpose: 'Outcomes, mechanics, interactions, events & world automation',
    tone: 'blue'
  },
  vfx: {
    kind: 'vfx',
    label: 'VFX Graph',
    plural: 'VFX Graphs',
    short: 'VFX',
    icon: 'Sparkles',
    purpose: 'Visual effects, particles & shader layers',
    tone: 'purple'
  }
}

export const BOARD_KIND_LIST: readonly BoardKindMeta[] = [
  BOARD_KINDS.storyboard,
  BOARD_KINDS.logic,
  BOARD_KINDS.vfx
]

/** Resolves a persisted board's kind (omitted `boardKind` always defaults to `'storyboard'`). */
export function boardKindOf(board: { boardKind?: EditableBoardKind } | null | undefined): EditableBoardKind {
  return board?.boardKind === 'logic' ? 'logic' : 'storyboard'
}
