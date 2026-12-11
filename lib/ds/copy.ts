import { amountWords } from '@/lib/amount-words'
import type { Locale } from '@/lib/i18n'

/**
 * إعادة التصميم الكاملة، الدفعة 3 (07/12/2026، «الفهم»: الطرق، المراحل، الأسوام، «لبنة بلبنة»، التمويل). صاحب المشروع:
 * «استعمل كلّ تصميم عملتو كيما هو … وزيد كان الناقص، والباكاند يتربط نظيف».
 *
 * التصميم كتب نصوص القاعدة بالدارجة (عناوين المراحل، شرحها، نصايحها…). القاعدة والإدارة يقعدو هوما المرجع: كي النصّ
 * في القاعدة مازال هو الأصل (اللي جا مع البرنامج)، يبان كلام التصميم؛ كي الإدارة تبدّلو، يبان كلامها هي. هكّا الصفحة
 * هي التصميم بالحرف اليوم، وما يضيع حتّى تبديل من /admin.
 */
export const designOr = (db: string | null | undefined, original: string, design: string): string => (!db || db.trim() === original.trim() ? design : db)

/** «من … إلى …» بالحروف تحت مدى مبالغ («5 400 – 7 200 د.ت»)؛ مبلغ واحد كي الطرفين كيف كيف */
export function rangeWords(lo: number, hi: number, locale: Locale): string {
  const a = Math.round(lo * 1000) / 1000
  const b = Math.round(hi * 1000) / 1000
  if (a === b) return amountWords(a, locale)
  // بعد «من» و«إلى» العدد مجرور: «من اثنين وثلاثين ديناراً إلى خمسين ديناراً» (11/12/2026)
  const w = (v: number) => amountWords(v, locale, { afterPreposition: true })
  return locale === 'fr' ? `de ${w(a)} à ${w(b)}` : `من ${w(a)} إلى ${w(b)}`
}

/**
 * 24 000 كيما في التصميم: فراغ بين الآلاف (main.js والصفحات يكتبو بنفس الطريقة). الفراغ هو U+00A0 (نفس العرض): الفراغ
 * العادي في سطر عربي يقلب الرقم («13 800» يولّي «800 13» في كرطابة اللبنة 08، 07/12/2026)، أمّا U+00A0 يقعد داخل الرقم.
 */
export const nb = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')

/** «109 210,084» كيما في التصميم (methodes.html): دنانير وملّيمات، فراغ بين الآلاف، بلا علامات العزل متاع formatMoney */
export function nb3(n: number): string {
  const [int, frac] = (Math.round(n * 1000) / 1000).toFixed(3).split('.')
  return `${nb(Number(int))},${frac}`
}
