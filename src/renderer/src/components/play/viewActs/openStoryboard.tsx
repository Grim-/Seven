import { usePlayMode } from '../state/playModeStore'
import { registerViewAct } from './registry'

registerViewAct('open_storyboard', (data) => {
  const storyboardId = String(data.storyboardId ?? '').trim()
  if (!storyboardId) return
  usePlayMode.getState().enterStoryboard(storyboardId)
})
