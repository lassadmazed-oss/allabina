import { ar, type Dict } from './ar'
import { fr } from './fr'

/**
 * لغتان من أوّل يوم (§12.1): العربية (RTL) والفرنسية. والبنية تقبل لغة
 * ثالثة بملفّ واحد على شكل `Dict`.
 */
export const LOCALES = ['ar', 'fr'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'ar'

export const isLocale = (v: unknown): v is Locale =>
  typeof v === 'string' && (LOCALES as readonly string[]).includes(v)

export const toLocale = (v: unknown): Locale => (isLocale(v) ? v : DEFAULT_LOCALE)

export const getDict = (locale: Locale): Dict => (locale === 'fr' ? fr : ar)

export const dirOf = (locale: Locale): 'rtl' | 'ltr' => (locale === 'ar' ? 'rtl' : 'ltr')

/** الاسم بلغة الواجهة — الصفوف المرجعية تحمل name_ar و name_fr */
export const nameOf = (locale: Locale, row: { name_ar: string; name_fr: string } | null | undefined): string =>
  row ? (locale === 'fr' ? row.name_fr : row.name_ar) : '—'

export type { Dict }
