import { cleanDestination, destinationClass } from '../../../crossing'
import { registerGraphType } from '../../../../graphTypes'

registerGraphType({
  id: 'destination',
  label: 'Destination',
  domain: 'destination',
  discrete: true,
  fieldable: false,
  widget: 'destination',
  tone: 'ok',
  family: 'World & Maps',
  order: 90.5,
  valueNode: { id: 'logic_destination_ref', subgroup: 'maps', icon: 'Signpost' },
  inline: (raw) => {
    const to = cleanDestination(raw)
    return to && { kind: 'destination', to }
  },
  stored: (value) => (value.kind === 'destination' ? value.to : null),
  describe: (value) => (value.kind === 'destination' ? (destinationClass(value.to.type)?.LABEL ?? value.to.type) : 'Nowhere')
})
