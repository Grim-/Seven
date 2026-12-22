import { CREATURE_KIND, CREATURE_TEMPLATES } from '../../../templateKinds'
import { entityTemplate } from '../kinds'

entityTemplate({
  type: CREATURE_TEMPLATES,
  kind: CREATURE_KIND,
  order: 120,
  label: 'Creature',
  plural: 'Creatures',
  icon: 'skull',
  port: { type: 'creature', node: 'logic_creature_ref', subgroup: 'characters' },
  description: 'creature templates: what each is made of. Every one placed in a world is a new creature made from its template',
  components: 'The components each creature of this kind is made of.',
  starter: []
})
