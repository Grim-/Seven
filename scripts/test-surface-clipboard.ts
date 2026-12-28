import test from 'node:test'
import assert from 'node:assert/strict'
import type { LookFrame, SurfaceStyle } from '@shared/themeLook'
import '@shared/themeLook'
import { effectiveSurfaceStyle, hasSurfaceBucket, mergeSurfaceBucket } from '../src/renderer/src/components/themes/editor/surfaceClipboard'

// Minimal CSSStyleDeclaration shim for Node unit tests of surfaceCss/surfaceClipboard
if (typeof globalThis.document === 'undefined') {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => {
      const map = new Map<string, string>()
      const style = {
        get length() {
          return map.size
        },
        item: (i: number) => [...map.keys()][i] ?? '',
        getPropertyValue: (k: string) => map.get(k) ?? '',
        setProperty: (k: string, v: string) => map.set(k, v),
        removeProperty: (k: string) => {
          map.delete(k)
          return ''
        }
      }
      return { style }
    }
  }
}

test('mergeSurfaceBucket copies frame, spacing, decors, or frameAndSpacing without clobbering unrelated styles', () => {
  const source: SurfaceStyle = {
    'border-image-source': 'url("asset:frame1")',
    'border-image-slice': '40 40 40 40',
    'border-image-width': '16px 16px 16px 16px',
    'padding-top': '12px',
    'padding-right': '12px',
    'padding-bottom': '12px',
    'padding-left': '12px',
    opacity: '0.9',
    '&::before': { content: '""', width: '20px' }
  }
  const target: SurfaceStyle = {
    'background-color': '#112233',
    'margin-top': '4px'
  }

  assert.equal(hasSurfaceBucket(source, 'frame'), true)
  assert.equal(hasSurfaceBucket(source, 'spacing'), true)
  assert.equal(hasSurfaceBucket(source, 'decors'), true)
  assert.equal(hasSurfaceBucket(target, 'frame'), false)

  const frameOnly = mergeSurfaceBucket(target, source, 'frame')
  assert.equal(frameOnly['border-image-source'], 'url("asset:frame1")')
  assert.equal(frameOnly['background-color'], '#112233')
  assert.equal(frameOnly['padding-top'], undefined)
  assert.equal(frameOnly['&::before'], undefined)

  const frameAndSpacing = mergeSurfaceBucket(target, source, 'frameAndSpacing')
  assert.equal(frameAndSpacing['border-image-source'], 'url("asset:frame1")')
  assert.equal(frameAndSpacing['padding-top'], '12px')
  assert.equal(frameAndSpacing['background-color'], '#112233')
  assert.equal(frameAndSpacing['opacity'], undefined)

  const decors = mergeSurfaceBucket(target, source, 'decors')
  assert.deepEqual(decors['&::before'], source['&::before'])
  assert.equal(decors['background-color'], '#112233')
})

test('effectiveSurfaceStyle materializes global panel frame for usesFrame surfaces so it can be copied to Slates or any other surface', () => {
  const globalFrame: LookFrame = {
    image: 'a_frame123',
    slice: [176, 176, 176, 176],
    width: [20, 20, 20, 20],
    outset: [0, 0, 0, 0]
  }
  const panelEffective = effectiveSurfaceStyle('panel', {}, globalFrame)
  assert.equal(hasSurfaceBucket(panelEffective, 'frame'), true)
  assert.equal(panelEffective['border-image-source'], 'url(a_frame123)')
  assert.equal(panelEffective['border-image-slice'], '176 176 176 176')
  assert.equal(panelEffective['border-image-width'], '20px 20px 20px 20px')

  // Paste onto Slate preserves Slate's own padding while applying the copied frame
  const slateBefore: SurfaceStyle = { 'padding-top': '8px' }
  const slateAfter = mergeSurfaceBucket(slateBefore, panelEffective, 'frame')
  assert.equal(slateAfter['border-image-source'], 'url(a_frame123)')
  assert.equal(slateAfter['padding-top'], '8px')

  // Non-usesFrame surface (like slate) does NOT inherit globalFrame unless pasted
  const plainSlate = effectiveSurfaceStyle('slate', {}, globalFrame)
  assert.equal(hasSurfaceBucket(plainSlate, 'frame'), false)
})
