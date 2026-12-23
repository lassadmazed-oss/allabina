import { longestMatch } from '@/lib/admin-doors'
import { fillText, formatNumber, ltr } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import { statsTexts } from '@/lib/i18n/v4/statistiques'
import { PAGE_NAMES, SIM_STEPS } from '@/lib/visits'

/** أسامي «الإحصائيات»: الرموز المحفوظة ← كلام يتقرا */

type NavLike = { href: string; label: string }

/** «/modeles/[slug]» ← «نموذج دار»؛ صفحات الإدارة بأسامي القائمة */
export function pageName(page: string, locale: Locale, nav: readonly NavLike[] = []): string {
  if (page === '/admin' || page.startsWith('/admin/')) {
    const hit = longestMatch(`/${locale}${page}`, nav)
    const admin = locale === 'fr' ? 'Administration' : 'الإدارة'
    return hit ? `${admin}${locale === 'fr' ? ' : ' : ': '}${hit.label}` : admin
  }
  return (PAGE_NAMES[page] ?? PAGE_NAMES['/autre'])[locale]
}

export function sourceName(source: string, locale: Locale): string {
  if (source.startsWith('site:')) return ltr(source.slice(5))
  return statsTexts(locale).source[source] ?? source
}

/** «TN:61» ← «صفاقس»؛ برّا تونس اسم البلاد */
export function placeName(key: string, locale: Locale, governorates: ReadonlyMap<string, string>): string {
  const x = statsTexts(locale)
  const [country, region] = key.split(':')
  if (country === 'TN') return (region && governorates.get(region)) || x.tunisia
  try {
    return new Intl.DisplayNames([locale === 'fr' ? 'fr' : 'ar'], { type: 'region' }).of(country) ?? x.unknownPlace
  } catch {
    return x.unknownPlace
  }
}

/** «2 د 5 ث» */
export function duration(seconds: number, locale: Locale): string {
  const x = statsTexts(locale)
  const s = Math.max(0, Math.round(seconds))
  if (s < 60) return `${formatNumber(s)} ${x.sec}`
  if (s < 3600) return s % 60 && s < 600 ? `${formatNumber(Math.floor(s / 60))} ${x.min} ${formatNumber(s % 60)} ${x.sec}` : `${formatNumber(Math.round(s / 60))} ${x.min}`
  const m = Math.round(s / 60)
  return `${formatNumber(Math.floor(m / 60))} ${x.hour}${m % 60 ? ` ${formatNumber(m % 60)} ${x.min}` : ''}`
}

/** «3:method» ← «طريقة البناء» */
export const simStepName = (step: string | null, locale: Locale): string => {
  const id = (step ?? '').split(':')[1] ?? ''
  return SIM_STEPS[id]?.[locale] ?? id
}

export function eventName(name: string, step: string | null, locale: Locale): string {
  const label = statsTexts(locale).event[name] ?? name
  if (name !== 'sim_step') return label
  const at = (step ?? '').split(':')[0]
  return fillText('{l} {n}{sep}{t}', { l: label, n: at, sep: locale === 'fr' ? ' : ' : ': ', t: simStepName(step, locale) })
}

const WHEN = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Tunis', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
const partsOf = (iso: string) => Object.fromEntries(WHEN.formatToParts(new Date(iso)).map((p) => [p.type, p.value]))
/** 23/12/2026 18:05، بتوقيت تونس */
export function when(iso: string): string {
  const p = partsOf(iso)
  return ltr(`${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`)
}
export function dayOf(iso: string): string {
  const p = partsOf(iso)
  return ltr(`${p.day}/${p.month}/${p.year}`)
}
export function hourOf(iso: string): string {
  const p = partsOf(iso)
  return ltr(`${p.hour}:${p.minute}`)
}
/** «2026-12-23» ← 23/12 */
export const shortDay = (day: string): string => ltr(`${day.slice(8, 10)}/${day.slice(5, 7)}`)
