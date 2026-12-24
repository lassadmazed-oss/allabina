/**
 * أجوبة «ابدأ مشروعك» في المتصفّح (V4، 07/12/2026، أمر صاحب المشروع «المسار المسكّر»: «الأجوبة لازم تقعد كي يسكّر
 * الصفحة»). قبل كانت في sessionStorage: تتمسح كي تتسكّر الصفحة، والزائر يرجع يبدا من الصفر. توّا في localStorage، مع
 * وقت الكتابة، وتتنسى بعد 30 يوم — نفس عمر كعكتي المشروع والسلّة (lib/journey-carry.ts، lib/visitor-basket.ts).
 *
 * فيها كان أجوبة الحاسبة والمعالج (نوع الدار، المساحة، الولاية والمدينة، الميزانية، البلان): لا اسم لا تليفون.
 * المتصفّح الخاصّ ولّا الذاكرة المسكّرة: كلّ دالّة تسكت وتخدم كيف ما هي.
 */

import { OFFER_PARAM } from '@/lib/ds/offer'

export const WIZARD_MEMORY_DAYS = 30
const MAX_AGE_MS = WIZARD_MEMORY_DAYS * 24 * 60 * 60 * 1000

type Stored<T> = { at: number; v: T }

/** ما تحفظ للمفتاح هذا، كان مازال صالح */
export function readWizard<T>(key: string, now = Date.now()): T | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const saved = JSON.parse(raw) as Partial<Stored<T>> | null
    if (!saved || typeof saved.at !== 'number' || saved.v === undefined || now - saved.at > MAX_AGE_MS) {
      localStorage.removeItem(key)
      return null
    }
    return saved.v
  } catch {
    return null
  }
}

export function writeWizard<T>(key: string, value: T, now = Date.now()): void {
  try {
    localStorage.setItem(key, JSON.stringify({ at: now, v: value } satisfies Stored<T>))
  } catch {
    // بلا ذاكرة
  }
}

export function forgetWizard(key: string): void {
  try {
    localStorage.removeItem(key)
    // النسخة القديمة (قبل 07/12/2026) زادة
    sessionStorage.removeItem(key)
  } catch {
    // بلا ذاكرة
  }
}

/**
 * بصمة الرابط اللي تحلّ بيه المعالج (سيف 22/12/2026: «i changed the language i lost all my progress»). المحاكي اللي
 * يتحلّ بأجوبة في العنوان (الحاسبة في الصفحة الأولى، نموذج، «بدّل») كان ياخذ أجوبة العنوان ديما ويمسح الذاكرة: تبديل
 * اللغة (نفس العنوان باللغة الأخرى) ولّا إعادة التحميل يرجّعو للسؤال الأوّل ويضيّعو كلّ ما بدّل الزائر من بعد.
 * توّا الذاكرة تتحفظ مع بصمة العنوان: نفس البصمة = نفس الزيارة (لغة أخرى ولّا إعادة تحميل) والأجوبة المحفوظة ترجع؛
 * بصمة أخرى = رابط بأجوبة أخرى، وأجوبتو هي اللي تبدا.
 * البصمة: مفاتيح العنوان وقيمها مرتّبة، بلا المفاتيح اللي ما هيش أجوبة (`ignore`، مثلاً edit)، والصفحة اللي في قيمة
 * (next=/ar/…) بلا لغتها، كيما تتبدّل في LangLink (lib/lang-link.ts).
 */
export function wizardSeed(search: string, ignore: readonly string[] = []): string {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  return [...params.entries()]
    .filter(([key]) => !ignore.includes(key))
    .map(([key, value]) => [key, value.replace(/^\/(ar|fr)(?=\/|$|\?|#)/, '/*')] as const)
    .sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : x > y ? 1 : 0) : a < b ? -1 : 1))
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&')
}

/** نفس البصمة من أجوبة الصفحة في الخادم (searchParams): ما تستنّاش العنوان يتبدّل في المتصفّح */
export function wizardSeedOf(query: Record<string, string | string[] | undefined>, ignore: readonly string[] = []): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    for (const one of Array.isArray(value) ? value : value === undefined ? [] : [value]) params.append(key, one)
  }
  return wizardSeed(params.toString(), ignore)
}

/** مفاتيح العنوان اللي ما هيش أجوبة. المحاكي: «بدّل» والعرض؛ «ديفي على البلان»: «الملخّص» */
export const SIM_SEED_IGNORE = ['edit', OFFER_PARAM] as const
export const PLAN_SEED_IGNORE = ['etape'] as const
