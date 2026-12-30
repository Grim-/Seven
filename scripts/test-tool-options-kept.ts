import './support/viteGlob'
import assert from 'node:assert/strict'
import { test } from 'node:test'

// The little of a page React needs to mount a component that draws nothing.
const page = { nodeType: 9, addEventListener: () => undefined, removeEventListener: () => undefined, activeElement: null }
const root = { nodeType: 1, tagName: 'DIV', nodeName: 'DIV', namespaceURI: 'http://www.w3.org/1999/xhtml', ownerDocument: page, addEventListener: () => undefined, removeEventListener: () => undefined, textContent: '' }
const kept = new Map<string, string>()
const localStorage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) }
const win = Object.assign(new EventTarget(), { document: page, HTMLIFrameElement: class {}, localStorage })
Object.assign(globalThis, { window: win, document: page, IS_REACT_ACT_ENVIRONMENT: true })

const { act, createElement } = await import('react')
const { createRoot } = await import('react-dom/client')
const { CanvasTool, registerCanvasTool, useCanvasToolController } = await import('../src/renderer/src/components/canvasEditor/toolRegistry')

const { MapBrush } = await import('../src/renderer/src/components/maps/tools/brushes/MapBrush')

interface Ctx {
  things: string[]
}
interface Opts {
  size: number
  thing: string | null
  stroke: number
}

class TestTool extends CanvasTool<Ctx, Opts> {
  readonly id = 'test-brush'
  readonly domain = 'test'
  readonly label = 'Test'
  readonly icon = 'Box'
  readonly group = 'test'
  readonly mode = 'stroke' as const
  readonly keeps: readonly (keyof Opts)[] = ['size']
  readonly keepsHere: readonly (keyof Opts)[] = ['thing']
  defaultOptions(): Opts {
    return { size: 1, thing: null, stroke: 0 }
  }
  override fitted(ctx: Ctx, opts: Opts): Partial<Opts> | null {
    return opts.thing && !ctx.things.includes(opts.thing) ? { thing: null } : null
  }
}
const tool = new TestTool()
registerCanvasTool(tool)

/** The test editor open on a place. */
async function editor(place: string, things: string[]) {
  const ctx: Ctx = { things }
  let tools!: ReturnType<typeof useCanvasToolController<Ctx>>
  function Editor() {
    tools = useCanvasToolController<Ctx>(['test'], ctx, { place })
    return null
  }
  const mounted = createRoot(root as unknown as Element)
  await act(async () => mounted.render(createElement(Editor)))
  return {
    ctx,
    opts: () => tools.optionsOf(tool) as Opts,
    set: (patch: Partial<Opts>) => act(async () => tools.setOptionsOf(tool, patch)),
    close: () => act(async () => mounted.unmount())
  }
}

test('a tool opened again has the options it keeps, and only those', async () => {
  const first = await editor('map.one', ['oak', 'elm'])
  await first.set({ size: 7, thing: 'oak', stroke: 3 })
  assert.deepEqual(first.opts(), { size: 7, thing: 'oak', stroke: 3 })
  assert.equal(first.opts(), first.opts(), 'the same options until they change')
  await first.close()

  const again = await editor('map.one', ['oak', 'elm'])
  assert.deepEqual(again.opts(), { size: 7, thing: 'oak', stroke: 0 })
  await again.close()

  const other = await editor('map.two', ['oak', 'elm'])
  assert.deepEqual(other.opts(), { size: 7, thing: null, stroke: 0 }, 'what is picked on one map is not picked on another')
  await other.close()
})

test('something gone is let go of without forgetting it, and is held again when it is back', async () => {
  const open = await editor('map.one', [])
  assert.equal(open.opts().thing, null, 'not there (deleted, or still loading)')
  assert.equal(open.opts(), open.opts())
  await open.set({ size: 4 })
  open.ctx.things = ['oak']
  assert.deepEqual(open.opts(), { size: 4, thing: 'oak', stroke: 0 })
  await open.close()
})

test('a brush leaves only what is gone out of its mix', () => {
  type Mix = { mix: { value: string; share: number }[] }
  class TestBrush extends MapBrush<Ctx, Mix> {
    readonly id = 'test'
    choices = () => []
    mix = (opts: Mix) => opts.mix
    withMix = (_ctx: Ctx, _opts: Mix, mix: readonly Mix['mix'][number][]) => ({ mix: [...mix] })
    has = (ctx: Ctx, value: string) => ctx.things.includes(value)
  }
  const opts = { mix: [{ value: 'oak', share: 1 }, { value: 'elm', share: 2 }] }
  const brush = new TestBrush()
  assert.equal(brush.fitted({ things: ['oak', 'elm'] }, opts), null)
  assert.deepEqual(brush.fitted({ things: ['elm'] }, opts), { mix: [{ value: 'elm', share: 2 }] })
  assert.deepEqual(brush.fitted({ things: [] }, opts), { mix: [] })
})
