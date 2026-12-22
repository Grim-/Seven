// Every file in defs/ registers one template definition type (Buffs, Items, Creatures…).
import.meta.glob('./defs/*.ts', { eager: true })

export {
  ABILITY_TEMPLATES,
  BUFF_TEMPLATES,
  CHARACTER_TEMPLATES,
  CLASS_TEMPLATES,
  CREATURE_TEMPLATES,
  ITEM_TEMPLATES,
  TRAIT_TEMPLATES
} from '../../templateKinds'
export { templateKindOf } from './kinds'
