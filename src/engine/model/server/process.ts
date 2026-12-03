import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { spawn, type ChildProcess } from 'node:child_process'
import type { ServerTimings } from '@shared/types'
import { removePath } from '../../util/fs'
import { childEnded, childStarted, endIfServer } from './children'
import { freePort, portTaken, sleep, waitWithAbort } from './net'
import type { ServerLimits } from './install'

class PortTaken extends Error {}

const wait = (ms: number, signal: AbortSignal) => waitWithAbort(ms, signal, 'Loading was cancelled')

export interface ServerOptions {
  exe: string
  version: string
  modelPath: string
  args: string[]
  signal: AbortSignal
  limits: ServerLimits
  onExit: (message: string) => void
  hold?: () => () => void
}

export interface SlotActionResult {
  nSaved: number | null
  nRestored: number | null
  nWritten: number | null
  ms: number | null
}

export interface LiveSlotStatus {
  isProcessing: boolean
  nCtx: number | null
  nPast: number | null
  cacheTokens: number | null
}

export class LlamaServer {
  contextSize = 0
  trainContextSize: number | null = null
  device: string | null = null
  offload: { gpu: number; total: number } | null = null
  timings: ServerTimings | null = null
  readonly startedAt = Date.now()
  private tail: string[] = []
  private stopping = false
  private exited: Promise<void>
  private lastOutput = Date.now()

  private constructor(
    private child: ChildProcess,
    readonly port: number,
    readonly args: string[],
    readonly key: string,
    readonly slotDir: string,
    readonly version: string,
    private limits: ServerLimits
  ) {
    this.exited = new Promise((resolve) => child.once('exit', () => resolve()))
    for (const stream of [child.stdout, child.stderr]) {
      let rest = ''
      stream?.on('data', (data: Buffer) => {
        const lines = (rest + data.toString()).split(/\r?\n/)
        rest = lines.pop() ?? ''
        for (const line of lines) this.keep(line)
      })
      stream?.on('end', () => {
        if (rest) this.keep(rest)
        rest = ''
      })
    }
  }

  /** Memory one context checkpoint takes, as the server last reported it. */
  checkpointMiB: number | null = null

