import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { splitAsideSegments } from '../src/renderer/src/components/chat/asideParse'

describe('splitAsideSegments', () => {
  it('returns plain text untouched when no aside tag is present', () => {
    const input = 'Hello *world* and **friends**.'
    assert.deepEqual(splitAsideSegments(input), [{ kind: 'text', text: input }])
  })

  it('extracts a single-line aside block surrounded by text', () => {
    const input = 'Before.\n\n<aside> The connection feels stable. </aside>\n\nAfter.'
    assert.deepEqual(splitAsideSegments(input), [
      { kind: 'text', text: 'Before.\n\n' },
      { kind: 'aside', text: 'The connection feels stable.' },
      { kind: 'text', text: '\n\nAfter.' }
    ])
  })

  it('handles multiline, case-insensitive, and attributed aside tags', () => {
    const input = '<ASIDE class="note">\nLine one.\n\nLine two.\n</ASIDE>'
    assert.deepEqual(splitAsideSegments(input), [{ kind: 'aside', text: 'Line one.\n\nLine two.' }])
  })

  it('handles unclosed streaming aside tags without leaking raw tags', () => {
    const input = 'Main reply.\n<aside>Thinking out loud...'
    assert.deepEqual(splitAsideSegments(input), [
      { kind: 'text', text: 'Main reply.\n' },
      { kind: 'aside', text: 'Thinking out loud...' }
    ])
  })

  it('ignores aside tags inside fenced code blocks and inline code spans', () => {
    const input = 'Use `<aside>note</aside>` in HTML:\n```html\n<aside>Example</aside>\n```\n<aside>Real aside</aside>'
    assert.deepEqual(splitAsideSegments(input), [
      { kind: 'text', text: 'Use `<aside>note</aside>` in HTML:\n```html\n<aside>Example</aside>\n```\n' },
      { kind: 'aside', text: 'Real aside' }
    ])
  })

  it('preserves text without duplicating or hiding on stray closing tags and multiple asides', () => {
    assert.deepEqual(splitAsideSegments('Just a stray </aside> tag.'), [
      { kind: 'text', text: 'Just a stray </aside> tag.' }
    ])
    assert.deepEqual(splitAsideSegments('A <aside>one</aside> B <aside>two</aside> C'), [
      { kind: 'text', text: 'A ' },
      { kind: 'aside', text: 'one' },
      { kind: 'text', text: ' B ' },
      { kind: 'aside', text: 'two' },
      { kind: 'text', text: ' C' }
    ])
  })
})
