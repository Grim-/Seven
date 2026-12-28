/**
 * Drives the real ChatRunner against a stand-in llama-server and checks what every prompt could reuse from the one before
 * it. A chat reads its instructions and tools once; from then on each prompt only adds to what the model already read.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, describe, it } from 'node:test'
import './support/viteGlob'
import { FakeLlamaServer, type FakeReply, type ReadPrompt } from './support/fakeLlamaServer'

const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-prefix-'))
process.env.SEVEN_HOME = tmpHome
process.env.SEVEN_MACHINE = tmpHome
fs.writeFileSync(
  path.join(tmpHome, 'models.json'),
  JSON.stringify({ models: [{ id: 'm1', name: 'Test model', path: path.join(tmpHome, 'm1.gguf'), sizeBytes: 1, quant: null, folder: null }], configs: {} })
)

const { ModelHost } = await import('../src/engine/model/host')
const { ModelRegistry } = await import('../src/engine/model/registry')
const { serverArgs } = await import('../src/engine/model/params')
const { AgentRegistry } = await import('../src/engine/agents/registry')
const { SessionStore } = await import('../src/engine/sessions/store')
const { UiRequests } = await import('../src/engine/ui/requests')
const { PermissionStore } = await import('../src/engine/permissions/rules')
const { CheckpointStore } = await import('../src/engine/checkpoints/store')
const { ChatRunner } = await import('../src/engine/chat/runner')
const { modules } = await import('../src/engine/modules/registry')
const { setAgentAccess } = await import('../src/engine/agents/access')
const { setSessionAccess } = await import('../src/engine/sessions/access')
const { registerExtraTools } = await import('../src/engine/tools/extra')
const { gameDefs } = await import('../src/modules/game/store')
const { contextPrefs } = await import('../src/engine/chat/prefs')

await modules.start()

const models = new ModelRegistry()
const agents = new AgentRegistry()
const sessions = new SessionStore()
setAgentAccess(agents)
setSessionAccess(sessions)

const plain = { mtpLayers: null, mmproj: null, architecture: null, template: null, traits: new Set(), build: null } as unknown as Parameters<typeof serverArgs>[1]
const args = serverArgs(models.getConfig('m1'), plain)
const server = new FakeLlamaServer(args)
await server.listen()

const host = new ModelHost(() => plain)
type Inside = { served: unknown; load: () => Promise<unknown>; needsRestart: () => boolean }
const inside = host as unknown as Inside
const serve = async (): Promise<unknown> => {
  inside.served = { entry: models.get('m1'), config: models.getConfig('m1'), server }
  return host.getState()
}
inside.load = serve
inside.needsRestart = () => false

const problems: string[] = []
const compacted: { sessionId: string; trimmed: number }[] = []
const runner = new ChatRunner(host, models, agents, sessions, new UiRequests(), new PermissionStore(), new CheckpointStore((id) => sessions.files(id)), (event, payload) => {
  if (event === 'engine.problem') problems.push((payload as { message: string }).message)
  if (event === 'context.compacted') compacted.push(payload as { sessionId: string; trimmed: number })
})

let extra = false
registerExtraTools(() =>
  extra
    ? [{ name: 'answer_scene', group: 'core', needsWorkspace: false, description: 'Answer the waiting scene.', params: { type: 'object', properties: {} }, execute: async () => 'Answered.' }]
    : []
)

const agent = agents.save({
  ...agents.getOrDefault('seven'),
  id: undefined,
  name: 'Tester',
  modelId: 'm1',
  modules: modules.list().map((m) => m.id),
  systemPrompt: 'You are a test agent. '.repeat(100),
  permissionMode: 'full'
} as unknown as Parameters<typeof agents.save>[0])

after(() => {
  server.close()
  fs.rmSync(tmpHome, { recursive: true, force: true })
})

beforeEach(async () => {
  extra = false
  runner.closeActive()
  await host.unload()
  await serve()
  server.prompts = []
  server.replies = []
  problems.length = 0
})

const newChat = (opts?: { incognito?: boolean }): string => sessions.create(agent.id, opts).id

async function say(sessionId: string, text: string, ...replies: FakeReply[]): Promise<ReadPrompt[]> {
  const from = server.prompts.length
  server.replies.push(...replies)
  const finished = new Promise<void>((resolve) => runner.once('finished', () => resolve()))
  await runner.send(sessionId, text)
  await finished
  while (runner.busy) await new Promise((r) => setTimeout(r, 5))
  assert.deepEqual(problems, [])
  return server.prompts.slice(from)
}

async function settled(): Promise<void> {
  while (runner.isCompacting(current)) await new Promise((r) => setTimeout(r, 5))
}
let current = ''

/** Everything the model read or wrote for `before` is still the start of `now`. */
function assertAddsTo(now: ReadPrompt, before: ReadPrompt, what: string): void {
  const n = Math.min(now.prompt.length, before.prompt.length)
  let at = 0
  while (at < n && now.prompt[at] === before.prompt[at]) at++
  assert.equal(at, before.prompt.length, `${what}: parted at ${at} of ${before.prompt.length}\n  was: ${JSON.stringify(before.prompt.slice(at - 60, at + 120))}\n  now: ${JSON.stringify(now.prompt.slice(at - 60, at + 120))}`)
}

