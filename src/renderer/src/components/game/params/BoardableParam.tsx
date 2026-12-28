import { restoreComponent, type EntityRecord } from '@shared/game/core'
import { isBoardable } from '@shared/game/interfaces'
import { useCurrentSave } from '../../play/useSaves'
import { BrowsePick } from '../../ui'
import { useWorldScope } from '../worldScope'
import { registerParamEditor, type ParamEditorProps } from './registry'

const hasInside = (entity: EntityRecord) => entity.comps.map(restoreComponent).some((c) => isBoardable(c) && c.spaceInside() !== null)

/** The vessels and creatures with an inside in the world's save in play. */
function BoardableParam({ value, onChange }: ParamEditorProps) {
  const save = useCurrentSave(useWorldScope() ?? '')
  const options = Object.entries(save?.beings ?? {}).flatMap(([id, being]) => (hasInside(being.entity) ? [{ value: id, label: being.entity.name, group: 'In this game' }] : []))
  return <BrowsePick value={typeof value === 'string' && value ? value : null} options={options} allowCustom placeholder={options.length ? 'Choose a vessel…' : 'No vessel in this game yet'} onChange={(host) => onChange(host ?? '')} />
}

registerParamEditor('boardable', { Editor: BoardableParam })
