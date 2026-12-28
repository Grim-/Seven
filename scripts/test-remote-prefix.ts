/**
 * Sends a chat with several tool rounds to a stand-in for each remote service. Every request must hold the one before it
 * unchanged, or the service reads the chat again, and Anthropic must be told where to keep it.
 */
import assert from 'node:assert/strict'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, beforeEach, describe, it } from 'node:test'
import './support/viteGlob'

const { ApiChat } = await import('../src/engine/model/apiChat')
type Target = Extract<ConstructorParameters<typeof ApiChat>[0], { spec: unknown }>
type Body = Record<string, unknown>

const sse = (events: Body[]): string => events.map((e) => `${e.type ? `event: ${String(e.type)}\n` : ''}data: ${JSON.stringify(e)}\n\n`).join('')

const anthropicReply = (text: string | null, query: string): string =>
  sse([
    { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', content: [], model: 'x', usage: { input_tokens: 1, output_tokens: 1 } } },
    ...(text === null
      ? [
          { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: `t-${query}`, name: 'find', input: {} } },
          { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify({ query }) } }
        ]
      : [
          { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
          { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } }
        ]),
    { type: 'content_block_stop', index: 0 },
    { type: 'message_stop' }
  ])

const openaiReply = (text: string | null, query: string): string =>
  sse([{ choices: [{ index: 0, delta: text === null ? { tool_calls: [{ index: 0, id: `t-${query}`, function: { name: 'find', arguments: JSON.stringify({ query }) } }] } : { content: text } }] }])

const googleReply = (text: string | null, query: string): string =>
  sse([{ candidates: [{ content: { role: 'model', parts: [text === null ? { functionCall: { name: 'find', args: { query } } } : { text }] } }] }])

const bodies: Body[] = []
let replies: string[] = []
const server = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (part) => (raw += part))
  req.on('end', () => {
    bodies.push(JSON.parse(raw) as Body)
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    res.end(replies.shift())
  })
})

function withoutMarks(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutMarks)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).flatMap(([k, v]) => (k === 'cache_control' ? [] : [[k, withoutMarks(v)]])))
}

const marks = (body: Body): number => JSON.stringify(body).split('"cache_control"').length - 1

async function talk(api: Target['spec']['api'], reply: (text: string | null, query: string) => string, cachePrefix = true): Promise<void> {
  const { port } = server.address() as AddressInfo
  const target = { id: 'r', spec: { api, baseUrl: `http://127.0.0.1:${port}`, model: 'x', hasKey: true }, key: 'test', contextSize: 100_000 } as Target
  const chat = new ApiChat(target, 'You are a test.')
  const find = { description: 'Find.', params: { type: 'object', properties: { query: { type: 'string' } } }, handler: () => 'Found.' }
  replies = [reply(null, 'one'), reply(null, 'two'), reply('Done.', ''), reply('Yes.', '')]
  const options = { functions: { find }, cachePrefix } as unknown as Parameters<InstanceType<typeof ApiChat>['prompt']>[1]
  await chat.prompt('Look', options)
  await chat.prompt('Again', options)
}

describe('Remote models are sent what they already read, unchanged', () => {
  before(() => new Promise<void>((done) => server.listen(0, '127.0.0.1', done)))
  after(() => void server.close())
  beforeEach(() => void bodies.splice(0))

  for (const [api, reply, key] of [
    ['anthropic', anthropicReply, 'messages'],
    ['openai', openaiReply, 'messages'],
    ['google', googleReply, 'contents']
  ] as const) {
    it(`${api}: each request adds to the one before`, async () => {
      await talk(api, reply)
      assert.equal(bodies.length, 4)
      for (let i = 1; i < bodies.length; i++) {
        const was = withoutMarks(bodies[i - 1][key]) as unknown[]
        const now = withoutMarks(bodies[i][key]) as unknown[]
        assert.deepEqual(now.slice(0, was.length), was, `request ${i + 1}`)
        assert.ok(now.length > was.length)
        assert.deepEqual(bodies[i].tools, bodies[0].tools)
      }
    })
  }

  it('anthropic: the instructions, the end of the prompt and the end of the one before are kept', async () => {
    await talk('anthropic', anthropicReply)
    assert.deepEqual(bodies.map(marks), [2, 3, 3, 3])
    const last = (bodies[3].messages as { role: string; content: Body[] }[]).at(-1)
    assert.deepEqual(last?.content.at(-1)?.cache_control, { type: 'ephemeral' })
  })

  it('anthropic: a prompt that is not sent again is not kept', async () => {
    await talk('anthropic', anthropicReply, false)
    assert.deepEqual(bodies.map(marks), [0, 0, 0, 0])
  })
})
