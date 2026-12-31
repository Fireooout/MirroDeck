import { zhCN, type TranslationDict } from './zh-CN'
import { enUS } from './en-US'
import type { LocaleCode } from '@shared/types'
import { useAppStore } from '../stores/app-store'

export const dictionaries: Record<LocaleCode, TranslationDict> = {
  'zh-CN': zhCN,
  'en-US': enUS
}

export function getDict(locale: LocaleCode): TranslationDict {
  return dictionaries[locale] ?? zhCN
}

export function formatMsg(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_match, key: string) => String(vars[key] ?? ''))
}

export function useI18n(): { t: TranslationDict; locale: LocaleCode; f: typeof formatMsg } {
  const locale = useAppStore((s) => s.settings?.locale ?? 'zh-CN')
  return { t: getDict(locale), locale, f: formatMsg }
}
