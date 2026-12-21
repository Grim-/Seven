import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  almanacMarkdown,
  buildBroadsheetEdition,
  cleanAlmanac,
  cleanAlmanacSnapshot,
  type AlmanacWorldSnapshot
} from '../src/shared/almanac'

describe('AlmanacWorldSnapshot & immutable Almanac persistence', () => {
  it('cleans and preserves a complete World Codex snapshot', () => {
    const raw: AlmanacWorldSnapshot = {
      worldName: 'Ashen Reach',
      worldTags: ['dark-fantasy', 'coastal'],
      premise: 'A drowned empire clinging to lighthouse spires.',
      capturedAt: 1700000000000,
      cast: [
        { id: 'voss', name: 'Captain Voss', role: 'merchant, quest', lastWhere: 'harbor', summary: 'One-eyed smuggler.' }
      ],
      places: [
        { key: 'harbor', name: 'Salt Harbor', region: 'outer_shoals', summary: 'Fog-bound docks.' }
      ],
      factions: [
        { id: 'lantern_guild', name: 'Lantern Guild', stance: 'friendly', power: 72, summary: 'Keepers of the beacons.' }
      ],
      lore: [
        { id: 'great_tide', title: 'The Great Tide', summary: 'Three centuries ago the sea rose overnight.', tags: ['history'] }
      ],
      events: [
        { id: 'beacon_out', title: 'The North Beacon Fails', status: 'active', where: 'harbor', summary: 'Ships are running aground.' }
      ],
      party: [
        { id: 'hero_1', name: 'Lyra', role: 'Navigator' }
      ]
    }

    const cleaned = cleanAlmanacSnapshot(raw)
    assert.ok(cleaned)
    assert.equal(cleaned.worldName, 'Ashen Reach')
    assert.deepEqual(cleaned.worldTags, ['dark-fantasy', 'coastal'])
    assert.equal(cleaned.cast.length, 1)
    assert.equal(cleaned.cast[0].lastWhere, 'harbor')
    assert.equal(cleaned.places[0].region, 'outer_shoals')
    assert.equal(cleaned.factions[0].power, 72)
    assert.equal(cleaned.lore[0].tags?.[0], 'history')
    assert.equal(cleaned.events[0].status, 'active')
    assert.equal(cleaned.party[0].name, 'Lyra')
  })

  it('drops invalid or empty snapshots cleanly without breaking legacy Almanacs', () => {
    assert.equal(cleanAlmanacSnapshot(null), undefined)
    assert.equal(cleanAlmanacSnapshot({}), undefined)

    const legacy = cleanAlmanac({
      id: 'ember_chronicle',
      title: 'Ember Chronicle',
      worldId: 'deleted_world',
      currentTime: 3600,
      entries: [
        {
          id: 'e1',
          kind: 'milestone',
          when: { time: 3600, day: 1, hour: 1, minute: 0, seq: 1 },
          where: 'Salt Harbor',
          who: ['Captain Voss'],
          threadIds: [],
          title: 'First Landfall',
          summary: 'The party docked beneath the dying beacon.',
          outcome: 'Gained passage inland.',
          notes: '',
          links: [],
          createdAt: 1700000000000
        }
      ]
    })

    assert.ok(legacy)
    assert.equal(legacy.snapshot, undefined)
    assert.equal(legacy.entries.length, 1)
  })

  it('keeps snapshot intact through cleanAlmanac, almanacMarkdown, and buildBroadsheetEdition', () => {
    const alm = cleanAlmanac({
      id: 'ashen_run',
      title: 'Ashen Run',
      worldId: 'ashen_reach',
      saveId: 'save_1',
      currentTime: 8 * 3600,
      entries: [
        {
          id: 'e1',
          kind: 'milestone',
          when: { time: 8 * 3600, day: 1, hour: 8, minute: 0, seq: 1 },
          where: 'Salt Harbor',
          who: ['Lyra', 'Captain Voss'],
          threadIds: [],
          title: 'Beacon Relit',
          summary: 'Relit the north spire before the storm hit.',
          outcome: 'Harbor saved.',
          notes: '',
          links: [],
          createdAt: 1700000000000
        }
      ],
      snapshot: {
        worldName: 'Ashen Reach',
        capturedAt: 1700000000000,
        cast: [{ id: 'voss', name: 'Captain Voss' }],
        places: [{ key: 'harbor', name: 'Salt Harbor' }],
        factions: [],
        lore: [],
        events: [],
        party: [{ id: 'lyra', name: 'Lyra' }]
      }
    })

    assert.ok(alm)
    assert.equal(alm.snapshot?.worldName, 'Ashen Reach')
    assert.equal(alm.snapshot?.cast[0].name, 'Captain Voss')

    const md = almanacMarkdown(alm)
    assert.ok(md.includes('Beacon Relit'))

    const edition = buildBroadsheetEdition(alm, { dayFrom: 1, dayTo: 1 })
    assert.equal(edition.lead?.headline, 'Beacon Relit')
  })
})
