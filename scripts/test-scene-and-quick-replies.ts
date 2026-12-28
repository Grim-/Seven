import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSceneScript, SCENE_MAX_BEATS } from '../src/modules/story/parseScene'
import { parseQuickReplies } from '../src/engine/chat/quickReplies'
import { extractArchivedText } from '../src/renderer/src/registries/retiredText'
import { shouldStopAfterCalls } from '../src/engine/model/apiChat'

const MOODS = ['idle', 'happy', 'laughing', 'talking', 'thinking', 'sad', 'angry']

test('parseSceneScript parses dialogue, moods, actions, narration, and cues', () => {
  const actors: string[] = []
  const script = [
    '[enter Valerius Vane, Mira]',
    'Valerius Vane (happy): "Mind the rooftops."',
    'Valerius Vane: *draws the Mist Needle*',
    'Mira (smirking): Stay low.',
    '*The lanterns gutter in the rain.*',
    'At 12:30 the bell tolls.',
    '[sound wind]',
    '[flash #ffffff]',
    '[shake]',
    '[wait 3.5s]',
    '[show @sheet:valerius#stats 4s]',
    '[exit Mira]'
  ].join('\n')

  const { beats, notes } = parseSceneScript(script, {
    moods: MOODS,
    actor: (name) => {
      const k = name.toLowerCase()
      if (!actors.includes(k)) actors.push(k)
      return k
    },
    resolveSound: (ref) => (ref === 'wind' ? 'asset-wind' : null),
    resolveView: (ref) => (ref === '@sheet:valerius#stats' ? { view: { kind: 'page', title: 'Valerius', data: {} } } : { error: 'not found' })
  })

  assert.deepEqual(notes, [])
  assert.equal(beats.length, 13)
  assert.equal(beats[0].do, 'enter')
  assert.equal(beats[0].who, 'valerius vane')
  assert.equal(beats[1].do, 'enter')
  assert.equal(beats[1].who, 'mira')
  assert.equal(beats[2].do, 'say')
  assert.equal(beats[2].mood, 'happy')
  assert.equal(beats[2].text, '"Mind the rooftops."')
  assert.equal(beats[3].do, 'act')
  assert.equal(beats[3].text, 'draws the Mist Needle')
  assert.equal(beats[4].do, 'say')
  assert.equal(beats[4].mood, null) // unknown mood ignored cleanly
  assert.equal(beats[5].do, 'narrate')
  assert.equal(beats[5].text, 'The lanterns gutter in the rain.')
  assert.equal(beats[6].do, 'narrate')
  assert.equal(beats[6].text, 'At 12:30 the bell tolls.')
  assert.equal(beats[7].do, 'cue')
  assert.equal(beats[7].sound, 'asset-wind')
  assert.equal(beats[8].flash, '#ffffff')
  assert.equal(beats[9].shake, true)
  assert.equal(beats[10].do, 'wait')
  assert.equal(beats[10].seconds, 3.5)
  assert.equal(beats[11].do, 'show')
  assert.equal(beats[11].seconds, 4)
  assert.equal(beats[12].do, 'exit')
  assert.equal(beats[12].who, 'mira')
})

test('parseSceneScript records notes for unresolved cues and caps beat count', () => {
  const lines = [
    '[sound missing_sfx]',
    '[flash nothex]',
    '[show @page:Nope]',
    '[A distant door slams]',
    ...Array.from({ length: SCENE_MAX_BEATS + 5 }, (_, i) => `Beat ${i + 1}`)
  ]
  const { beats, notes } = parseSceneScript(lines.join('\n'), {
    moods: MOODS,
    actor: (n) => n.toLowerCase(),
    resolveSound: () => null,
    resolveView: () => ({ error: 'no such page' })
  })
  assert.equal(beats.length, SCENE_MAX_BEATS)
  assert.equal(beats[0].do, 'narrate')
  assert.equal(beats[0].text, 'A distant door slams')
  assert.equal(notes.length, 4)
  assert.match(notes[0], /missing_sfx/)
  assert.match(notes[1], /nothex/)
  assert.match(notes[2], /no such page/)
  assert.match(notes[3], /truncated/i)
})

test('parseQuickReplies strips formatting, dedupes, and caps at 4', () => {
  const raw = [
    'Here are some suggestions:',
    '1. "Ask about the ledger"',
    '- Inspect the overpass',
    '* ask about the ledger',
    '• Check the encrypted frequency',
    '4) Walk away quietly',
    '5. Extra fifth line'
  ].join('\n')

  assert.deepEqual(parseQuickReplies(raw), [
    'Ask about the ledger',
    'Inspect the overpass',
    'Check the encrypted frequency',
    'Walk away quietly'
  ])
})

test('extractArchivedText dumps readable content for retired vn_beat and suggest payloads', () => {
  const vn = extractArchivedText({
    scene: 'SECTOR 7',
    speaker: 'Vesper',
    expression: 'smirking',
    lines: ['"You brought the ledger?"', '*She taps the terminal.*'],
    side: 'left',
    tone: 'accent',
    cover: 'hide'
  })
  assert.equal(vn, 'SECTOR 7\nVesper (smirking):\n"You brought the ledger?"\n*She taps the terminal.*')

  const sug = extractArchivedText({
    replies: ['Ask about the syndicate', 'Hand over the ledger']
  })
  assert.equal(sug, '- Ask about the syndicate\n- Hand over the ledger')
})

test('shouldStopAfterCalls enforces terminal and after_text semantics', () => {
  assert.equal(shouldStopAfterCalls([], true), false)
  // Unconditional terminal stops with or without text
  assert.equal(shouldStopAfterCalls([{ terminal: true, failed: false }], false), true)
  // after_text stops only when reply text was already emitted
  assert.equal(shouldStopAfterCalls([{ terminal: 'after_text', failed: false }], false), false)
  assert.equal(shouldStopAfterCalls([{ terminal: 'after_text', failed: false }], true), true)
  // Never stops if any call failed or is non-terminal
  assert.equal(shouldStopAfterCalls([{ terminal: 'after_text', failed: true }], true), false)
  assert.equal(
    shouldStopAfterCalls(
      [
        { terminal: 'after_text', failed: false },
        { terminal: undefined, failed: false }
      ],
      true
    ),
    false
  )
})