const lookUp = (query: string): FakeReply => ({ calls: [{ name: 'find', args: { query } }] })

describe('A chat reads its prompt once', () => {
  it('turn 2 and turn 3 add to turn 1', async () => {
    const chat = newChat()
    const [one] = await say(chat, 'Hello', { text: 'Hi.' })
    const [two] = await say(chat, 'Again', { text: 'Yes.' })
    const [three] = await say(chat, 'More', { text: 'Sure.' })
    assertAddsTo(two, one, 'turn 2')
    assertAddsTo(three, two, 'turn 3')
    assert.ok(two.read < 2000, `turn 2 read ${two.read}`)
  })

  it('keeps the same tools after things are made, settings change and a waiting scene ends', async () => {
    extra = true
    const chat = newChat()
    const [one] = await say(chat, 'Hello', { text: 'Hi.' })
    extra = false
    gameDefs.save('trait', { name: 'Made later', description: 'x' }, null)
    agents.save({ ...agents.getOrDefault(agent.id), remindEvery: 0 })
    const [two] = await say(chat, 'Again', { text: 'Yes.' })
    agents.save({ ...agents.getOrDefault(agent.id), remindEvery: 5 })
    assertAddsTo(two, one, 'turn 2')
  })

  it('an id made after the chat started can still be given to a tool', async () => {
    const chat = newChat()
    const [one] = await say(chat, 'Hello', { text: 'Hi.' })
    const tools = one.body.tools as { function: { name: string; parameters: { properties: Record<string, { enum?: unknown }> } } }[]
    const trait = tools.find((t) => t.function.name === 'set_character_trait')
    assert.ok(trait)
    assert.equal(trait.function.parameters.properties.traitId.enum, undefined)
  })

  it('warming a new chat reads what its first turn needs, and nothing it must throw away', async () => {
    const chat = newChat()
    await runner.warmCache(chat)
    const warmed = server.slotText
    const [one] = await say(chat, 'Hello', { text: 'Hi.' })
    assert.ok(warmed.length > 2000)
    assert.equal(one.reused, warmed.length)
    const [two] = await say(chat, 'Again', { text: 'Yes.' })
    assertAddsTo(two, one, 'turn 2')
  })

  it('each tool round adds to the one before, with or without words between the calls', async () => {
    const chat = newChat()
    const rounds = await say(chat, 'Look things up', lookUp('one'), lookUp('two'), { text: 'And', ...lookUp('three') }, { text: 'Found.' })
    assert.equal(rounds.length, 4)
    for (let i = 1; i < rounds.length; i++) assertAddsTo(rounds[i], rounds[i - 1], `round ${i + 1}`)
    const [next] = await say(chat, 'Thanks', { text: 'Sure.' })
    assertAddsTo(next, rounds[3], 'next turn')
  })
})

describe('Summaries and handoffs reuse the chat they are about', () => {
  it('a summary, and the turn after it, keep the instructions and tools', async () => {
    const chat = newChat()
    current = chat
    agents.save({ ...agents.getOrDefault(agent.id), context: { ...agents.getOrDefault(agent.id).context, keepTurns: 1 } })
    await say(chat, 'First thing to remember', lookUp('a'), { text: 'One.' })
    await say(chat, 'Second thing', { text: 'Two.' })
    const from = server.prompts.length
    const foundation = server.prompts[0].prompt.indexOf('<user>')
    // The model keeps calling tools instead of answering, so the summary is asked for again with tools off.
    server.replies.push(lookUp('x'), lookUp('y'), { text: 'They talked.' })
    runner.compact(chat)
    await settled()
    const asked = server.prompts.slice(from)
    assert.deepEqual(problems, [])
    assert.ok(asked.length >= 2)
    for (const p of asked) assert.ok(p.reused >= foundation, `a summary prompt reused ${p.reused} of ${foundation}`)
    const [next] = await say(chat, 'Third', { text: 'Three.' })
    assert.ok(next.reused >= foundation)
  })

  it('a handoff adds to the last turn, and the chat goes on from it', async () => {
    const chat = newChat()
    const [one] = await say(chat, 'Hello', { text: 'Hi.' })
    server.replies.push({ text: 'Handing off.' })
    await runner.handoff(chat)
    assertAddsTo(server.prompts[server.prompts.length - 1], one, 'handoff')
    const [two] = await say(chat, 'Again', { text: 'Yes.' })
    assertAddsTo(two, one, 'turn 2')
    assert.ok(two.reused >= one.prompt.length)
  })
})

