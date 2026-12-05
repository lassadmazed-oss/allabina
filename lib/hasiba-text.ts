import { amountWords } from '@/lib/amount-words'
import { formatMoney } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'

/** نصّ عادي للرسائل (واتساب): بلا علامات العزل والفراغ الرفيع اللي تحطّهم lib/format.ts */
export const plainText = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replace(/\u202F/g, ' ')

/** رسالة واتساب جاهزة: المشروع، المرحلة والمستوى، المجموع بالأرقام وبالحروف، والرابط — نصّ عادي */
export function hasibaWaText(t: Dict, locale: Locale, o: { project: string; stage: string; total: number; tax: 'ht' | 'ttc'; url: string }): string {
  const tax = o.tax === 'ttc' ? t.sim.taxTtc : t.sim.taxHt
  return plainText([t.hasiba.waIntro, o.project, o.stage, `${t.sim.total}: ${formatMoney(o.total, locale)} (${tax})`, amountWords(o.total, locale), o.url].join(String.fromCharCode(10)))
}
