/**
 * سجلّ الصفحات في هذا التبويب — للفلاش «رجوع» (lib/back.ts يحسب، وهذا يسجّل). يشتغل في المتصفّح وحده.
 *
 * المتصفّح يعرف تاريخ التبويب ولا يُرينا عناوينه. فنطبع على كلّ مدخل رقمه (`history.state`)، ونحفظ
 * عنوانه في `sessionStorage` (خاصّ بالتبويب، يُمحى بغلقه): الانتقال يزيد واحداً، التبديل يبقى في مكانه،
 * والرجوع والتقدّم يُقرأ رقمهما من المدخل نفسه. لا شيء يخرج من الجهاز، ولا اسم ولا رقم فيه: عناوين صفحات.
 *
 * كلّ ما لا نعرفه بيقين (مدخل بلا طابع، تخزين مغلق، سجلّ قديم) ← «لا نعرف»: الفلاش يطلع للصفحة الأمّ
 * بدل أن يخمّن. الخطأ هنا لا يكسر صفحة: أسوأ الحالات رجوع إلى القائمة بدل الصفحة السابقة بالضبط.
 */

const STORE = 'labina-trail'
const STAMP = '__lb'
const GLOBAL = '__labinaTrail'

type Trail = {
  /** جيل السجلّ: طابع من سجلّ قديم (خرج من الموقع ثمّ رجع) لا يُخلط بالجديد */
  gen: string
  urls: (string | null)[]
  /** أين نحن في السجلّ؛ null = لا نعرف */
  cur: number | null
}

/** حالة واحدة للتبويب، على `window`: الملفّ إن أُعيد تحميله (التطوير) يلقاها ولا يركّب مرّتين */
const trail = (): Trail | null => (typeof window === 'undefined' ? null : ((window as unknown as Record<string, Trail | undefined>)[GLOBAL] ?? null))

const here = () => window.location.pathname + window.location.search
const newGen = () => Math.random().toString(36).slice(2, 10)

function stampOf(state: unknown, gen: string): number | null {
  const mark = state && typeof state === 'object' ? (state as Record<string, unknown>)[STAMP] : null
  if (!gen || !mark || typeof mark !== 'object') return null
  const { g, i } = mark as { g?: unknown; i?: unknown }
  return g === gen && typeof i === 'number' && Number.isInteger(i) && i >= 0 ? i : null
}

function load(): Trail | null {
  try {
    const raw: unknown = JSON.parse(window.sessionStorage.getItem(STORE) ?? 'null')
    if (!raw || typeof raw !== 'object') return null
    const { gen, urls, cur } = raw as Partial<Trail>
    if (typeof gen !== 'string' || !Array.isArray(urls) || !urls.every((url) => typeof url === 'string' || url === null)) return null
    return { gen, urls, cur: typeof cur === 'number' && Number.isInteger(cur) && cur >= 0 ? cur : null }
  } catch {
    return null
  }
}

function save(t: Trail) {
  try {
    window.sessionStorage.setItem(STORE, JSON.stringify(t))
  } catch {
    // تخزين مغلق (تصفّح خاصّ صارم): السجلّ يعيش في الذاكرة ما دامت الصفحة مفتوحة
  }
}

const stamped = (data: unknown, gen: string, at: number): unknown => (data === null || data === undefined || (typeof data === 'object' && !Array.isArray(data)) ? { ...(data as object | null), [STAMP]: { g: gen, i: at } } : data)

/** مدخل وصلناه بالرجوع أو التقدّم: رقمه في طابعه. بلا طابع (رابط «#» داخل الصفحة مثلاً) ← لا نعرف */
function resync(t: Trail, state: unknown) {
  const saved = load()
  if (saved?.gen === t.gen) t.urls = saved.urls
  t.cur = stampOf(state, t.gen)
  if (t.cur !== null) t.urls[t.cur] = here()
  save(t)
}

function wrap(t: Trail, kind: 'push' | 'replace', native: History['pushState']): History['pushState'] {
  return function (this: History, data, unused, url) {
    // لا نعرف أين نحن: سجلّ جديد يبدأ من هذا المدخل
    const fresh = t.cur === null
    const gen = fresh ? newGen() : t.gen
    const at = t.cur === null ? 0 : kind === 'push' ? t.cur + 1 : t.cur
    // إن رفض المتصفّح العنوان، يرمي هنا ولا يتبدّل السجلّ
    const out = native.call(this, stamped(data, gen, at), unused, url)
    if (fresh) t.urls = []
    else if (kind === 'push') t.urls.length = at
    t.gen = gen
    t.cur = at
    t.urls[at] = here()
    save(t)
    return out
  }
}

