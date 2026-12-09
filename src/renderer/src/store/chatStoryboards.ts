import { create } from 'zustand'
import type { StoryboardRunRef } from '@shared/game/storyboards/run'
import type { ViewId } from '@shared/types'
import { useApp } from './app'

export type ChatStoryboardLaunchMode = 'in_chat' | 'new_chat'

/** How the Storyboard editor's Test button launched a board. */
export interface ChatStoryboardTestLaunch {
  /** Begin at this node instead of the board's entry node. */
  startNodeId?: string | null
}

interface ChatStoryboardsState {
  activeStoryboardId: string | null
  /** A paused run being resumed: the screen attaches to it instead of starting the board again. */
  run: StoryboardRunRef | null
  launchMode: ChatStoryboardLaunchMode
  initialVars: Record<string, string | number | boolean> | null
  /** Set when the editor's Test button launched the run: always fresh, and it continues the open chat. */
  test: ChatStoryboardTestLaunch | null
  /** Bumped on every launch so pressing Test again restarts a run already on screen. */
  launchNonce: number
  pickerOpen: boolean
  /** Board the standalone Storyboards view opens on. */
  editorBoardId: string | null
  openEditor: (storyboardId?: string | null) => void
  launch: (
    storyboardId: string,
    mode?: ChatStoryboardLaunchMode,
    initialVars?: Record<string, string | number | boolean> | null
  ) => void
  /** Test-run a board from the editor: fresh run of the saved board, from its start or from a chosen node. */
  launchTest: (storyboardId: string, test?: ChatStoryboardTestLaunch) => void
  /** Puts a paused run back on the chat screen where it left off. */
  resume: (storyboardId: string, run: StoryboardRunRef) => void
  close: () => void
  /** Leaves the run screen and goes back to the view the run was launched from. */
  exit: () => void
  /** The app view a run was launched from (null when it was launched from Chat itself). */
  returnView: ViewId | null
  setPickerOpen: (open: boolean) => void
}

/** The view on screen at launch time; launchers switch to Chat right after calling the store. */
const launchedFrom = (): ViewId | null => {
  const view = useApp.getState().view
  return view === 'chat' ? null : view
}

export const useChatStoryboards = create<ChatStoryboardsState>((set, get) => ({
  activeStoryboardId: null,
  run: null,
  launchMode: 'in_chat',
  initialVars: null,
  test: null,
  launchNonce: 0,
  pickerOpen: false,
  editorBoardId: null,
  returnView: null,
  openEditor: (storyboardId = null) => set({ editorBoardId: storyboardId, pickerOpen: false }),
  launch: (storyboardId, mode = 'in_chat', initialVars = null) =>
    set((s) => ({
      activeStoryboardId: storyboardId,
      run: null,
      launchMode: mode,
      initialVars,
      test: null,
      launchNonce: s.launchNonce + 1,
      pickerOpen: false,
      returnView: launchedFrom()
    })),
  launchTest: (storyboardId, test = {}) =>
    set((s) => ({
      activeStoryboardId: storyboardId,
      run: null,
      launchMode: 'in_chat',
      initialVars: null,
      test,
      launchNonce: s.launchNonce + 1,
      pickerOpen: false,
      returnView: launchedFrom()
    })),
  resume: (storyboardId, run) =>
    set((s) => ({
      activeStoryboardId: storyboardId,
      run,
      initialVars: null,
      test: null,
      launchNonce: s.launchNonce + 1,
      pickerOpen: false,
      returnView: launchedFrom()
    })),
  close: () => set({ activeStoryboardId: null, run: null, initialVars: null, test: null, returnView: null }),
  exit: () => {
    const back = get().returnView
    get().close()
    if (back && useApp.getState().view === 'chat') useApp.getState().setView(back)
  },
  setPickerOpen: (pickerOpen) => set({ pickerOpen })
}))
