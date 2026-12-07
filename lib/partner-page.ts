import { isUnlimited, type Pack } from '@/lib/partners'

/**
 * «صفحتي للعموم» كيما بعثها صاحب المشروع (05/12/2026، ملفّو al_labina (2).html): الشريك يعمّر صفحتو في
 * شاشة وحدة — معطياتو وتصاورو، قطعو بأسوامها، وفي الآخر يختار الباك اللي يخرّجو للعموم.
 *
 * هنا القواعد وحدها (بلا قاعدة بيانات): طريقة الخلاص المفضّلة، الباك اللي يليق بيه، والخطوات الثلاثة.
 * الأرقام الكلّ (أثمان، عدد الصور والقطع) من الباكات كيما كتبتها الإدارة — ولا رقم مكتوب هنا.
 */

/** طريقة الخلاص المفضّلة مع طلب الباك. الخلاص خارج المنصّة: هذي تقول للفريق شنوّة يحضّر */
export const PAYMENT_PREFS = ['transfer', 'cheque', 'invoice'] as const
export type PaymentPref = (typeof PAYMENT_PREFS)[number]
export const isPaymentPref = (v: string | null | undefined): v is PaymentPref => (PAYMENT_PREFS as readonly string[]).includes(v ?? '')

type Fit = Pick<Pack, 'code' | 'max_photos' | 'max_articles' | 'monthly_price'>

/**
 * «أنسب باك ليك»: أرخص باك يهزّ اللي حطّو الشريك ومازالت فيه بلاصة لصورة ولقطعة أخرى.
 * ما ثمّاش باك يكفيه ← الأكبر. نحسبو باللي عمّرو هو، موش باللي نحبّو نبيعوه.
 * `articles` = null للّي ما يبيعش قطع (معماري، بنك): الصور وحدها تحكم.
 */
export function recommendPack(packs: Fit[], photos: number, articles: number | null): string | null {
  if (packs.length === 0) return null
  const sorted = [...packs].sort((a, b) => a.monthly_price - b.monthly_price)
  const fits = sorted.find((x) => x.max_photos > photos && (articles === null || isUnlimited(x.max_articles) || x.max_articles > articles))
  return (fits ?? sorted[sorted.length - 1]).code
}

/** شحال يربح في العام كي يخلّص بالعام عوض 12 شهر. صفر = ما ثمّاش تخفيض */
export const yearSaving = (monthly: number, year: number): number => Math.max(0, Math.round((monthly * 12 - year) * 1000) / 1000)

export type StepState = 'done' | 'now' | 'todo'
export type PageStep = { key: 'identity' | 'catalogue' | 'pack'; state: StepState }

/**
 * الخطوات الثلاثة في راس الصفحة. الأولى كملت كي يكون الاسم والولاية والتليفون وتصويرة على الأقلّ؛
 * الثانية (للّي يبيع قطع برك) بقطعة؛ الثالثة بباك جاري. الخطوة «توّا» = أوّل وحدة مازالت.
 * طلب باك يستنّى الفريق: الثالثة تقعد «توّا» (مازال ما خرجش للعموم).
 */
export function pageSteps(input: { name: boolean; governorate: boolean; phone: boolean; photos: number; articles: number | null; pack: boolean }): PageStep[] {
  const done: [PageStep['key'], boolean][] = [['identity', input.name && input.governorate && input.phone && input.photos > 0]]
  if (input.articles !== null) done.push(['catalogue', input.articles > 0])
  done.push(['pack', input.pack])
  const first = done.findIndex(([, ok]) => !ok)
  return done.map(([key, ok], i) => ({ key, state: ok ? 'done' : i === first ? 'now' : 'todo' }))
}

export type PageState = 'draft' | 'waiting' | 'live'

/**
 * حالة الصفحة كيما تتكتب للشريك: منشورة (تبان اليوم في الدليل — حساب مفعَّل وباك جاري)، قيد التفعيل
 * (طلب باك يستنّى الفريق)، ولّا مسودّة. اللي يبان اليوم يقعد «منشورة» حتى كي يطلب باك آخر.
 */
export function pageStateOf(input: { visible: boolean; requested: boolean }): PageState {
  if (input.visible) return 'live'
  return input.requested ? 'waiting' : 'draft'
}

