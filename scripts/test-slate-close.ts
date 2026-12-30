import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import type { Transport } from '../src/shared/transport'
import type { WidgetContent } from '../src/shared/types'

const calls: string[] = []

const engineStub = async (method: string, params: Partial<WidgetContent> & { kind?: string }): Promise<unknown> => {
  if (!method.startsWith('widgets.') && !method.startsWith('dashboards.')) return null
  calls.push(method)
  if (method === 'widgets.make') return { title: 'Text', source: { kind: params.kind, pageId: 'p1' }, view: 'text', options: {} }
  return { title: params.title, source: params.source, view: params.view ?? 'tool', options: params.options ?? {} }
}
const kept = new Map<string, string>()
const localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }
Object.assign(globalThis, { window: { localStorage } })

const { registerTransport, startTransport } = await import('../src/renderer/src/lib/transport')
registerTransport(() => ({ engine: engineStub, main: async () => null, on: () => () => undefined, allows: () => true, capabilities: {} }) as unknown as Transport)
startTransport()

const { useDashboards } = await import('../src/renderer/src/store/dashboards')
const { useScreenSlates } = await import('../src/renderer/src/store/screenSlates')
const { keepNewOnTop, keepSourceOnTop } = await import('../src/renderer/src/components/shell/slateLauncher/keepOnTop')
const { ownWidget, saveInSlate } = await import('../src/renderer/src/components/shell/slates/slateWidget')

const slates = () => useScreenSlates.getState().slates

beforeEach(() => {
  calls.length = 0
  useDashboards.setState({ list: [], activeId: null })
  useScreenSlates.setState({ slates: [], fronts: {} })
})

test('a widget kept on top is held by its slate and touches no dashboard', async () => {
  await keepNewOnTop('page')
  await keepSourceOnTop({ kind: 'tool', tool: 'clock' }, 'Clock')
  assert.deepEqual(slates().map((s) => s.title), ['Text', 'Clock'])
  assert.deepEqual(ownWidget(slates()[1].body)?.source, { kind: 'tool', tool: 'clock' })
  assert.deepEqual(calls, ['widgets.make', 'widgets.check'])
  assert.deepEqual(useDashboards.getState().list, [])
})

test('closing a slate removes it and its widget; folding or putting away keeps both', async () => {
  await keepNewOnTop('page')
  const { id } = slates()[0]
  useScreenSlates.getState().place(id, { expanded: false })
  useScreenSlates.getState().toggle(id)
  assert.equal(slates().length, 1)
  assert.ok(ownWidget(slates()[0].body))
  useScreenSlates.getState().close(id)
  assert.deepEqual(slates(), [])
})

test('changes to a slate widget are saved in the slate', async () => {
  await keepSourceOnTop({ kind: 'tool', tool: 'clock' }, 'Clock')
  const { id } = slates()[0]
  await saveInSlate(id)({ title: 'Kitchen clock' })
  assert.equal(slates()[0].title, 'Kitchen clock')
  assert.deepEqual(ownWidget(slates()[0].body)?.source, { kind: 'tool', tool: 'clock' })
})

test('laying slates out side by side fills the room without overlap and leaves put-away ones alone', () => {
  const { add, toggle, tile } = useScreenSlates.getState()
  const ids = ['A', 'B', 'C', 'Away'].map((title) => add({ kind: 'chat', sessionId: null }, title))
  toggle(ids[3])
  const away = slates()[3]
  tile({ x: 0, y: 40, w: 1600, h: 900 })
  const open = slates().slice(0, 3)
  for (const a of open) {
    assert.ok(a.x >= 0 && a.y >= 40 && a.x + a.w <= 1600 && a.y + a.h <= 940)
    for (const b of open) if (a !== b) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y)
  }
  assert.deepEqual(slates()[3], away)
})

test('all slates can be put away and brought back at once', () => {
  const { add, showAll } = useScreenSlates.getState()
  add({ kind: 'chat', sessionId: null }, 'A')
  add({ kind: 'chat', sessionId: null }, 'B')
  showAll(false)
  assert.deepEqual(slates().map((s) => s.open), [false, false])
  showAll(true)
  assert.deepEqual(slates().map((s) => s.open), [true, true])
})

test('a save that lands after the slate closed brings nothing back', async () => {
  await keepNewOnTop('page')
  const { id } = slates()[0]
  const saving = saveInSlate(id)({ title: 'Late' })
  useScreenSlates.getState().close(id)
  await saving
  assert.deepEqual(slates(), [])
})
