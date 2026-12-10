import type { IconName } from '@/components/Icon'
import type { NavItem } from '@/components/NavLinks'
import type { EspPartenaire } from '@/lib/i18n/esp-partenaire'
import type { PartnerSpace } from '@/lib/partners'
import { fillText } from '@/lib/format'

/**
 * فضاء الشريك والمعماري كيما «استوديو التصميم» بالضبط (صاحب المشروع، 07/12/2026: «اعملهم بالضبط … موش التصميم،
 * التنظيم والخدمات وكيفاش تخدم» — P1–P5 في public/pitch/design-proposal.html).
 *
 * خمسة أبواب بالضبط، كلّ باب بعلامتو: لوحة الانطلاق · صفحتي وواجهتي (%) · قطعي ونماذجي (x/y) · طلبات الحرفاء
 * (الجديدة) · الباك والفواتير. المزوّد والمعماري يقسمو نفس الفضاء: المعماري يلقى نماذجو وملفّ أعمالو ومهامو تحت
 * نفس الأبواب. الحسابات هنا صافية (بلا قاعدة) باش يحرسها الاختبار.
 */

// ───────────────────────────────────────────────── الأبواب الخمسة

export type DoorKey = 'dash' | 'page' | 'items' | 'requests' | 'pack'
export const DOOR_KEYS: readonly DoorKey[] = ['dash', 'page', 'items', 'requests', 'pack']

export type DoorCounters = {
  /** نسبة اكتمال الصفحة 0–100 */
  completion: number
  /** القطع (ولّا النماذج / المشاريع) والحدّ؛ `max` = null بلا سقف */
  items: { count: number; max: number | null }
  /** الطلبات الجديدة: طلبات أسعار الحرفاء + طلبات الفريق اللي تستنّى + الاتّصالات + المهام */
  requests: number
}

/** «14 / 60» ولّا «14» بلا سقف. الأرقام معزولة بالقطعة كيما في الشريط */
export const quotaBadge = (count: number, max: number | null): string => (max === null ? String(count) : `${count}/${max}`)

/**
 * الأبواب الخمسة بمساراتها. كلّ باب يتعلّم على صفحاتو التابعة (`also`، lib/nav-match.ts): الشركة الرسمية تحت
 * «صفحتي»، المنتجات والمشاريع المرجعية تحت «قطعي»، الكموند والاتّصالات والمهام تحت «الطلبات»، والإحالة تحت «الباك».
 * البنك ما عندوش قطع: أربعة أبواب.
 */
export function partnerDoors(base: string, space: PartnerSpace, trade: string | null, c: DoorCounters, d: EspPartenaire): NavItem[] {
  const architect = space === 'architect'
  // المعماري (architecte) عندو نماذج دار؛ المعماري الداخلي ملفّ أعمال برك
  const itemsHref = !architect ? `${base}/articles` : trade === 'architecte' ? `${base}/modeles` : `${base}/portfolio`
  const requestsHref = architect || space === 'bank' ? `${base}/contacts` : `${base}/demandes`
  const doors: (NavItem & { key: DoorKey })[] = [
    { key: 'dash', href: base, exact: true, label: d.doors.dash, short: d.short.dash, icon: 'grid' },
    { key: 'page', href: `${base}/vitrine`, also: [`${base}/entreprise`], label: d.doors.page, short: d.short.page, icon: 'store', badge: `${c.completion}%` },
    {
      key: 'items',
      href: itemsHref,
      also: architect ? [`${base}/modeles`, `${base}/portfolio`] : [`${base}/produits`, `${base}/projets`],
      label: d.doors.items,
      short: architect ? d.short.itemsArchitect : d.short.items,
      icon: architect ? 'plan' : 'choices',
      badge: quotaBadge(c.items.count, c.items.max),
    },
    {
      key: 'requests',
      href: requestsHref,
      also: [`${base}/demandes`, `${base}/commandes`, `${base}/contacts`, `${base}/missions`],
      label: d.doors.requests,
      short: d.short.requests,
      icon: 'users',
      badge: c.requests || undefined,
    },
    { key: 'pack', href: `${base}/abonnement`, also: [`${base}/parrainage`], label: d.doors.pack, short: d.short.pack, icon: 'star' },
  ]
  return doors.filter((x) => !(space === 'bank' && x.key === 'items')).map(({ key: _key, ...item }) => item)
}

// ───────────────────────────────────────────────── اكتمال الصفحة

