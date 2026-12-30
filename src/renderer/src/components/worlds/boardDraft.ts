import { create } from 'zustand'
import type { EditableBoardKind } from '@shared/boards/boardIdentity'
import type { Storyboard } from '@shared/game/storyboards'

/** A board opened from a recipe and not saved: it lives only here until the user saves it. */
export interface BoardDraft {
  kind: EditableBoardKind
  board: Storyboard
  /** Changed since it was opened, so leaving it loses something. */
  edited: boolean
}

/** Names the draft's unsaved changes (`leaveKey`). */
export const BOARD_DRAFT_WORK = 'board-draft'

export const useBoardDraft = create<{ draft: BoardDraft | null }>(() => ({ draft: null }))

/** Opens `board` unsaved on its kind's landing page, in place of any draft there was. */
export const openBoardDraft = (kind: EditableBoardKind, board: Storyboard): void => useBoardDraft.setState({ draft: { kind, board, edited: false } })

export const editBoardDraft = (board: Storyboard): void => useBoardDraft.setState(({ draft }) => ({ draft: draft && { ...draft, board, edited: true } }))

export const closeBoardDraft = (): void => useBoardDraft.setState({ draft: null })
