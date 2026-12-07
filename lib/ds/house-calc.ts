import { choicesToQuery, type Alu, type Door, type Flooring, type HasibaChoices, type Standing } from '@/lib/hasiba'

/**
 * «احسب داري» (أمر صاحب المشروع F، 07/12/2026: «10 ولّا 100 مرّة أسهل»، «Yes, no password»): الصفحة الأولى ← حاسبة في شاشة
 * وحدة (/commencer/maison) ← التقدير ← ورقة «ابعثلنا» (الاسم، الرقم، الولاية). نفس الحساب متاع المحاكي (runSimulation)، والـ13
 * سؤال الأخرى تحت «المزيد» (ما تنحّى حتّى شيء)، والمحاكي الكامل يقعد بكلّ شيء فيه.
 *
 * هنا الحاجات الصافية: الأنواع اللي تتحسب، الرابط من الأجوبة، ورابط «التشطيب» (المستوى يختار معاه الأرضيات والنوافذ والأبواب).
 */

/** الأنواع اللي تتحسب بالمتر (العمارة تمشي لـ«ديفي على البلان» من «مشروع آخر») */
export const CALC_TYPES = ['maison', 'villa', 'duplex'] as const

/** الطوابق في الكبسولات: أرضي، +1، +2، +3 (والأكثر من المحاكي ولّا من الرابط) */
export const CALC_FLOORS = 4

/** المساحة كيما مسطرة المحاكي */
export const CALC_AREA = { min: 40, max: 600, step: 5, start: 120 } as const

/** وقتاش يحبّ يبدا (اختياري، تحت «المزيد»): نفس مفاتيح معالج البلان (lib/ds/plan-start.ts) */
export const CALC_STARTS = ['now', 'm3', 'm6'] as const

/** الأجوبة في المتصفّح (lib/ds/wizard-memory.ts): الرجوع للحاسبة بلا رابط يلقاها كيما خلّاها */
export const CALC_MEMORY = 'alb-calc-maison'
/** خانات الورقة (الاسم، الرقم، الولاية): «ادخل» من رقم معروف وارجع، ما يضيع شيء */
export const SEND_MEMORY = 'alb-calc-send'

/** wizard.js (`link.level`): مستوى التشطيب يختار معاه الأرضيات والنوافذ والأبواب اللي تناسبو — المحاكي والحاسبة */
export const LEVEL_LINK: Record<Standing, { flooring: Flooring; alu: Alu; door: Door }> = {
  eco: { flooring: 'gres60', alu: 'alu40', door: 'std' },
  moyen: { flooring: 'gres60', alu: 'alu40', door: 'std' },
  haut: { flooring: 'marbre', alu: 'prestige', door: 'tunisien' },
}

export type CalcState = {
  type: string
  area: number
  floors: number
  /** «الحاسبة الذكية» (h_…): ما تتبعثش كي تكون مسكّرة */
  h: (HasibaChoices & { wilaya: string }) | null
  method: string
  stage: string
  /** now | m3 | m6 | '' */
  start: string
}

/** الرابط من الأجوبة: نفس الخانات اللي يقراها المحاكي والفعل (type، area، floors، stage، method، h_…) */
export function calcQuery(s: CalcState): [string, string][] {
  const out: [string, string][] = [
    ['type', s.type],
    ['area', String(s.area)],
    ['floors', String(s.floors)],
  ]
  if (s.stage) out.push(['stage', s.stage])
  if (s.method) out.push(['method', s.method])
  // كاملة (choicesToQuery)، و`h_set=1`: خانة مطفيّة = «لا»، موش الإعداد الافتراضي
  if (s.h) out.push(...choicesToQuery(s.h), ['h_set', '1'])
  if ((CALC_STARTS as readonly string[]).includes(s.start)) out.push(['debut', s.start])
  return out
}

/** «التشطيب» في التقدير: نفس الرابط بمستوى آخر، والأرضيات والنوافذ والأبواب اللي تمشي معاه */
export function levelQuery(current: [string, string][], level: Standing): [string, string][] {
  const link = LEVEL_LINK[level]
  const set: Record<string, string> = { h_std: level, h_sol: link.flooring, h_alu: link.alu, h_door: link.door }
  const out = current.filter(([k]) => !(k in set) && k !== 'edit')
  return [...out, ...Object.entries(set)]
}
