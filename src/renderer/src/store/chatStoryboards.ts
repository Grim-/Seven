import { create } from 'zustand'

export type ChatStoryboardLaunchMode = 'in_chat' | 'new_chat'

interface ChatStoryboardsState {
  activeStoryboardId: string | null
  launchMode: ChatStoryboardLaunchMode
  initialVars: Record<string, string | number | boolean> | null
  pickerOpen: boolean
  launch: (
    storyboardId: string,
    mode?: ChatStoryboardLaunchMode,
    initialVars?: Record<string, string | number | boolean> | null
  ) => void
  close: () => void
  setPickerOpen: (open: boolean) => void
}

export const useChatStoryboards = create<ChatStoryboardsState>((set) => ({
  activeStoryboardId: null,
  launchMode: 'in_chat',
  initialVars: null,
  pickerOpen: false,
  launch: (storyboardId, mode = 'in_chat', initialVars = null) =>
    set({ activeStoryboardId: storyboardId, launchMode: mode, initialVars, pickerOpen: false }),
  close: () => set({ activeStoryboardId: null, initialVars: null }),
  setPickerOpen: (pickerOpen) => set({ pickerOpen })
}))
