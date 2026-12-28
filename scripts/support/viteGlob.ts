/**
 * Lets Node tests load modules that use Vite's `import.meta.glob` (the game definitions reach the
 * Storyboard node catalog), by expanding each call into imports the way Vite does at build time.
 * `query: '?raw'` globs, and `?raw` imports, give each file's text, as Vite does.
 * Import this first, then load such modules with `await import(...)`: modules a test imports
 * statically are already loaded before this registers.
 */
import fs from 'node:fs'
import path from 'node:path'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'

const GLOB = /import\.meta\.glob(?:<[^>]*>)?\(\s*(['"][^'"]+['"]|\[[^\]]*\])\s*(?:,\s*\{([^}]*)\})?\s*\)/g

/** `source` with every `import.meta.glob(pattern, opts?)` replaced by the object Vite would give. */
function expandGlobs(source: string, file: string): string {
  if (!source.includes('import.meta.glob')) return source
  const dir = path.dirname(file)
  const head: string[] = []
  let n = 0
  const body = source.replace(GLOB, (_match, patterns: string, opts = '') => {
    const pattern = [...patterns.matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1])
    const eager = /eager\s*:\s*true/.test(opts)
    const files = fs
      .globSync(pattern, { cwd: dir })
      .map((f) => f.replace(/\\/g, '/'))
      .map((f) => (f.startsWith('.') ? f : `./${f}`))
      .sort()
    const raw = /query\s*:\s*['"]\?raw['"]/.test(opts)
    const asDefault = /import\s*:\s*['"]default['"]/.test(opts)
    const entries = files.map((rel) => {
      const spec = JSON.stringify(rel)
      if (raw) {
        const text = JSON.stringify(fs.readFileSync(path.join(dir, rel), 'utf8'))
        return eager ? `${spec}: ${text}` : `${spec}: () => Promise.resolve(${text})`
      }
      if (!eager) return `${spec}: () => import(${spec})`
      const name = `__viteGlob${n++}`
      head.push(`import ${asDefault ? name : `* as ${name}`} from ${spec};`)
      return `${spec}: ${name}`
    })
    return `({ ${entries.join(', ')} })`
  })
  return `${head.join('\n')}\n${body}`
}

registerHooks({
  load(url, context, nextLoad) {
    if (url.startsWith('file:') && new URL(url).search === '?raw') {
      return { format: 'module', shortCircuit: true, source: `export default ${JSON.stringify(fs.readFileSync(fileURLToPath(url), 'utf8'))}` }
    }
    const result = nextLoad(url, context)
    if (!url.startsWith('file:') || !/\.tsx?$/.test(new URL(url).pathname) || result.source == null) return result
    const source = typeof result.source === 'string' ? result.source : Buffer.from(result.source as Uint8Array).toString('utf8')
    return { ...result, source: expandGlobs(source, fileURLToPath(url)) }
  }
})
