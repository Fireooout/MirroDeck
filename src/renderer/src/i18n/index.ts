import { zhCN, type TranslationDict } from './zh-CN'
import { enUS } from './en-US'
import type { LocaleCode, ResolvedLocale } from '@shared/types'
import { resolveLocale } from '@shared/presets'
import { useAppStore } from '../stores/app-store'

export const dictionaries: Record<ResolvedLocale, TranslationDict> = {
  'zh-CN': zhCN,
  'en-US': enUS
}

export function getDict(locale: LocaleCode | undefined): TranslationDict {
  const sys = typeof navigator !== 'undefined' ? navigator.language : 'zh-CN'
  const resolved = resolveLocale(locale, sys)
  return dictionaries[resolved] ?? zhCN
}

export function formatMsg(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_match, key: string) => String(vars[key] ?? ''))
}

export function useI18n(): { t: TranslationDict; locale: ResolvedLocale; f: typeof formatMsg } {
  const settingLocale = useAppStore((s) => s.settings?.locale ?? 'system')
  const sys = typeof navigator !== 'undefined' ? navigator.language : 'zh-CN'
  const locale = resolveLocale(settingLocale, sys)
  return { t: dictionaries[locale] ?? zhCN, locale, f: formatMsg }
}