export type CompletionKey = 'name' | 'logo' | 'pitch' | 'hours' | 'place' | 'photos' | 'items' | 'pack'
export type CompletionInput = {
  space: PartnerSpace
  trade: string | null
  name: boolean
  governorate: boolean
  phone: boolean
  logo: boolean
  tagline: string | null
  presentation: string | null
  hours: string | null
  address: string | null
  pin: boolean
  photos: number
  /** قطع موش مسحوبة (المزوّد)، نماذج (المعماري)، ولّا مشاريع ملفّ الأعمال (المعماري الداخلي) */
  items: number
  /** حدّ القطع اليوم (المزوّد): الهدف = min(3, الحدّ) */
  itemsAllowed: number
  /** حساب مفعَّل وباك جاري: الصفحة تبان */
  visible: boolean
}

/** عدد القطع اللي نقولو «زيدها» قبل ما يكمل الكاتالوج */
export const ITEMS_TARGET = 3

export type CompletionStep = { key: CompletionKey; done: boolean; href: string; need?: number }
export type Completion = { pct: number; steps: CompletionStep[]; next: CompletionStep | null }

const filled = (v: string | null | undefined, min = 2): boolean => (v ?? '').trim().length >= min

/**
 * شحال كملت الصفحة، والخطوة الجاية. الخطوات بترتيب الشاشات: الخطوة 1 (الاسم والولاية والتليفون، الشعار، السطر)،
 * الخطوة 2 (الأوقات، العنوان ولّا الدبّوس)، الخطوة 3 (التصاور)، ثمّ القطع (ولّا النماذج)، ثمّ الباك.
 * البنك ما عندوش قطع. النسبة = الكاملة على الكلّ، مدوّرة.
 */
export function completionOf(input: CompletionInput, base: string): Completion {
  const architect = input.space === 'architect'
  const target = Math.max(1, Math.min(ITEMS_TARGET, input.itemsAllowed))
  const itemsHref = !architect ? `${base}/articles` : input.trade === 'architecte' ? `${base}/modeles` : `${base}/portfolio`
  const steps: CompletionStep[] = [
    { key: 'name', done: input.name && input.governorate && input.phone, href: `${base}/vitrine` },
    { key: 'logo', done: input.logo, href: `${base}/vitrine` },
    { key: 'pitch', done: filled(input.tagline) || filled(input.presentation, 10), href: `${base}/vitrine` },
    { key: 'hours', done: filled(input.hours), href: `${base}/vitrine/lieu` },
    { key: 'place', done: filled(input.address) || input.pin, href: `${base}/vitrine/lieu` },
    { key: 'photos', done: input.photos > 0, href: `${base}/vitrine/photos` },
  ]
  if (input.space !== 'bank') {
    const need = architect ? 1 : target
    steps.push({ key: 'items', done: input.items >= need, href: itemsHref, need: Math.max(0, need - input.items) })
  }
  steps.push({ key: 'pack', done: input.visible, href: `${base}/abonnement` })
  const done = steps.filter((s) => s.done).length
  return { pct: Math.round((done / steps.length) * 100), steps, next: steps.find((s) => !s.done) ?? null }
}

/** جملة التلميح للخطوة الجاية: «زيد 2 قطع …» */
export function hintOf(step: CompletionStep, input: Pick<CompletionInput, 'space' | 'trade' | 'items'>, h: EspPartenaire['dash']['hints']): string {
  if (step.key !== 'items') return h[step.key]
  if (input.space === 'architect') return input.trade === 'architecte' ? h.models : h.portfolio
  return input.items === 0 ? h.itemsFirst : fillText(h.itemsMore, { n: String(step.need ?? 1) })
}

// ───────────────────────────────────────────────── الخطوات الثلاثة (P2)

export type PageStepNo = 1 | 2 | 3
export const PAGE_STEPS: readonly { no: PageStepNo; path: string }[] = [
  { no: 1, path: '/vitrine' },
  { no: 2, path: '/vitrine/lieu' },
  { no: 3, path: '/vitrine/photos' },
]
export const stepHref = (base: string, no: PageStepNo): string => `${base}${PAGE_STEPS[no - 1].path}`

/** بعد الخطوة 3: المنتجات للمزوّد، النماذج للمعماري، ملفّ الأعمال للمعماري الداخلي، الباك للبنك */
export function afterPageHref(base: string, space: PartnerSpace, trade: string | null): string {
  if (space === 'bank') return `${base}/abonnement`
  if (space === 'architect') return trade === 'architecte' ? `${base}/modeles` : `${base}/portfolio`
  return `${base}/articles`
}

