import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'

await import('../src/shared/game/components')
const { cleanStoredFaction, rankAtLeast } = await import('../src/shared/game/factions')
const { CommandTable, FactionAuthority, matchingFactionAuthority } = await import('../src/shared/game/components')
const { cleanWorldMutation } = await import('../src/shared/game/mutations')
const { createComponent } = await import('../src/shared/game/core')
const { catalogData, catalogFrom, defTypes, starterDefs } = await import('../src/shared/game/defs')
const cat = catalogFrom(catalogData(Object.fromEntries(defTypes().map((t) => [t.type, starterDefs(t)]))))

const guild = cleanStoredFaction({
  id: 'guild',
  name: 'Guild',
  ranks: [
    { id: 'master', name: 'Master', level: 3 },
    { id: 'apprentice', name: 'Apprentice', level: 1 },
    { name: 'Nameless level' },
    { id: 'journeyman', name: 'Journeyman', level: 2 }
  ]
})!

const holding = (...ranks: string[]) => ({
  uid: 'hero',
  template: { kind: 'character', id: 'hero' },
  name: 'Hero',
  comps: ranks.map((rank) => createComponent({ type: FactionAuthority.type, factionId: 'guild', title: rank, rank, powers: ['decrees'] })!.toJSON())
})

test('a ladder keeps only ranks with a name and a level, lowest first', () => {
  assert.deepEqual(guild.ranks?.map((r) => r.id), ['apprentice', 'journeyman', 'master'])
})

test('rank comparisons use the faction\'s own levels', () => {
  assert.ok(rankAtLeast(guild, 'master', 'journeyman'))
  assert.ok(!rankAtLeast(guild, 'apprentice', 'journeyman'))
  assert.ok(!rankAtLeast(guild, 'officer', 'apprentice'), 'a rank not on the ladder meets nothing')
})

test('the highest authority on the ladder is the one used', () => {
  const found = matchingFactionAuthority(holding('apprentice', 'master'), cat, guild)
  assert.equal(found?.rank, 'master')
  assert.equal(matchingFactionAuthority(holding('apprentice'), cat, guild, { atLeastRank: 'journeyman' }), null)
})

test('a command table with no faction offers no command', () => {
  assert.deepEqual(createComponent({ type: CommandTable.type })!.affordances().map((v) => v.id), [])
  assert.deepEqual(createComponent({ type: CommandTable.type, factionId: 'guild' })!.affordances().map((v) => v.id), ['command'])
})

test('a grant with no rank is kept, to be reported when applied', () => {
  assert.equal((cleanWorldMutation({ kind: 'grant_faction_authority', factionId: 'guild', title: 'Master' }) as { rank: string }).rank, '')
  assert.equal((cleanWorldMutation({ kind: 'grant_faction_authority', factionId: 'guild', title: 'Master', rank: 'master' }) as { rank: string }).rank, 'master')
})
