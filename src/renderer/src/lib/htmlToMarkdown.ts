import { generateJSON } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { Markdown, MarkdownManager } from '@tiptap/markdown'
import { TableKit } from '@tiptap/extension-table'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import Image from '@tiptap/extension-image'

/**
 * HTML elements, as opposed to the made-up tags SillyTavern text is full of (`<START>`, a preset's
 * `<rules>` blocks), which must be left exactly as they are.
 */
const HTML_ELEMENTS =
  'a,abbr,address,article,aside,b,big,blockquote,br,caption,center,cite,code,col,colgroup,dd,del,details,div,dl,dt,em,figcaption,figure,font,footer,h1,h2,h3,h4,h5,h6,header,hr,i,iframe,img,ins,kbd,link,main,mark,meta,nav,ol,p,picture,pre,q,s,script,section,small,source,span,strike,strong,style,sub,summary,sup,table,tbody,td,tfoot,th,thead,tr,u,ul,li,video,audio'

const EXTENSIONS = [StarterKit, Markdown, TableKit, TaskList, TaskItem, Image]
let manager: MarkdownManager | null = null

/** The editor's own Markdown reader and writer, so the result reads back the same in Seven's editors. */
function markdown(): MarkdownManager {
  manager ??= new MarkdownManager({ extensions: EXTENSIONS })
  return manager
}

/** True when the text holds real HTML elements, not only ST's own tags. */
function hasHtml(text: string): boolean {
  if (!text.includes('<')) return false
  return new DOMParser().parseFromString(text, 'text/html').querySelector(HTML_ELEMENTS) !== null
}

/**
 * Text that carries HTML (and often CSS in a `<style>` block), as Markdown: headings, lists, bold,
 * links, tables and pictures kept; styles, scripts and layout wrappers gone. Markdown already in the
 * text stays Markdown. Text with no HTML elements is returned untouched.
 */
export function htmlToMarkdown(text: string): string {
  if (!hasHtml(text)) return text
  const md = markdown()
  // Markdown in the text becomes HTML beside the HTML already there; the editor then reads it all as
  // HTML (dropping styles and scripts) and writes it back out as Markdown.
  const html = md.instance.parse(text, { async: false })
  return md.serialize(generateJSON(html, EXTENSIONS)).trim()
}
