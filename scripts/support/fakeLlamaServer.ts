import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

interface WireMessage {
  role: string
  content?: unknown
  reasoning_content?: string
  tool_calls?: { function: { name: string; arguments: string } }[]
}

export interface FakeReply {
  text?: string
  calls?: { name: string; args: Record<string, unknown> }[]
}

/** One prompt the server read: how much of it was already in the slot, and how much had to be read. */
export interface ReadPrompt {
  prompt: string
  reused: number
  read: number
  body: Record<string, unknown>
}

const REPLY = '<assistant>'
const END = '<end>\n'

/** Tools first, then the messages in order: the shape every chat template llama-server ships has. */
function render(body: Record<string, unknown>): string {
  const messages = body.messages as WireMessage[]
  if (!messages.some((m) => m.role === 'user')) throw new Error('No user query found in messages.')
  const tools = body.tools ? `<tools>${JSON.stringify(body.tools)}</tools>\n` : ''
  return tools + messages.map(renderMessage).join('') + REPLY
}

function renderMessage(m: WireMessage): string {
  if (m.role !== 'assistant') return `<${m.role}>${typeof m.content === 'string' ? m.content : JSON.stringify(m.content)}${END}`
  return REPLY + renderReply(m.content, (m.tool_calls ?? []).map((c) => ({ name: c.function.name, args: c.function.arguments })))
}

function renderReply(text: unknown, calls: { name: string; args: string }[]): string {
  return `${typeof text === 'string' ? text : ''}${calls.map((c) => `<call>${c.name}${c.args}</call>`).join('')}${END}`
}

function shared(a: string, b: string): number {
  const most = Math.min(a.length, b.length)
  let n = 0
  while (n < most && a[n] === b[n]) n++
  return n
}

/**
 * Stands in for llama-server with one slot and no prompt cache in RAM: a prompt reuses only what it shares with the slot
 * from the start, one character to a token. Every prompt it reads is kept in `prompts`.
 */
export class FakeLlamaServer {
  readonly key = 'test'
  readonly version = 'test-1'
  contextSize = 4_000_000
  /** How long a prompt read ahead takes. Hanging up half way leaves half of it in the slot, as llama-server does. */
  readAheadMs = 0
  readonly trainContextSize = 4_000_000
  readonly device = null
  readonly offload = null
  readonly checkpointMiB = null
  readonly slotDir = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-fake-slots-'))
  timings: unknown = null
  startedAt = Date.now()
  slotText = ''
  prompts: ReadPrompt[] = []
  replies: FakeReply[] = []
  private server: http.Server | null = null
  private port = 0

  constructor(readonly args: string[]) {}

  get baseUrl(): string {
    return `http://127.0.0.1:${this.port}/v1`
  }

  async listen(): Promise<void> {
    this.server = http.createServer((req, res) => {
      const parts: Buffer[] = []
      req.on('data', (c: Buffer) => parts.push(c))
      req.on('end', () => {
        try {
          this.answer(String(req.url), JSON.parse(Buffer.concat(parts).toString('utf8') || '{}') as Record<string, unknown>, res)
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: { message: String(err) } }))
        }
      })
    })
    await new Promise<void>((resolve) => this.server!.listen(0, '127.0.0.1', resolve))
    this.port = (this.server.address() as { port: number }).port
  }

  close(): void {
    this.server?.closeAllConnections()
    this.server?.close()
    fs.rmSync(this.slotDir, { recursive: true, force: true })
  }

  private read(prompt: string, body: Record<string, unknown>): ReadPrompt {
    const reused = shared(this.slotText, prompt)
    const entry = { prompt, reused, read: prompt.length - reused, body }
    this.prompts.push(entry)
    this.slotText = prompt
    return entry
  }

  private answer(url: string, body: Record<string, unknown>, res: http.ServerResponse): void {
    const json = (value: unknown): void => {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(value))
    }
    const route = new Map<string, () => void>([
      ['/apply-template', () => json({ prompt: render(body) })],
      ['/tokenize', () => json({ tokens: [...String(body.content)].map((c) => c.codePointAt(0)!) })],
      [
        '/completion',
        () => {
          const prompt = (body.prompt as number[]).map((c) => String.fromCodePoint(c)).join('')
          const finish = (): void => {
            const at = this.read(prompt, body)
            json({ content: '', timings: { cache_n: at.reused, prompt_n: at.read, predicted_n: 0 } })
          }
          if (!this.readAheadMs) return finish()
          const reused = shared(this.slotText, prompt)
          this.slotText = prompt.slice(0, reused + Math.floor((prompt.length - reused) / 2))
          const timer = setTimeout(finish, this.readAheadMs)
          res.on('close', () => clearTimeout(timer))
        }
      ],
      ['/v1/chat/completions', () => this.chat(body, res)]
    ]).get(url)
    if (!route) throw new Error(`No route ${url}`)
    route()
  }

  private chat(body: Record<string, unknown>, res: http.ServerResponse): void {
    const at = this.read(render(body), body)
    const reply = this.replies.shift() ?? { text: 'Done.' }
    const calls = (reply.calls ?? []).map((c) => ({ name: c.name, args: JSON.stringify(c.args) }))
    this.slotText += renderReply(reply.text, calls)
    const send = (value: unknown): void => void res.write(`data: ${JSON.stringify(value)}\n\n`)
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    if (reply.text) send({ choices: [{ index: 0, delta: { content: reply.text } }] })
    if (calls.length) send({ choices: [{ index: 0, delta: { tool_calls: calls.map((c, index) => ({ index, id: `c${index}`, function: { name: c.name, arguments: c.args } })) } }] })
    send({
      choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
      usage: { prompt_tokens: at.prompt.length, completion_tokens: 1 },
      timings: { cache_n: at.reused, prompt_n: at.read, prompt_ms: 1, predicted_n: 1, predicted_ms: 1 }
    })
    res.end('data: [DONE]\n\n')
  }

  async slot(action: 'save' | 'restore', filename: string): Promise<{ nSaved: number | null; nRestored: number | null; nWritten: number | null; ms: number | null }> {
    const file = path.join(this.slotDir, filename)
    if (action === 'save') fs.writeFileSync(file, this.slotText)
    else this.slotText = fs.readFileSync(file, 'utf8')
    return { nSaved: this.slotText.length, nRestored: this.slotText.length, nWritten: this.slotText.length, ms: 1 }
  }

  async erase(): Promise<void> {
    this.slotText = ''
  }

  async slotStatus(): Promise<null> {
    return null
  }

  async processing(): Promise<boolean> {
    return false
  }

  log(): string[] {
    return []
  }

  /** What stopping and starting the program again does: everything it held is gone, and it is a new run. */
  restart(): void {
    this.slotText = ''
    this.startedAt += 1
  }

  async stop(): Promise<void> {
    this.restart()
  }
}
