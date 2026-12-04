import { StoryScrollView } from '../../StoryScrollView'
import { registerStageLayout } from '../layouts'

registerStageLayout(
  {
    kind: 'story_scroll',
    id: 'folio',
    label: 'Illustrated Folio',
    description: 'Split book: full-bleed painting beside the page and its choices.'
  },
  StoryScrollView
)