export const isPageStep = (v: unknown): v is PageStepNo => v === 1 || v === 2 || v === 3

/** كلّ خطوة كاملة ولّا لا، من حساب الاكتمال: 1 = الاسم + الشعار + السطر، 2 = الأوقات + البلاصة، 3 = التصاور */
export function stepsDone(c: Pick<Completion, 'steps'>): Record<PageStepNo, boolean> {
  const ok = (keys: CompletionKey[]) => keys.every((k) => c.steps.find((s) => s.key === k)?.done ?? true)
  return { 1: ok(['name', 'logo', 'pitch']), 2: ok(['hours', 'place']), 3: ok(['photos']) }
}

/**
 * «احفظ وتعدّى»: للخطوة الجاية اللي مازالت ناقصة؛ كي تكمل الكلّ، مباشرة للمنتجات (ولّا النماذج، ملفّ الأعمال،
 * الباك للبنك) — كيما في الماكيتة: «احفظ وتعدّى للمنتجات ←».
 */
export function nextAfterStep(no: PageStepNo, done: Record<PageStepNo, boolean>, base: string, space: PartnerSpace, trade: string | null): { href: string; step: PageStepNo | null } {
  const next = PAGE_STEPS.find((s) => s.no > no && !done[s.no])
  return next ? { href: stepHref(base, next.no), step: next.no } : { href: afterPageHref(base, space, trade), step: null }
}

/**
 * الفعل يقعد في الشاشة ولّا يمشي لشاشة جديدة (lib/actions/esp-partenaire.ts `stayEspaceAction`):
 *   · الغلطة تقعد ديما في الشاشة (اللي كتبو ما يتمحاش، والخانة الغالطة تتورّى) — ما دامت في فضاء الشريك؛
 *   · الأفعال القديمة («صفحتي للعموم»: الشعار، التصاور، الفروع) ترجّع لـ/vitrine: تقعد زادة؛
 *   · النجاح متاع الأفعال الجديدة يمشي لشاشتو (الخطوة الجاية، الردّ المبعوث…) والنتيجة في راسها.
 */
export function stayHere(flash: { path: string; kind: 'ok' | 'err' | null }, locale: string): boolean {
  const space = `/${locale}/fournisseur`
  if (flash.path === `${space}/vitrine`) return true
  return flash.kind === 'err' && (flash.path === space || flash.path.startsWith(`${space}/`))
}

const inSpace = (path: string, locale: string): boolean => path === `/${locale}/fournisseur` || path.startsWith(`/${locale}/fournisseur/`)

/**
 * شنوّة يصير بعد الفعل: «stay» = الرسالة في الشاشة؛ «go» = شاشة جديدة في الفضاء (StayForm يمشيلها بالنتيجة
 * فوق، بعد ما يفرّغ النموذج)؛ «leave» = برّا الفضاء (الجلسة وفات ← «ادخل»): الرجوع يتعدّى كيف هو.
 */
export function stayOrGo(target: string, locale: string): 'stay' | 'go' | 'leave' {
  const cut = target.split('#')[0]
  const path = cut.includes('?') ? cut.slice(0, cut.indexOf('?')) : cut
  const params = new URLSearchParams(cut.includes('?') ? cut.slice(cut.indexOf('?') + 1) : '')
  const kind = params.get('err') ? 'err' : params.get('ok') ? 'ok' : null
  if (stayHere({ path, kind }, locale)) return 'stay'
  return inSpace(path, locale) ? 'go' : 'leave'
}

// ───────────────────────────────────────────────── القطع (P3)

export const ITEM_STATES = ['draft', 'pending', 'published', 'refused', 'archived'] as const
export type ItemState = (typeof ITEM_STATES)[number]
export const isItemState = (v: string): v is ItemState => (ITEM_STATES as readonly string[]).includes(v)
export const ITEM_TONE: Record<ItemState, 'gray' | 'amber' | 'green' | 'red'> = { draft: 'gray', pending: 'amber', published: 'green', refused: 'red', archived: 'gray' }

/** «انشر» من المسودّة (ولّا المردودة بعد التصليح) يبعثها للفريق؛ «رجّعها مسودّة» يسحبها من المراجعة ولّا من الكاتالوج */
export const itemNextState = (from: ItemState, to: 'publish' | 'draft'): ItemState | null => {
  if (to === 'publish') return from === 'draft' || from === 'refused' ? 'pending' : null
  return from === 'pending' || from === 'published' || from === 'refused' ? 'draft' : null
}