describe('Cutting old messages does not keep the next message waiting', () => {
  const OUTPUT = 20_000
  const size = server.contextSize

  before(() => {
    registerExtraTools(() => [
      { name: 'long_test', group: 'core', needsWorkspace: false, description: 'Long.', params: { type: 'object', properties: {} }, execute: async () => 'long '.repeat(OUTPUT / 5) }
    ])
  })
  beforeEach(() => {
    const now = agents.getOrDefault(agent.id)
    agents.save({ ...now, context: { ...now.context, keepTurns: 1, trimAt: 0.6, summaryAt: 0.95, autoSummary: false } })
    server.readAheadMs = 0
  })
  after(() => {
    server.contextSize = size
    server.readAheadMs = 0
  })

  const longTurn = (chat: string): Promise<ReadPrompt[]> => say(chat, 'Look', { calls: [{ name: 'long_test', args: {} }] }, { text: 'Seen.' })
  const trims = (chat: string): number => compacted.filter((c) => c.sessionId === chat && c.trimmed > 0).length

  /** Talks until old output has been trimmed. The room is set from the first reply, so the third passes the limit. */
  async function untilTrimmed(): Promise<string> {
    server.contextSize = size
    const chat = newChat()
    await longTurn(chat)
    server.contextSize = Math.floor((server.slotText.length + OUTPUT * 1.5) / 0.6)
    for (let i = 0; i < 6 && !trims(chat); i++) await longTurn(chat)
    assert.equal(trims(chat), 1)
    return chat
  }

  it('the chat is read again as soon as the reply is done', async () => {
    const chat = await untilTrimmed()
    await runner.readAheadDone()
    const [next] = await say(chat, 'Thanks', { text: 'Sure.' })
    assert.match(next.prompt, /was removed from the conversation/)
    assert.ok(next.read < 500, `the next message waited for ${next.read}`)
  })

  it('a message sent while it is being read again goes on from what was read', async () => {
    server.readAheadMs = 400
    const chat = await untilTrimmed()
    const whole = server.slotText
    while (server.slotText === whole) await new Promise((r) => setTimeout(r, 5))
    const held = server.slotText.length
    const [next] = await say(chat, 'Thanks', { text: 'Sure.' })
    assert.equal(next.reused, held)
    assert.match(next.prompt, /Thanks/)
    const [after] = await say(chat, 'Bye', { text: 'Bye.' })
    assertAddsTo(after, next, 'the turn after')
  })

  it('another chat can take over while it is being read again', async () => {
    server.readAheadMs = 400
    const chat = await untilTrimmed()
    await say(newChat(), 'Other', { text: 'Other.' })
    const [next] = await say(chat, 'Back', { text: 'Back.' })
    assert.match(next.prompt, /was removed from the conversation/)
  })

  it('a chat that stays past the trim limit is not cut again after every reply', async () => {
    const chat = await untilTrimmed()
    server.contextSize = size
    await say(chat, 'Thanks', { text: 'Sure.' })
    server.contextSize = Math.floor(server.slotText.length / 0.65)
    const before = trims(chat)
    for (let i = 0; i < 4; i++) await longTurn(chat)
    assert.equal(trims(chat) - before, 2)
  })

  it('a chat past the summary limit is always cut', async () => {
    const chat = await untilTrimmed()
    await runner.readAheadDone()
    server.contextSize = server.slotText.length
    const before = trims(chat)
    await longTurn(chat)
    assert.equal(trims(chat), before + 1)
  })

  it('a summarised chat is read again as soon as the summary is written', async () => {
    server.contextSize = size
    const chat = newChat()
    current = chat
    await longTurn(chat)
    await longTurn(chat)
    server.replies.push({ text: 'They looked.' })
    runner.compact(chat)
    await settled()
    await runner.readAheadDone()
    const [next] = await say(chat, 'Thanks', { text: 'Sure.' })
    assert.match(next.prompt, /They looked\./)
    assert.ok(next.read < 500, `the next message waited for ${next.read}`)
  })
})

