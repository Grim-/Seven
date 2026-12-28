import test from 'node:test'
import assert from 'node:assert/strict'
import { useThemeStudioHud } from '../src/renderer/src/store/themeStudioHud'

test('useThemeStudioHud opens, toggles single-concern slates, selects surfaces, and closes cleanly', () => {
  const s = useThemeStudioHud.getState()
  s.openHud('custom-1')
  assert.equal(useThemeStudioHud.getState().open, true)
  assert.equal(useThemeStudioHud.getState().themeId, 'custom-1')
  assert.deepEqual(useThemeStudioHud.getState().openSlates, ['element'])

  useThemeStudioHud.getState().toggleSlate('colours')
  assert.ok(useThemeStudioHud.getState().openSlates.includes('colours'))
  assert.equal(useThemeStudioHud.getState().zOrder.at(-1), 'colours')

  useThemeStudioHud.getState().openFrameFor('surface')
  assert.equal(useThemeStudioHud.getState().frameScope, 'surface')
  assert.ok(useThemeStudioHud.getState().openSlates.includes('frame'))

  useThemeStudioHud.getState().closeSlate('element')
  assert.ok(!useThemeStudioHud.getState().openSlates.includes('element'))

  useThemeStudioHud.getState().toggleInspect(true)
  assert.equal(useThemeStudioHud.getState().inspectMode, true)
  useThemeStudioHud.getState().selectSurface('chat-sidebar', true)
  assert.equal(useThemeStudioHud.getState().inspectMode, false)
  assert.equal(useThemeStudioHud.getState().selectedSurface, 'chat-sidebar')
  assert.ok(useThemeStudioHud.getState().openSlates.includes('element'))
  assert.equal(useThemeStudioHud.getState().zOrder.at(-1), 'element')

  useThemeStudioHud.getState().closeHud()
  assert.equal(useThemeStudioHud.getState().open, false)
  assert.equal(useThemeStudioHud.getState().inspectMode, false)
})
