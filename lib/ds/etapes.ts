import { nb } from '@/lib/ds/copy'

/**
 * «مراحل البناء» (etapes.js متاع التصميم): الحساب اللي يتقسم بين الخادم (أوّل رسمة، 180 000) والمتصفّح (كي يتحرّك المبلغ)
 * — نفس الأرقام ونفس الكتيبة في الزوز. ملفّ صغير ونقي: يدخل للمتصفّح بلا إعداد الحاسبة.
 */
export const ET_W = 4.33 // جمعات في الشهر
export const ET_MIN = 40000
export const ET_MAX = 1000000
export const ET_BUDGET = 180000
export const ET_PRESETS = [120000, 180000, 250000, 400000] as const
export const ET_KEY = 'alb-etapes-budget'

/** مرحلة كيما PH في etapes.js: نصيبها من الميزانية (%)، ومدّتها بالأشهر وكلامها (بالزربة، العادة، على مهلك) */
export type EtPh = { lo: number; hi: number; d: [number, number, number]; t: [string, string, string] }

/** المبالغ مدوّرة كيما التصميم: للمية فوق 10 000، للعشرة تحتها */
export const etRound = (v: number): number => (v >= 10000 ? Math.round(v / 100) * 100 : Math.round(v / 10) * 10)

/** «3 600» ولا «5 400 – 7 200» */
export const etSays = (lo: number, hi: number, one: boolean): string => (one ? nb(etRound(lo)) : `${nb(etRound(lo))} – ${nb(etRound(hi))}`)

/** المجموع في «قدّاش تاخو الخدمة؟»: «قرابة 12 شهر» */
export const etTotal = (m: number, fr: boolean): string => (fr ? `environ ${m} mois` : m === 1 ? 'قرابة شهر' : m === 2 ? 'قرابة شهرين' : `قرابة ${m} ${m <= 10 ? 'أشهر' : 'شهر'}`)