describe('A chat gets its place back', () => {
  const comesBack = async (away: (chat: string) => Promise<unknown>): Promise<void> => {
    const chat = newChat()
    const [one] = await say(chat, 'Hello', { text: 'Hi.' })
    await away(chat)
    const [two] = await say(chat, 'Again', { text: 'Yes.' })
    assertAddsTo(two, one, 'turn 2')
    assert.ok(two.reused >= one.prompt.length, `reused ${two.reused} of ${one.prompt.length}`)
  }

  it('after another chat used the model', () => comesBack(() => say(newChat(), 'Other', { text: 'Other.' })))

  it('after another chat used the model twice over', () =>
    comesBack(async (chat) => {
      await say(newChat(), 'Other', { text: 'Other.' })
      await say(chat, 'Back', { text: 'Back.' })
      await say(newChat(), 'Another', { text: 'Another.' })
    }))

  it('after the model was unloaded and the same one loaded again', () =>
    comesBack(async () => {
      await host.unload()
      await serve()
    }))

  it('after Seven itself used the model for something else', () =>
    comesBack(async () => {
      await host.lendSlot()
      server.slotText = 'something else'
    }))

  it('in the middle of a turn that needed the graphics card for a picture', async () => {
    let suspended = false
    registerExtraTools(() => [
      {
        name: 'draw_test',
        group: 'core',
        needsWorkspace: false,
        description: 'Draw.',
        params: { type: 'object', properties: {} },
        execute: async () => {
          const back = await host.suspendForVram()
          assert.equal(server.slotText, '')
          await back?.()
          suspended = true
          return 'Drawn.'
        }
      }
    ])
    const chat = newChat()
    const rounds = await say(chat, 'Draw', { calls: [{ name: 'draw_test', args: {} }] }, { text: 'There.' })
    assert.equal(suspended, true)
    assert.ok(rounds[1].reused >= rounds[0].prompt.length, `reused ${rounds[1].reused} of ${rounds[0].prompt.length}`)
  })

  for (const [what, open, mode] of [
    ['an incognito chat', () => newChat({ incognito: true }), 'leave'],
    ['a chat saved only by hand', () => newChat(), 'manual']
  ] as const) {
    const written = (): string[] => {
      const dir = contextPrefs.get().cacheDir || path.join(tmpHome, 'caches')
      return [...(fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.bin')) : []), ...saves]
    }
    let saves: string[] = []
    const slot = server.slot.bind(server)
    const alone = async (run: (chat: string) => Promise<void>): Promise<void> => {
      const was = contextPrefs.get().saveMode
      contextPrefs.set({ saveMode: mode })
      saves = []
      const before = written()
      server.slot = async (action, filename) => {
        if (action === 'save') saves.push(filename)
        return slot(action, filename)
      }
      try {
        const chat = open()
        // Long enough that the instructions alone, which other chats share, do not pass for the chat.
        await say(chat, 'Hello '.repeat(1000), { text: 'Hi.' })
        await run(chat)
        const [next] = await say(chat, 'Again', { text: 'Yes.' })
        assert.ok(next.read < 500, `the next message waited for ${next.read}`)
        assert.deepEqual(written(), before)
      } finally {
        server.slot = slot
        contextPrefs.set({ saveMode: was })
      }
    }

    it(`${what} is read again as soon as the model is back from a picture`, () =>
      alone(async () => {
        await host.suspendForVram().then((back) => back?.())
        await runner.readAheadDone()
      }))

    it(`${what} is read again when the user starts writing, after another chat used the model`, () =>
      alone(async (chat) => {
        await say(newChat({ incognito: true }), 'Other', { text: 'Other.' })
        runner.startedWriting(chat)
        await runner.readAheadDone()
      }))

    it(`${what} is read again when the user starts writing, after the model was unloaded and loaded`, () =>
      alone(async (chat) => {
        await host.unload()
        await serve()
        runner.startedWriting(chat)
        runner.startedWriting(chat)
        await runner.readAheadDone()
      }))
  }

  it('starting to write in a chat with a saved cache, or a new one, leaves the model alone', async () => {
    const chat = newChat()
    await say(chat, 'Hello', { text: 'Hi.' })
    const other = newChat()
    await say(other, 'Other', { text: 'Other.' })
    const held = server.slotText
    runner.startedWriting(chat)
    runner.startedWriting(newChat({ incognito: true }))
    await runner.readAheadDone()
    assert.equal(server.slotText, held)
  })

  it('an incognito chat is never written to disk to get there', async () => {
    const chat = newChat({ incognito: true })
    await say(chat, 'Secret', { text: 'Kept.' })
    await host.suspendForVram().then((back) => back?.())
    await say(newChat(), 'Other', { text: 'Other.' })
    assert.equal(fs.existsSync(path.join(contextPrefs.get().cacheDir || path.join(tmpHome, 'caches'), `${chat}.bin`)), false)
  })
})
