/** A value written a piece at a time when a `JsonWriter` comes to it, so it is never held whole. */
export class StreamedJson {
  constructor(readonly write: (out: JsonWriter) => void) {}
}

/** The most text a writer gathers before handing it on. */
const FLUSH_AT = 1 << 16

/**
 * Writes JSON exactly as `JSON.stringify` (no spacing) writes it, a piece at a time to `sink`, writing each
 * `StreamedJson` it meets by asking it. Nothing it writes is held whole: text goes on as it gathers.
 */
export class JsonWriter {
  private gathered = ''

  constructor(private readonly sink: (text: string) => void) {}

  /** Writes raw JSON text (only what is already valid JSON in its place). */
  text(text: string): void {
    this.gathered += text
    if (this.gathered.length >= FLUSH_AT) this.flush()
  }

  /** Writes a value, as `JSON.stringify` writes one at the top: `null` for one it would leave out. */
  value(v: unknown): void {
    if (!this.item(v, '')) this.text('null')
  }

  /** Writes an object of these entries, in order, leaving out values `JSON.stringify` leaves out. */
  object(entries: Iterable<readonly [string, unknown]>): void {
    this.text('{')
    let first = true
    for (const [key, raw] of entries) {
      const v = resolved(raw, key)
      if (skipped(v)) continue
      this.text((first ? '' : ',') + JSON.stringify(key) + ':')
      first = false
      this.item(v, key)
    }
    this.text('}')
  }

  /** Hands on everything gathered. */
  flush(): void {
    if (this.gathered) this.sink(this.gathered)
    this.gathered = ''
  }

  /** Writes `v` (in place `key`); false when `JSON.stringify` would leave it out, writing nothing. */
  private item(raw: unknown, key: string): boolean {
    const v = resolved(raw, key)
    if (skipped(v)) return false
    if (v instanceof StreamedJson) v.write(this)
    else if (v === null || typeof v !== 'object') this.text(JSON.stringify(v))
    else if (Array.isArray(v)) {
      this.text('[')
      v.forEach((x, i) => {
        if (i) this.text(',')
        if (!this.item(x, String(i))) this.text('null')
      })
      this.text(']')
    } else this.object(Object.keys(v).map((k) => [k, (v as Record<string, unknown>)[k]] as const))
    return true
  }
}

/** A value as `JSON.stringify` takes it: its `toJSON` asked, boxed numbers, strings and booleans unboxed. */
function resolved(v: unknown, key: string): unknown {
  const own = v !== null && typeof v === 'object' && !(v instanceof StreamedJson) && typeof (v as { toJSON?: unknown }).toJSON === 'function' ? (v as { toJSON: (key: string) => unknown }).toJSON(key) : v
  return own instanceof Number || own instanceof String || own instanceof Boolean ? own.valueOf() : own
}

/** Whether `JSON.stringify` leaves a value out of an object (and writes `null` for it in a list). */
const skipped = (v: unknown) => v === undefined || typeof v === 'function' || typeof v === 'symbol'

/** Writes `value` as JSON to `sink`, a piece at a time. */
export function writeJson(value: unknown, sink: (text: string) => void): void {
  const out = new JsonWriter(sink)
  out.value(value)
  out.flush()
}

/** An object of entries made one at a time when written (`valueOf` gives undefined to leave a key out). */
export function streamedObject(keys: Iterable<string>, valueOf: (key: string) => unknown): StreamedJson {
  return new StreamedJson((out) => out.object(entriesOf(keys, valueOf)))
}

function* entriesOf(keys: Iterable<string>, valueOf: (key: string) => unknown): Iterable<readonly [string, unknown]> {
  for (const key of keys) yield [key, valueOf(key)]
}