// ───────────────────────────────────────────────── الأفعال تقعد في الشاشة

/**
 * نتيجة فعل في «صفحتي للعموم» بلا خروج من الشاشة (05/12/2026).
 *
 * علاش: `redirect()` بعد أكسيون يعاود يركّب الصفحة في المتصفّح (Next يقولها في server-action-reducer:
 * «the error boundary will remount the tree»)، والعلامة `#` تطيح. يعني: ترفع تصويرة ← اللي كتبتو في
 * الاسم والتليفون وما حفظتوش يتمحى، وترجع لراس الصفحة. هنا الفعل يرجّع رسالتو، والصفحة تتجدّد في بلاصتها.
 */
export type StayResult = {
  tone: 'ok' | 'bad'
  /** فارغ = ما ثمّاش ما يتقال */
  text: string
  /** الخانة الغالطة: نركّزو عليها */
  field?: string
  /** بعد النجاح: البطاقة اللي يلزم يشوفها (وصل طلب الباك) */
  goto?: string
  /** فضاء الشريك (07/12/2026): النجاح يمشي لشاشة جديدة بالنتيجة فوق — النموذج يفرغ والمتصفّح يمشي لهنا */
  go?: string
}

/**
 * وين كان الأكسيون باش يرجّع: `redirect()` يرمي خطأ فيه العنوان (`NEXT_REDIRECT;push;<url>;307;`).
 * null = موش رجوع (خطأ حقيقي: يتعاود يترمى). tests/safhati.test.ts يثبّت الشكل على نسخة Next المركّبة.
 */
export function redirectTargetOf(error: unknown): string | null {
  const digest = typeof error === 'object' && error !== null && 'digest' in error ? (error as { digest?: unknown }).digest : null
  if (typeof digest !== 'string' || !digest.startsWith('NEXT_REDIRECT;')) return null
  // العنوان ينجّم يكون فيه «;»: اللي بين النوع والرمز الكلّ
  return digest.split(';').slice(2, -2).join(';')
}

export type FlashTarget = { path: string; kind: 'ok' | 'err' | null; code: string }

/** الصفحة والرسالة من عنوان الرجوع (`withFlash`): `?err=` يغلب `?ok=`، والعلامة `#` ما تتحسبش */
export function flashOf(target: string): FlashTarget {
  const page = target.split('#')[0]
  const cut = page.indexOf('?')
  const params = new URLSearchParams(cut < 0 ? '' : page.slice(cut + 1))
  const err = params.get('err')
  const ok = params.get('ok')
  return { path: cut < 0 ? page : page.slice(0, cut), kind: err ? 'err' : ok ? 'ok' : null, code: err ?? ok ?? '' }
}

/** الخانة اللي نركّزو عليها لكلّ غلطة (معرّفها في الصفحة). غلطة بلا خانة: الرسالة وحدها */
export const STAY_FIELDS: Record<string, string> = {
  company_required: 'v-name',
  phone_invalid: 'v-phone',
  governorate_required: 'v-governorate',
  trade_required: 'v-trade',
  pin_invalid: 'pin',
  pack_required: 'packs',
  pack_trade: 'packs',
  article_name: 'q-name',
  amount_invalid: 'q-price',
  category_required: 'q-category',
  website_invalid: 'v-website',
  maps_invalid: 'v-maps',
}

/** الرسالة كيما يكتبها <Flash> (components/ui.tsx): غلطة مجهولة ← العامّة؛ نجاح بلا نصّ ← ما يتقال شيء */
export function stayResultOf(flash: FlashTarget, texts: { msg: Record<string, string>; err: Record<string, string> }): StayResult {
  if (flash.kind === 'err') {
    const field = STAY_FIELDS[flash.code]
    return { tone: 'bad', text: texts.err[flash.code] ?? texts.err.generic ?? '', ...(field ? { field } : {}) }
  }
  const text = flash.kind === 'ok' ? (texts.msg[flash.code] ?? '') : ''
  // طلب الباك مشى: وصلو في راس الصفحة («#merci»)
  return { tone: 'ok', text, ...(flash.code === 'pack_requested' ? { goto: 'merci' } : {}) }
}
