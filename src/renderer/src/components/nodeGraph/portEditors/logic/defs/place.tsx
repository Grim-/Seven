import { PLACE_TYPE_KEY } from '@shared/world'
import { registerPortEditor } from '../../registry'
import { makeWorldRecordPortEditor } from '../worldRecordPick'

registerPortEditor({ id: 'place', component: makeWorldRecordPortEditor(PLACE_TYPE_KEY) })
