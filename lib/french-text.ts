import type { Locale } from '@/lib/i18n'
import type { Metadata } from 'next'
import { SITE_URL } from '@/lib/seo'

/**
 * النصوص بالفرنسية (04/12/2026، «ابدا نشرة الفرنسية»، المشكل 2 في أوديت 04/12).
 *
 * نصّ الشريك (اسم القطعة ووصفها، اسم الشركة وسطرها وتقديمها) يتكتب مرّة بلغة صاحبو، وبجنبو خانة
 * فرنسية اختيارية (`name_fr`، `company_name_fr`…). الصفحة الفرنسية تاخذ الفرنسية كي تكون موجودة،
 * وإلّا ترجع للنصّ الأصلي — ما تبقاش فارغة.
 *
 * Google: صفحة فرنسية تعرض نصّاً عربياً ما تتفهرسش (noindex) وما تدخلش للـ sitemap، باش ما يشوفهاش
 * نسخة ثانية من الصفحة العربية. كي يتكتب النصّ بالفرنسية ترجع وحدها.
 */

/** حروف عربية (الأساسية، الملحق، الأشكال): حرف واحد يكفي باش نقولو النصّ موش فرنسي */
const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/

export const hasArabic = (text: string | null | undefined): boolean => !!text && ARABIC.test(text)

/** الخانات اللي عندها نسخة فرنسية في القاعدة */
export const FRENCH_FIELDS = {
  article: ['name', 'description', 'company_name'],
  partner: ['company_name', 'tagline', 'presentation'],
} as const

type WithFrench<K extends string> = { [P in `${K}_fr`]?: string | null }

/**
 * نسخة السطر للّغة: على الصفحة الفرنسية كلّ خانة `x_fr` معبّية تاخذ بلاصة `x`.
 * على العربية السطر يرجع كيف ما هو.
 */
export function inLocale<K extends string, T extends Record<K, string | null> & WithFrench<K>>(locale: Locale, row: T, fields: readonly K[]): T {
  if (locale !== 'fr') return row
  let out: T | null = null
  for (const field of fields) {
    const french = row[`${field}_fr` as keyof T] as unknown
    if (typeof french !== 'string' || french.trim() === '') continue
    out ??= { ...row }
    ;(out as Record<string, unknown>)[field] = french
  }
  return out ?? row
}

export const articleIn = <T extends Record<'name' | 'description' | 'company_name', string | null> & WithFrench<'name' | 'description' | 'company_name'>>(locale: Locale, row: T): T =>
  inLocale(locale, row, FRENCH_FIELDS.article)

export const partnerIn = <T extends Record<'company_name' | 'tagline' | 'presentation', string | null> & WithFrench<'company_name' | 'tagline' | 'presentation'>>(locale: Locale, row: T): T =>
  inLocale(locale, row, FRENCH_FIELDS.partner)

/**
 * الصفحة الفرنسية «حاضرة» كي ما تعرضش حتّى حرف عربي في نصوصها الأساسية (بعد `inLocale`).
 * الصفحة العربية ديما حاضرة.
 */
export const frenchReady = (...texts: (string | null | undefined)[]): boolean => texts.every((text) => !hasArabic(text))

type ArticleTexts = Record<'name' | 'description' | 'company_name', string | null> & WithFrench<'name' | 'description' | 'company_name'>
type PartnerTexts = Record<'company_name' | 'tagline' | 'presentation', string | null> & WithFrench<'company_name' | 'tagline' | 'presentation'>

/** صفحة القطعة بالفرنسية: اسمها، وصفها، واسم الشركة اللي تعرضها */
export function articleReadyInFrench(article: ArticleTexts): boolean {
  const fr = articleIn('fr', article)
  return frenchReady(fr.name, fr.description, fr.company_name)
}

/** صفحة الشريك بالفرنسية: اسمه، سطره وتقديمه */
export function partnerReadyInFrench(partner: PartnerTexts): boolean {
  const fr = partnerIn('fr', partner)
  return frenchReady(fr.company_name, fr.tagline, fr.presentation)
}

/**
 * ما تزيدو صفحة التفاصيل على بياناتها (title، description…) كي نسختها الفرنسية مازالت بالعربي:
 * - الصفحة الفرنسية: noindex (والروابط تتتبّع).
 * - الصفحة العربية: canonical لروحها وhreflang بلا fr — ما تدلّش Google على نسخة ما يفهرسهاش.
 * حاضرة = لا شيء يتبدّل. `path` بلا لغة: «/choix/art-00012».
 */
export function frenchMeta(locale: Locale, path: string, ready: boolean): Metadata {
  if (ready) return {}
  if (locale === 'fr') return { robots: { index: false, follow: true } }
  const arabic = `${SITE_URL}/ar${path}`
  return { alternates: { canonical: arabic, languages: { ar: arabic, 'x-default': arabic } } }
}

/** كلمات الشريك (tags) ما عندهاش نسخة فرنسية: على الفرنسية تبان الفرنسية منها برك */
export const tagsIn = (locale: Locale, tags: readonly string[]): string[] => (locale === 'fr' ? tags.filter((tag) => !hasArabic(tag)) : [...tags])

/** نصّنا نحن بلغتين (جدول البلوك…): الفرنسية كي تكون موجودة، وإلّا العربية */
export const textIn = (locale: Locale, ar: string, fr: string | null | undefined): string => (locale === 'fr' && fr?.trim() ? fr : ar)

/**
 * اسم الشركة وجملتها وتقديمها بالفرنسية من نموذج (واجهة الشريك، أو بطاقة المزوّد في الإدارة).
 * نموذج ما فيهوش الخانات = لا شيء يتبدّل.
 */
export function partnerFrenchFrom(form: FormData): { company_name_fr: string | null; tagline_fr: string | null; presentation_fr: string | null } | Record<string, never> {
  if (!form.has('company_name_fr')) return {}
  return {
    company_name_fr: frenchField(form, 'company_name_fr', 160),
    tagline_fr: frenchField(form, 'tagline_fr', 160),
    presentation_fr: frenchField(form, 'presentation_fr', 1500),
  }
}

/** خانة فرنسية من نموذج: فارغة = null، ومقصوصة على حدّها */
export function frenchField(form: FormData, name: string, max: number): string | null {
  const value = String(form.get(name) ?? '').trim()
  return value.length >= 2 ? value.slice(0, max) : null
}
