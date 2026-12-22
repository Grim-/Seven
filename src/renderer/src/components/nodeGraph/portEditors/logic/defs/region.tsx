import { REGION_TYPE_KEY } from '@shared/world'
import { registerPortEditor } from '../../registry'
import { makeWorldRecordPortEditor } from '../worldRecordPick'

registerPortEditor({ id: 'region', component: makeWorldRecordPortEditor(REGION_TYPE_KEY) })
