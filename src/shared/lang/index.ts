import en from './en.json'

export type LangKey = keyof typeof en
export type LangVars = Record<string, string | number>
export type LangTable = Record<string, string>

const DEFAULT_LOCALE = 'en'
const locales = new Map<string, LangTable>([[DEFAULT_LOCALE, { ...en }]])
let activeLocale = DEFAULT_LOCALE

function interpolate(template: string, vars?: LangVars): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match
  )
}

function lookup(key: string): string {
  return locales.get(activeLocale)?.[key] ?? locales.get(DEFAULT_LOCALE)?.[key] ?? key
}

export function t(key: LangKey, vars?: LangVars): string {
  return interpolate(lookup(key), vars)
}

export function tDynamic(key: string, vars?: LangVars): string {
  return interpolate(lookup(key), vars)
}

export function registerLang(locale: string, entries: LangTable): void {
  const existing = locales.get(locale)
  locales.set(locale, existing ? { ...existing, ...entries } : { ...entries })
}

export function setLocale(locale: string): void {
  activeLocale = locale
}

export function getLocale(): string {
  return activeLocale
}

export function availableLocales(): string[] {
  return [...locales.keys()]
}

export function hasLangKey(key: string): boolean {
  return (
    Object.prototype.hasOwnProperty.call(locales.get(activeLocale) ?? {}, key) ||
    Object.prototype.hasOwnProperty.call(locales.get(DEFAULT_LOCALE) ?? {}, key)
  )
}