  private keep(raw: string): void {
    const line = raw.replace(/\x1b\[[0-9;]*m/g, '')
    if (!line.trim()) return
    this.lastOutput = Date.now()
    const offload = line.match(/offloaded (\d+)\/(\d+) layers to GPU/i)
    if (offload) this.offload = { gpu: Number(offload[1]), total: Number(offload[2]) }
    const device = line.match(/using device (\S+) \(([^)]+)\)/i)
    if (device && !this.device) this.device = `${device[1]} (${device[2]})`
    // llama-server reports each context checkpoint it keeps and what it costs.
    const checkpoint = line.match(/context checkpoint[^(]*\(.*?,\s*([\d.]+)\s*MiB\)/i)
    if (checkpoint) this.checkpointMiB = Number(checkpoint[1])
    this.tail.push(line)
    if (this.tail.length > this.limits.logLines) this.tail.shift()
  }

  get baseUrl(): string {
    return `http://127.0.0.1:${this.port}/v1`
  }

  private get root(): string {
    return `http://127.0.0.1:${this.port}`
  }

  lastLines(): string {
    return this.tail.join('\n')
  }

  get pid(): number | null {
    return this.child.pid ?? null
  }

  log(): string[] {
    return [...this.tail]
  }

  async processing(): Promise<boolean> {
    const slots = await this.get<{ is_processing?: boolean }[]>('/slots')
    return Array.isArray(slots) && slots.some((s) => s.is_processing === true)
  }

  async slotStatus(): Promise<LiveSlotStatus | null> {
    const slots = await this.get<Array<Record<string, unknown>>>('/slots')
    if (!Array.isArray(slots) || !slots.length) return null
    const s = slots[0]
    const nCtx = typeof s.n_ctx === 'number' && Number.isFinite(s.n_ctx) ? s.n_ctx : null
    const nPast = typeof s.n_past === 'number' && Number.isFinite(s.n_past) ? s.n_past : null
    const nextToken = Array.isArray(s.next_token) ? (s.next_token[0] as Record<string, unknown> | undefined) : undefined
    const nextDecoded = typeof nextToken?.n_decoded === 'number' ? nextToken.n_decoded : null
    let cacheTokens: number | null = null
    if (typeof s.n_cache === 'number' && Number.isFinite(s.n_cache) && s.n_cache > 0) cacheTokens = s.n_cache
    else if (typeof s.n_cache_tokens === 'number' && Number.isFinite(s.n_cache_tokens) && s.n_cache_tokens > 0) cacheTokens = s.n_cache_tokens
    else if (Array.isArray(s.cache_tokens) && s.cache_tokens.length > 0) cacheTokens = s.cache_tokens.length
    else if (nPast !== null && nPast > 0) cacheTokens = nPast
    else if (nextDecoded !== null && nextDecoded > 0) cacheTokens = nextDecoded
    return {
      isProcessing: s.is_processing === true,
      nCtx,
      nPast,
      cacheTokens
    }
  }

  static async start(o: ServerOptions): Promise<LlamaServer> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await LlamaServer.launch(o, await freePort())
      } catch (err) {
        if (!(err instanceof PortTaken) || attempt >= o.limits.portRetries) throw err
      }
    }
  }

  private static async launch(o: ServerOptions, port: number): Promise<LlamaServer> {
    const key = crypto.randomBytes(24).toString('hex')
    fs.mkdirSync(o.limits.slotFolder, { recursive: true })
    const slotDir = fs.mkdtempSync(path.join(o.limits.slotFolder, 'seven-slots-'))
    const release = o.hold?.() ?? (() => undefined)
    const args = ['-m', o.modelPath, '--host', '127.0.0.1', '--port', String(port), '--slot-save-path', slotDir, ...o.args]
    const server = await new Promise<LlamaServer>((resolve, reject) => {
      const child = spawn(o.exe, args, { cwd: path.dirname(o.exe), env: { ...process.env, LLAMA_API_KEY: key }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
      child.once('error', (err) => {
        release()
        removePath(slotDir)
        reject(new Error(`llama-server could not start: ${err.message}`))
      })
      child.once('spawn', () => {
        if (child.pid) {
          const pid = child.pid
          childStarted(pid)
          child.once('exit', () => childEnded(pid))
        }
        resolve(new LlamaServer(child, port, o.args, key, slotDir, o.version, o.limits))
      })
    })
    let readyDone = false
    server.child.once('exit', (code) => {
      release()
      if (server.stopping || !readyDone) return
      removePath(server.slotDir)
      o.onExit(`llama-server stopped (exit code ${code ?? 'unknown'}).${server.tail.length ? `\n${server.lastLines()}` : ''}`)
    })
    await server.ready(o.signal, port)
    readyDone = true
    return server
  }

  private async ready(signal: AbortSignal, port: number): Promise<void> {
    for (;;) {
      if (this.child.exitCode !== null) {
        const message = `llama-server stopped while loading the model (exit code ${this.child.exitCode}).${this.tail.length ? `\n${this.lastLines()}` : ''}`
        throw (await portTaken(port)) ? new PortTaken(message) : new Error(message)
      }
      const silent = Date.now() - this.lastOutput
      if (this.limits.stallSeconds > 0 && silent > this.limits.stallSeconds * 1000) {
        await this.stop()
        throw new Error(`llama-server wrote nothing for ${this.limits.stallSeconds} seconds while loading, so Seven stopped it. The limit is in llama-server settings.${this.tail.length ? `\n${this.lastLines()}` : ''}`)
      }
      try {
        const res = await fetch(`${this.root}/health`, { signal })
        if (res.ok) break
      } catch (err) {
        if (signal.aborted) {
          await this.stop()
          throw new Error('Loading was cancelled')
        }
        void err
      }
      try {
        await wait(this.limits.healthPollMs, signal)
      } catch (err) {
        await this.stop()
        throw err
      }
    }
    await this.readFacts()
  }

  private async get<T>(route: string): Promise<T | null> {
    try {
      const res = await fetch(`${this.root}${route}`, { headers: { Authorization: `Bearer ${this.key}` } })
      return res.ok ? ((await res.json()) as T) : null
    } catch {
      return null
    }
  }

  private async readFacts(): Promise<void> {
    const props = await this.get<{ default_generation_settings?: { n_ctx?: number } }>('/props')
    const models = await this.get<{ data?: { meta?: { n_ctx_train?: number } }[] }>('/v1/models')
    this.contextSize = props?.default_generation_settings?.n_ctx ?? 0
    this.trainContextSize = models?.data?.[0]?.meta?.n_ctx_train ?? null
  }

  async erase(): Promise<void> {
    await fetch(`${this.root}/slots/0?action=erase`, { method: 'POST', headers: { Authorization: `Bearer ${this.key}` } }).catch(() => undefined)
  }

  async slot(action: 'save' | 'restore', filename: string): Promise<SlotActionResult> {
    const res = await fetch(`${this.root}/slots/0?action=${action}`, { method: 'POST', headers: { Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ filename }) })
    if (!res.ok) throw new Error(`llama-server could not ${action} the chat state: ${(await res.text().catch(() => '')) || res.status}`)
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
    const timings = data?.timings && typeof data.timings === 'object' ? (data.timings as Record<string, unknown>) : null
    const n = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
    return {
      nSaved: n(data?.n_saved),
      nRestored: n(data?.n_restored),
      nWritten: n(data?.n_written),
      ms: action === 'save' ? n(timings?.save_ms) : n(timings?.restore_ms)
    }
  }

  private async exitWithin(seconds: number): Promise<boolean> {
    return Promise.race([this.exited.then(() => true), sleep(seconds * 1000).then(() => false)])
  }

  async stop(): Promise<void> {
    this.stopping = true
    if (this.child.exitCode === null && this.child.signalCode === null) this.child.kill()
    if (!(await this.exitWithin(this.limits.stopSeconds)) && this.child.pid) {
      await endIfServer(this.child.pid)
      await this.exitWithin(this.limits.stopSeconds)
    }
    removePath(this.slotDir)
  }
}