/** المسحوبة برك ما تتحسبش في حدّ الباك (نفس قاعدة الكاتالوج القديمة)؛ المسودّة تاخذ بلاصة */
export const countsInQuota = (status: string): boolean => status !== 'archived'

// ───────────────────────────────────────────────── الطلبات (P4)

export type LeadState = 'new' | 'seen' | 'answered' | 'declined'
export const LEAD_STATES: readonly LeadState[] = ['new', 'seen', 'answered', 'declined']
export const isLeadState = (v: string): v is LeadState => (LEAD_STATES as readonly string[]).includes(v)
export const LEAD_TONE: Record<LeadState, 'gold' | 'amber' | 'green' | 'gray'> = { new: 'gold', seen: 'amber', answered: 'green', declined: 'gray' }

/** طلب سعر من حريف = طلب على قطعة من الكاتالوج. الباقي (صفحة الشركة، استشارة، تمويل، اختيار) = اتّصال */
export const isPriceRequest = (lead: { article_id?: string | null }): boolean => !!lead.article_id

/** حالة طلب الفريق (purchase request) كيما يشوفها المزوّد */
export type RfqRowState = 'new' | 'quoted' | 'accepted' | 'lost' | 'declined' | 'closed'
export function rfqRowState(open: boolean, quote: { status: string } | null, response: string | null): RfqRowState {
  if (quote?.status === 'accepted') return 'accepted'
  if (quote?.status === 'declined') return 'lost'
  if (quote) return 'quoted'
  if (response === 'declined') return 'declined'
  return open ? 'new' : 'closed'
}

/** المجموع التقديري: الكمّية × السوم، بالملّيم */
export const replyTotal = (quantity: number | null, price: number | null): number | null =>
  quantity && price ? Math.round(quantity * price * 1000) / 1000 : null

/** الأجل: 0 → 365 يوم؛ فارغ = ما قالش */
export function cleanDays(raw: string): number | null | 'bad' {
  if (raw.trim() === '') return null
  const n = Number(raw)
  return Number.isInteger(n) && n >= 0 && n <= 365 ? n : 'bad'
}

/** رقم الحريف لواتساب: ثمانية أرقام تونسية ← 216XXXXXXXX */
export const whatsappTo = (phone: string, text: string): string => `https://wa.me/216${phone.replace(/\D/g, '').slice(-8)}?text=${encodeURIComponent(text)}`
/** مشاركة بلا رقم (الحريف يختار لمن يبعث) */
export const whatsappShare = (text: string): string => `https://wa.me/?text=${encodeURIComponent(text)}`

// ───────────────────────────────────────────────── الإحالة (P5)

export const REFERRAL_COOKIE = 'labina_parrain'
export const REFERRAL_DAYS = 60
export const isReferralCode = (v: string | null | undefined): v is string => /^[a-z0-9]{6,16}$/.test(v ?? '')
/** الرابط الشخصي: صفحة «شركتك عندها فترينة» تحطّ الرمز وتورّي الصفحة */
export const referralPath = (locale: string, code: string): string => `/${locale}/pro/parrain/${code}`

/** أيقونة الباب حسب الفضاء (للبطاقات في الشاشات) */
export const ITEMS_ICON: Record<PartnerSpace, IconName> = { supplier: 'choices', architect: 'plan', bank: 'bank' }

// ───────────────────────────────────────────────── تبويبات «طلبات الحرفاء» (P4)

export type RequestTabKey = 'prices' | 'orders' | 'contacts' | 'missions'
export const REQUEST_TAB_PATH: Record<RequestTabKey, string> = { prices: '/demandes', orders: '/commandes', contacts: '/contacts', missions: '/missions' }

/** المزوّد: طلبات الأسعار · الكموند المؤكّدة · اتّصالات الحرفاء. المعماري: الاتّصالات · المهام. البنك: الاتّصالات */
export function requestTabKeys(space: PartnerSpace): RequestTabKey[] {
  if (space === 'supplier') return ['prices', 'orders', 'contacts']
  if (space === 'architect') return ['contacts', 'missions']
  return ['contacts']
}

/** «أرسل السوم ←» (ذهبي) للّي مازال ما تجاوبش؛ «شوف التفاصيل» للباقي */
export const leadNeedsReply = (status: string): boolean => status === 'new' || status === 'seen'
