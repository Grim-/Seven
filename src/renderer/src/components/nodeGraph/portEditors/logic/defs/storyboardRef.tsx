import { registerPortEditor } from '../../registry'
import { makeBoardPortEditor } from '../boardPick'

registerPortEditor({ id: 'storyboardRef', component: makeBoardPortEditor(false) })