/** فوق الصفحة فوراً — `instant`: الموقع فيه `scroll-behavior: smooth`، والصفحة ما تتزلّقش قدّام عينيه */
const toTop = () => window.scrollTo({ top: 0, left: 0, behavior: 'instant' })

/**
 * «ما يعطينيش من أوّل الصفحة» (26/11/2026): الكاتالوج، نزل للوسط، «شوف القطعة»، الفلاش ← رجع للوسط، لا
 * لأوّلها. المتصفّح يرجّع كلّ صفحة للبلاصة اللي خلّاها فيها؛ هنا كلّ رجوع وتقدّم (الفلاش، زرّ المتصفّح،
 * إشارة الهاتف) يفتح الصفحة من فوق — كيف أيّ انتقال، «النتيجة من فوق».
 * `manual` يُكتب على المدخل الحالي، وكلّ مدخل يتزاد بعده (pushState، «#») يورثه؛ والصفحة الجاية بتحميل
 * كامل تكتبه من جديد هنا. والصفحة اللي ترجع من ذاكرة المتصفّح كاملة (bfcache) ترجع ببلاصتها: نطلعوها.
 */
function startAtTop(): void {
  try {
    window.history.scrollRestoration = 'manual'
    window.addEventListener('popstate', toTop)
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) toTop()
    })
  } catch {
    // متصفّح قديم: يرجّع للبلاصة كيف قبل، ولا شيء يتكسّر
  }
}

/**
 * يُركَّب مرّة واحدة عند تحميل الصفحة، قبل أيّ انتقال. المدخل الحالي: إن كان مطبوعاً (إعادة تحميل، رجوع)
 * نأخذ رقمه؛ وإن جاء بتحميل كامل من صفحة منّا (نموذج بحث، رابط عادي) فهو بعد آخر ما سجّلنا؛ وإلّا سجلّ جديد.
 */
export function installTrail(): void {
  if (typeof window === 'undefined' || trail()) return
  const t: Trail = { gen: '', urls: [], cur: null }
  ;(window as unknown as Record<string, Trail>)[GLOBAL] = t
  startAtTop()
  try {
    const saved = load()
    if (saved) {
      t.gen = saved.gen
      t.urls = saved.urls
    }
    const history = window.history
    let at = stampOf(history.state, t.gen)
    if (at === null) {
      const entry = window.performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
      let inside = false
      try {
        inside = document.referrer !== '' && new URL(document.referrer).origin === window.location.origin
      } catch {
        inside = false
      }
      // تبويب جديد أخذ نسخة من سجلّ التبويب الأوّل: تاريخه مدخل واحد، فالنسخة لا تُصدَّق
      if (saved && saved.cur !== null && entry?.type === 'navigate' && inside && history.length >= 2) {
        at = saved.cur + 1
        t.urls.length = at
      } else {
        t.gen = newGen()
        t.urls = []
        at = 0
      }
      history.replaceState(stamped(history.state, t.gen, at), '')
    }
    t.cur = at
    t.urls[at] = here()
    save(t)

    history.pushState = wrap(t, 'push', history.pushState)
    history.replaceState = wrap(t, 'replace', history.replaceState)
    window.addEventListener('popstate', (event) => resync(t, event.state))
    // صفحة رجعت من ذاكرة المتصفّح كما كانت: نقرأ موضعها من جديد
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) resync(t, window.history.state)
    })
  } catch {
    t.cur = null
  }
}

/**
 * السجلّ حتّى موضعنا، أو null إن لم نكن متأكّدين منه: المدخل الحالي يجب أن يحمل الرقم الذي نظنّه.
 * (طول التاريخ لا يُقارَن بالرقم: المتصفّح يقصّه عند خمسين مدخلاً، والأرقام تبقى صحيحة فيما بينها.)
 */
export function readTrail(): { urls: (string | null)[]; index: number } | null {
  const t = trail()
  if (!t || t.cur === null) return null
  try {
    if (stampOf(window.history.state, t.gen) !== t.cur) return null
  } catch {
    return null
  }
  return { urls: t.urls.slice(0, t.cur + 1), index: t.cur }
}
