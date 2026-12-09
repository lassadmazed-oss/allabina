import { HASIBA_KEYS, TOGGLES, computeHasiba, type HasibaChoices, type HasibaParams, type HasibaResult } from '@/lib/hasiba'
import { AREA_MAX, AREA_MIN, type HousingType, type Stage } from '@/lib/simulator'

/**
 * حساب المحاكي في 7 خطوات (components/ds/wizard/SimWizard.tsx) خارج الواجهة، باش يتجرّب (tests/sim-steps.test.ts):
 * الرقم الحيني والرابط اللي يبعثو «شوف التقدير المفصّل» للخادم (lib/simulator-data.ts يعاود يحسب منو).
 * نفس الأجوبة ← نفس الرابط ← نفس الرقم في الجنب وفي «التقدير المفصّل».
 */

export type SimHasibaState = HasibaChoices & { type: HousingType; wilaya: string; area: number; floors: number; method: string; stage: Stage }

/** الدوبلكس طابقين على الأقلّ (كيف الخادم) */
export const simFloors = (s: { type: HousingType; floors: number }): number => (s.type === 'duplex' ? Math.max(2, s.floors) : s.floors)

/** الرقم الحيني: المساحة بحدود القاعدة، والطوابق كيف الخادم */
export const simLive = (s: SimHasibaState, params: HasibaParams, vatRate: number, methodDiscount = 0): HasibaResult =>
  computeHasiba({ ...s, floors: simFloors(s), area: Math.min(Math.max(s.area, AREA_MIN), AREA_MAX) }, params, vatRate, methodDiscount)

/** الرابط: نفس المفاتيح بنفس الترتيب متاع المحاكي القبلي (`h_set=1`: الإضافات اللي موش معلّمة = لا) */
export function simHasibaQuery(s: SimHasibaState): URLSearchParams {
  const q = new URLSearchParams({ kind: 'construction' })
  q.set('type', s.type)
  q.set('area', String(s.area))
  q.set('floors', String(simFloors(s)))
  if (s.method) q.set('method', s.method)
  q.set('stage', s.stage)
  q.set(HASIBA_KEYS.set, '1')
  if (s.wilaya) q.set(HASIBA_KEYS.wilaya, s.wilaya)
  q.set(HASIBA_KEYS.walls, s.walls)
  q.set(HASIBA_KEYS.foundation, s.foundation)
  q.set(HASIBA_KEYS.sanitary, s.sanitary)
  q.set(HASIBA_KEYS.standing, s.standing)
  q.set(HASIBA_KEYS.flooring, s.flooring)
  q.set(HASIBA_KEYS.alu, s.alu)
  q.set(HASIBA_KEYS.door, s.door)
  for (const tg of TOGGLES) q.set(HASIBA_KEYS[tg], s[tg] ? '1' : '0')
  return q
}
