/**
 * «كي نحبّ نرجع … ما يرجّعنيش وين كنت» — صاحب المشروع، 05/12/2026: في «ابعثلنا»، قال المدينة و«ما عنديش
 * معماري»، ثمّ «شوف المعماريين وخدمتهم»؛ كي رجع لقى النموذج فارغ ولّا خرج منو بالكلّ.
 *
 * الحساب هنا (بلا متصفّح، يُختبر وحده)؛ components/KeepAnswers.tsx يقرا ويكتب في `sessionStorage`.
 * الأجوبة تتحفظ في التبويب وحده (تتمحى بغلقه)، لكلّ نموذج في كلّ شاشة، وما تخرج من الجهاز.
 *
 * القاعدة: جوابو يرجع كيف ما خلّاه، كان كان الخادم ما بدّلش اللي يعرضو في الخانة من بعد. مثلاً اختار
 * معماري من صفحتو («اختارو معماري مشروعي»): الخانة تجي من الخادم بالمعماري، وهذاك يغلب جوابو القديم.
 */

/** جواب كلّ خانة باسمها: النصّ، ولّا القيم المختارة (راديو، قائمة، مربّعات) */
export type Answers = Record<string, string[]>

export type Kept = {
  /** أجوبتو كيف خلّاها */
  values: Answers
  /** اللي كان الخادم يعرضو في الخانات وقت كتبها */
  defaults: Answers
  /** ضغط «ابعث»: النموذج مشى. يرجع كان كان الخادم رجّعو بغلطة (`err`) */
  sent: boolean
}

/** خانات ما تتحفظش: كلمة السرّ، الملفّات، المخفيّة (الخادم يكتبها)، والأزرار */
export const SKIPPED_TYPES = ['password', 'file', 'hidden', 'submit', 'button', 'reset', 'image']

export const KEEP_PREFIX = 'labina-answers:'

/** مفتاح النموذج في التبويب: اسمو + الشاشة (`screenOf`، بلا لغة ولا رسالة «تمّ / خطأ») */
export const keepKey = (formId: string, screen: string) => `${KEEP_PREFIX}${formId}:${screen}`

const same = (a: string[] | undefined, b: string[] | undefined) => JSON.stringify(a ?? []) === JSON.stringify(b ?? [])

/**
 * شنوّة يرجع للنموذج: كلّ جواب محفوظ، إلّا الخانات اللي الخادم بدّل اللي يعرضو فيها من بعد
 * (`defaults` توّا ≠ `defaults` وقت الحفظ) — هذيكة يغلب فيها الخادم.
 */
export function restorable(kept: Kept, defaultsNow: Answers): Answers {
  const out: Answers = {}
  for (const [name, value] of Object.entries(kept.values)) {
    if (same(kept.defaults[name], defaultsNow[name])) out[name] = value
  }
  return out
}

/**
 * بعد ما يرجع للنموذج، المحفوظ يتجدّد: أجوبتو اللي رجعت، وغيرها كيف ما عرضها الخادم توّا، والخادم توّا هو
 * المرجع. وإلّا: اختار معماري (الخادم بدّل)، ثمّ رجع اختار اللي قبلو — المرجع القديم يشبه من جديد ويرجّع
 * جوابو القديم في بلاصة اختيارو.
 */
export function resync(kept: Kept, defaultsNow: Answers): Kept {
  return { values: { ...defaultsNow, ...restorable(kept, defaultsNow) }, defaults: defaultsNow, sent: false }
}

/** يرجع ولّا لا: ما بعثش، ولّا بعث والخادم رجّعو للنموذج بغلطة */
export const shouldRestore = (kept: Kept, failed: boolean) => !kept.sent || failed

/** اللي جا من `sessionStorage`: نقبلو كان كان بالشكل اللي نكتبوه، وإلّا كأنّو ما ثمّاش */
export function parseKept(raw: string | null): Kept | null {
  try {
    const value: unknown = JSON.parse(raw ?? 'null')
    if (!value || typeof value !== 'object') return null
    const { values, defaults, sent } = value as Partial<Kept>
    const isAnswers = (x: unknown): x is Answers =>
      !!x && typeof x === 'object' && !Array.isArray(x) && Object.values(x as object).every((v) => Array.isArray(v) && v.every((s) => typeof s === 'string'))
    if (!isAnswers(values) || !isAnswers(defaults) || typeof sent !== 'boolean') return null
    return { values, defaults, sent }
  } catch {
    return null
  }
}
