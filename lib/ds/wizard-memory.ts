/**
 * أجوبة «ابدأ مشروعك» في المتصفّح (V4، 07/12/2026، أمر صاحب المشروع «المسار المسكّر»: «الأجوبة لازم تقعد كي يسكّر
 * الصفحة»). قبل كانت في sessionStorage: تتمسح كي تتسكّر الصفحة، والزائر يرجع يبدا من الصفر. توّا في localStorage، مع
 * وقت الكتابة، وتتنسى بعد 30 يوم — نفس عمر كعكتي المشروع والسلّة (lib/journey-carry.ts، lib/visitor-basket.ts).
 *
 * فيها كان أجوبة الحاسبة والمعالج (نوع الدار، المساحة، الولاية والمدينة، الميزانية، البلان): لا اسم لا تليفون.
 * المتصفّح الخاصّ ولّا الذاكرة المسكّرة: كلّ دالّة تسكت وتخدم كيف ما هي.
 */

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
