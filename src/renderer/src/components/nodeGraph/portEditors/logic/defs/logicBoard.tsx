import { registerPortEditor } from '../../registry'
import { makeBoardPortEditor } from '../boardPick'

registerPortEditor({ id: 'logicBoard', component: makeBoardPortEditor(true) })
