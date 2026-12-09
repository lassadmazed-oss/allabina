import { isFaster, isSameCost, type ConstructionMethod } from '@/lib/construction'
import { formatPercent } from '@/lib/format'
import { WALLS, type Walls } from '@/lib/hasiba'

/**
 * «كيفاش تتبنى؟» سؤال واحد (owner 09/12/2026: «try to mix them and make sure to put all the details, don't strip the
 * details»): طريقة البناء (construction_methods: التقليدي، البلوك −7 % على الأشغال الكبرى) ومادّة الحيوط (الحاسبة الذكية:
 * آجور ولّا بلوك) كانو سؤالين يسألو نفس الحاجة. كلّ طريقة بحيوطها، كيما يقول وصفها في القاعدة: التقليدي «بناء بالطوب
 * (الآجرّ)»، والبلوك «جدران ببلوك خرساني معياري». اختيار واحد يعطي الزوز، والحساب والرابط والتقدير يلقاو ديما زوج متّفق.
 */
export const WAY_WALLS: Readonly<Record<string, Walls>> = { traditionnel: 'briques', bloc: 'blocs' }

/** حيوط الطريقة؛ طريقة ما عندهاش حيوط معروفة: null (الحيوط تبقى كيما هي) */
export const wallsOf = (method: string): Walls | null => WAY_WALLS[method] ?? null

/** طريقة الحيوط من بين الطرق المفعّلة (نموذج جاهز يعطي الحيوط)؛ null كي طريقتها مسكّرة من الإدارة */
export const methodOfWalls = (walls: Walls, active: readonly string[]): string | null => active.find((m) => WAY_WALLS[m] === walls) ?? null

/**
 * الحيوط كي الرابط ما فيهومش (رابط قديم، مطلب ولّا تقدير تسجّل قبل السؤال الواحد): حيوط الطريقة، موش «الحيوط الأولى»
 * المسجّلة في الإدارة (manager 09/12/2026). حيوط مكتوبة وصحيحة تقعد كيما هي؛ طريقة ما عندهاش حيوط ← المسجّلة.
 */
export const wallsFor = (given: unknown, method: string | null | undefined, stored: Walls): Walls =>
  (WALLS as readonly unknown[]).includes(given) ? (given as Walls) : ((method ? wallsOf(method) : null) ?? stored)

/**
 * شارة البطاقة كيما في المحاكي (08/12/2026): «الأشغال الكبرى أقلّ بنسبة 7 % · أسرع»، ولّا «نفس الكلفة · أسرع» كي النسبة
 * صفر — ما نخترعوش ربح وقت؛ التقليدي (المرجع) بلا شارة. الكلمات من t.build.
 */
export const wayBadge = (
  m: Pick<ConstructionMethod, 'code' | 'discount_rate' | 'duration_gain_rate' | 'time_note_ar' | 'time_note_fr'>,
  words: { cheaper: string; faster: string; sameCost: string }
): string | null =>
  m.discount_rate > 0
    ? `${words.cheaper} ${formatPercent(m.discount_rate)}${isFaster(m) ? ` · ${words.faster}` : ''}`
    : isSameCost(m)
      ? isFaster(m)
        ? `${words.sameCost} · ${words.faster}`
        : words.sameCost
      : null

/** الأجوبة بزوج متّفق: الحيوط تتبع الطريقة (حتّى قبل ما يجاوب: الطريقة العادية وحيوطها) */
export const paired = <S extends { method: string; walls: Walls }>(s: S): S => {
  const w = wallsOf(s.method)
  return w && w !== s.walls ? { ...s, walls: w } : s
}
