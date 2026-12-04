import { Film } from 'lucide-react'
import { blankStoredAction, type StoredAction } from '@shared/storedAction'
import { convertActionToStoryboard } from '@shared/game/storyboardConverters'
import { Button } from '../ui'
import { engine } from '../../lib/ipc'
import { openEntry } from '../../lib/library'
import { failed } from '../../lib/notify'
import { toast } from '../../store/toasts'
import type { KindScreenProps } from '../../registries/kinds'
import { StoredScreen } from './StoredScreen'
import { StoryActionEditor } from './StoryActionEditor'

async function convertToStoryboard(a: StoredAction) {
  try {
    const graph = convertActionToStoryboard(a)
    const saved = await engine('storyboards.save', { world: '', storyboard: graph, previousId: null })
    toast.success('Converted to Storyboard', `Opened "${saved.title}" in the Node Graph Editor.`)
    openEntry('storyboard', saved.id)
  } catch (err) {
    failed('Could not convert action')(err)
  }
}

export function StoryActionScreen(props: KindScreenProps) {
  return (
    <StoredScreen<StoredAction>
      {...props}
      what="story action"
      event="storyActions.changed"
      get={(id) => engine('storyActions.get', { id })}
      save={(action, previousId) => engine('storyActions.save', { action, previousId })}
      blank={blankStoredAction}
      Editor={StoryActionEditor}
      actions={(a, flush) => (
        <Button
          size="sm"
          variant="secondary"
          icon={<Film />}
          title="Convert this legacy action into an editable Storyboard Node Graph"
          onClick={() => void flush().then(() => convertToStoryboard(a))}
        >
          To Storyboard Graph
        </Button>
      )}
    />
  )
}
