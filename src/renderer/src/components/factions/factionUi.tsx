import { engine } from '../../lib/ipc'
import { registerKindUi } from '../../registries/kinds'
import { FactionSelect } from './FactionSelect'

/** Factions belong to their worlds and are not library entries, so they give their own names and their own pick. */
registerKindUi('faction', {
  entries: () => engine('factions.list', undefined).then((list) => list.map((f) => ({ kind: 'faction', id: f.id, title: f.name, summary: f.description || f.defaultStance, at: f.updatedAt }))),
  Choose: ({ world, value, onChange, placeholder }) => <FactionSelect value={value || null} worldId={world || undefined} placeholder={placeholder} onChange={(id) => onChange(id ?? '')} />
})
