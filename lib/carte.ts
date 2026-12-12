/**
 * «بطاقة اللّبنة» — الجزء النقيّ (القطعة الأولى، 11/12/2026). صاحب المشروع على دراستو «ALLABINA HOME+»: «السوم 50 دينار
 * تو تاكس … يخلص الحريف كاش … البطاقة المادية توّا … اسم اللبنة … الشعار دارك تستاهل أكثر وانت تخلص أقل … الشركاء
 * الكل وكل حد قداش يعطي تخفيض».
 *
 * هنا: السوم والمدّة، حدود التخفيض والشرط، حالات الطلب. الطلب نفسو في lib/actions/carte.ts، والجدول card_requests
 * (الترحيل 20270422090000_bitaqa).
 *
 * القطعة الثانية (11/12/2026، «ابدا بالقطعة الثانية»): البطاقة نفسها (cards، الترحيل 20270424090000_bitaqa_cartes) —
 * تاريخ الصلوحية، الحالة، الاسم اللي يتطبع، تاريخ الخلاص، ورابط التحقّق اللي في رمز QR.
 *
 * القطعة الرابعة (11/12/2026، «باهي ابدا بالقطعة الرابعة»): الأرقام — الإدارة (البطاقات، الفلوس، الشراءات، الشركاء،
 * «موش أنا»، اللي تنتهي قريب)، الشريك (أرقامو هو برك)، والحريف («البطاقة رجّعت سومها»). كلّ شي يتحسب من الجداول
 * اللي موجودة، بلا ترحيل.
 */

import { orderTotals } from '@/lib/calc'
import { THIN_NBSP, ltr } from '@/lib/format'
import { SITE_URL } from '@/lib/seo'

/** سوم البطاقة بالدينار، بالأداء (TTC) — كلمة صاحب المشروع */
export const CARD_PRICE_TTC = 50

/** مدّة البطاقة بالشهر، من نهار الخلاص */
export const CARD_MONTHS = 12

/** تخفيض الشريك: من 1 إلى 50 بالمئة، برقم واحد بعد الفاصل على الأكثر (numeric(4, 1) في القاعدة) */
export const CARD_DISCOUNT_MIN = 1
export const CARD_DISCOUNT_MAX = 50

/** الشرط القصير اللي يمشي مع التخفيض («على مواد الدهن برك») */
export const CARD_TERMS_MIN = 2
export const CARD_TERMS_MAX = 160

/** جديد · كلّمناه · تسكّر — حتّى طلب ما يتمحى */
export const CARD_STATUSES = ['new', 'called', 'closed'] as const
export type CardStatus = (typeof CARD_STATUSES)[number]
export const isCardStatus = (v: unknown): v is CardStatus => typeof v === 'string' && (CARD_STATUSES as readonly string[]).includes(v)

/** لون الحالة في الإدارة: الجديد بالذهبي، كلّمناه بالأزرق، تسكّر رمادي (كيما «احجز استشارة») */
export const CARD_TONE: Record<CardStatus, 'gold' | 'blue' | 'gray'> = {
  new: 'gold',
  called: 'blue',
  closed: 'gray',
}

/** طلب مفتوح = ما تسكّرش (واحد برك لكلّ حريف، القاعدة تحرسها زادة) */
export const isOpenCardRequest = (status: string): boolean => status !== 'closed'

/**
 * النسبة كيما يكتبها الشريك: «10»، «7,5»، «7.5»، «10 %»، «١٠». فارغ = ما يشاركش (null). خارج الحدود ولّا أكثر من رقم
 * بعد الفاصل = غلطة.
 */
export function parseCardDiscount(raw: string): number | null | 'invalid' {
  const latin = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[%\s]/g, '')
    .replace(',', '.')
  if (latin === '') return null
  if (!/^\d{1,2}(\.\d)?$/.test(latin)) return 'invalid'
  const n = Number(latin)
  return n >= CARD_DISCOUNT_MIN && n <= CARD_DISCOUNT_MAX ? n : 'invalid'
}

/** الشرط: فارغ = null، والفراغات تتجمّع؛ قصير ولّا طويل برشا = غلطة */
export function parseCardTerms(raw: string): string | null | 'invalid' {
  const v = raw.replace(/\s+/g, ' ').trim()
  if (v === '') return null
  return v.length < CARD_TERMS_MIN || v.length > CARD_TERMS_MAX ? 'invalid' : v
}

/** القراءة من القاعدة: numeric يجي نصّ من PostgREST ساعات */
export function cardDiscountOf(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) && n >= CARD_DISCOUNT_MIN && n <= CARD_DISCOUNT_MAX ? n : null
}

/** الشرط بلغة الصفحة: الفرنسي كي يكون، وإلّا الأصل (كيما الامتياز في «شركاء اللّبنة») */
export function cardTermsIn(locale: 'ar' | 'fr', row: { card_terms: string | null; card_terms_fr: string | null }): string | null {
  return locale === 'fr' ? (row.card_terms_fr ?? row.card_terms) : (row.card_terms ?? row.card_terms_fr)
}

/** شريك في صفحة البطاقة: الأكبر تخفيضاً أوّلاً، وبعدها بالاسم */
export function byDiscount<T extends { discount: number; name: string }>(a: T, b: T): number {
  return b.discount - a.discount || a.name.localeCompare(b.name, 'ar')
}

/** «−10 %» · «−7,5 %»: كيما يكتبها الشريك (رقم واحد بعد الفاصل على الأكثر)، العلامة والرقم في نفس العزل باش ما يتقلبوش */
export function cardDiscountLabel(rate: number): string {
  const v = Number.isFinite(rate) ? Math.abs(rate) : 0
  const n = Number.isInteger(v) ? String(v) : v.toFixed(1).replace('.', ',')
  return ltr(`−${n}${THIN_NBSP}%`)
}

/* ——— القطعة الثانية: البطاقة ——— */

/** رقم البطاقة كيما تعطيه القاعدة: «LB-00001» */
export const CARD_NUMBER_RE = /^LB-\d{5,}$/

/** السرّ اللي في رمز QR (16 حرف base64url من 12 بايت عشوائي) */
export const CARD_TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/

/** الاسم اللي يتطبع على البطاقة: من 2 إلى 60 حرف */
export const CARD_NAME_MIN = 2
export const CARD_NAME_MAX = 60

/** الفريق يسجّل خلاص فات: 30 يوم على الأكثر لتالي، وموش في المستقبل */
export const CARD_BACKDATE_DAYS = 30

/** سبب الإلغاء: من 3 إلى 300 حرف */
export const CARD_REASON_MIN = 3
export const CARD_REASON_MAX = 300

/**
 * صالحة حتّى: نهار الخلاص + 12 شهر − نهار، بالتاريخ (YYYY-MM-DD). 11/12/2026 ← 10/12/2027؛ 29/02/2028 ← 28/02/2029.
 */
export function cardValidUntil(paidOn: string, months: number = CARD_MONTHS): string {
  const [y, m, d] = paidOn.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + months, d - 1)).toISOString().slice(0, 10)
}

/** تاريخ YYYY-MM-DD صحيح؟ */
const isIsoDate = (v: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

/** نهار الخلاص كيما يكتبو الفريق: فارغ = اليوم؛ موش في المستقبل، وموش أقدم من 30 يوم */
export function parsePaidOn(raw: string, today: string): string | 'invalid' {
  const v = raw.trim() || today
  if (!isIsoDate(v) || v > today) return 'invalid'
  const oldest = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)) - CARD_BACKDATE_DAYS))
  return v < oldest.toISOString().slice(0, 10) ? 'invalid' : v
}

/** الاسم اللي يتطبع: الفراغات تتجمّع؛ قصير ولّا طويل برشا = غلطة */
export function parseHolderName(raw: string): string | 'invalid' {
  const v = raw.replace(/\s+/g, ' ').trim()
  return v.length < CARD_NAME_MIN || v.length > CARD_NAME_MAX ? 'invalid' : v
}

/** سبب الإلغاء */
export function parseCancelReason(raw: string): string | 'invalid' {
  const v = raw.replace(/\s+/g, ' ').trim()
  return v.length < CARD_REASON_MIN || v.length > CARD_REASON_MAX ? 'invalid' : v
}

/** حالة البطاقة اليوم: ملغاة، انتهات (بعد «صالحة حتّى»)، ولّا صالحة */
export type CardState = 'active' | 'expired' | 'cancelled'
export function cardState(card: { status: string; valid_until: string }, today: string): CardState {
  if (card.status === 'cancelled') return 'cancelled'
  return card.valid_until < today ? 'expired' : 'active'
}

export const CARD_STATE_TONE: Record<CardState, 'green' | 'gray' | 'red'> = {
  active: 'green',
  expired: 'gray',
  cancelled: 'red',
}

/** صفحة التحقّق العمومية: الاسم الأوّل وأوّل حرف من اللقب برك («سامي بن صالح» ← «سامي ص.»)، لا تليفون لا لقب كامل */
export function holderShort(name: string): string {
  const words = name.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  if (words.length <= 1) return words[0] ?? ''
  // أوّل حرف من اللقب، بلا الأقواس والعلامات («(تجربة)» ← «ت»)
  const last = [...words[words.length - 1]].find((ch) => /\p{L}/u.test(ch))
  return last ? `${words[0]} ${last}.` : words[0]
}

/** الرابط اللي في رمز QR: صفحة التحقّق، بلغة الحريف */
export const cardVerifyUrl = (locale: 'ar' | 'fr', token: string): string => `${SITE_URL}/${locale}/carte-labina/v/${token}`

/* ——— القطعة الثالثة (11/12/2026، «باهي ابدا بالقطعة الثالثة»): الشريك يسجّل الشراء ——— */

/** مبلغ الشراء قبل التخفيض، بالدينار: من 1 إلى 9 999 999 (numeric(12, 3) في القاعدة) */
export const CARD_USE_MIN = 1
export const CARD_USE_MAX = 9_999_999

/** نفس الشراء (نفس البطاقة، نفس الشريك، نفس المبلغ) في دقيقتين = ضغطتين، سطر واحد */
export const CARD_USE_REPEAT_SECONDS = 120

/** يستنّى تأكيد الحريف · أكّدو · قال «موش أنا» */
export const CARD_USE_STATUSES = ['pending', 'confirmed', 'refused'] as const
export type CardUseStatus = (typeof CARD_USE_STATUSES)[number]
export const isCardUseStatus = (v: unknown): v is CardUseStatus => typeof v === 'string' && (CARD_USE_STATUSES as readonly string[]).includes(v)
export const isCardUseDecision = (v: unknown): v is 'confirmed' | 'refused' => v === 'confirmed' || v === 'refused'

export const CARD_USE_TONE: Record<CardUseStatus, 'gold' | 'green' | 'red'> = {
  pending: 'gold',
  confirmed: 'green',
  refused: 'red',
}

/**
 * المبلغ كيما يكتبو الشريك: «1250»، «1 250,500»، «1250.5»، «١٢٥٠». الفاصلة ولّا النقطة = الملّيمات (3 أرقام على
 * الأكثر)، والفراغ يفرّق الآلاف. خارج الحدود ولّا ملتبس («1.250,500») = غلطة.
 */
export function parseCardUseAmount(raw: string): number | 'invalid' {
  const v = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\s\u00A0\u202F]/g, '')
    .replace(/[٫,]/, '.')
  if (!/^\d{1,7}(\.\d{1,3})?$/.test(v)) return 'invalid'
  const n = Number(v)
  return n >= CARD_USE_MIN && n <= CARD_USE_MAX ? n : 'invalid'
}

/**
 * التخفيض بالملّيم: المبلغ × النسبة (رقم واحد بعد الفاصل)، مدوّر للملّيم الأقرب. «الحريف يخلّص» = المبلغ − التخفيض.
 * 1 250,500 × 10 % ← 125,050 والحريف يخلّص 1 125,450.
 */
export function cardUseSplit(amount: number, discount: number): { amount: number; saving: number; toPay: number } {
  const m = Math.round(amount * 1000)
  const d10 = Math.round(discount * 10)
  const saving = Math.round((m * d10) / 1000)
  return { amount: m / 1000, saving: saving / 1000, toPay: (m - saving) / 1000 }
}

/** عدّاد «وفّرت حتّى توّا»: الشراءات اللي أكّدها الحريف برك، بالملّيم باش ما يتجمّعش غلط الفاصل */
export function savedTotal(uses: readonly { status: string; saving: number }[]): number {
  return uses.reduce((sum, u) => sum + (u.status === 'confirmed' ? Math.round(u.saving * 1000) : 0), 0) / 1000
}

// ── القطعة الرابعة: الأرقام ────────────────────────────────────────────────────────────────────────────────────────

/** الفترة اللي تتحسب فيها الأرقام: هالشهر، هالعام، ولّا الكلّ */
export const CARD_PERIODS = ['month', 'year', 'all'] as const
export type CardPeriod = (typeof CARD_PERIODS)[number]
export const isCardPeriod = (v: unknown): v is CardPeriod => typeof v === 'string' && (CARD_PERIODS as readonly string[]).includes(v)

/** أوّل نهار في الفترة (بتوقيت تونس، YYYY-MM-DD)؛ null = من الأوّل */
export function cardPeriodStart(period: CardPeriod, today: string): string | null {
  if (period === 'month') return `${today.slice(0, 7)}-01`
  if (period === 'year') return `${today.slice(0, 4)}-01-01`
  return null
}

/** بداية نهار تونسي كوقت (تونس UTC+1 طول العام): باش نقارنو created_at */
export const tunisDayStart = (day: string): string => `${day}T00:00:00+01:00`

/** «تنتهي قريب» = صالحة وتوفى في الـ30 يوم الجايين (نهار اليوم داخل) */
export const CARD_SOON_DAYS = 30

/** نهار + n أيّام، YYYY-MM-DD (حساب بالـUTC باش ما يلعبش تغيير الساعة) */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** `source`: 'pack' = free with a partner's pack (12/12/2026); missing = paid */
type FigureCard = { status: string; paid_on: string; valid_until: string; price_ttc: number; vat_percent: number; source?: string }

export type CardFigures = {
  /** صالحة توّا (ما تهمّهاش الفترة) */
  active: number
  /** صالحة وتوفى في الـ30 يوم الجايين (ما تهمّهاش الفترة) */
  soon: number
  /** تباعت في الفترة (موش ملغاة) */
  sold: number
  /** تفعّلت في الفترة وتلغات من بعد (غلطة) */
  cancelled: number
  /** تجدّدت في الفترة (موش ملغاة) — التجديد (11/12/2026) */
  renewed: number
  /** «بطاقات اللّبنة» مجّانية مع باك، عطاتها شركة في الفترة (12/12/2026): موش في «تباعت» وموش في الفلوس */
  gifted: number
  /** الفلوس اللي تقبضت على اللي تباعو وتجدّدو: كلّ خلاص بالأداء اللي تسجّل عليه، والمجموع بالملّيم */
  ttc: number
  ht: number
  vat: number
}

/** خلاص تجديد للأرقام: نهارو، سومو، الأداء متاعو، وإذا البطاقة تلغات من بعد */
export type FigureRenewal = { paid_on: string; price_ttc: number; vat_percent: number; cancelled: boolean }

/**
 * أرقام البطاقات: الملغاة ما تتحسبش في الفلوس (تفعّلت غلط وتلغات). الخلاص الأوّل من البطاقة نفسها (سومها وأداؤها ما
 * يتبدّلوش)، والتجديدات تتزاد عليه من card_payments.
 */
export function cardFigures(cards: readonly FigureCard[], today: string, from: string | null, renewals: readonly FigureRenewal[] = []): CardFigures {
  const soonEnd = addDays(today, CARD_SOON_DAYS)
  let active = 0
  let soon = 0
  let sold = 0
  let cancelled = 0
  let ttc = 0
  let ht = 0
  let gifted = 0
  for (const card of cards) {
    if (cardState(card, today) === 'active') {
      active += 1
      if (card.valid_until <= soonEnd) soon += 1
    }
    if (from && card.paid_on < from) continue
    // a free card with a pack (12/12/2026): neither sold nor money
    if (card.source === 'pack') {
      if (card.status !== 'cancelled') gifted += 1
      continue
    }
    if (card.status === 'cancelled') {
      cancelled += 1
      continue
    }
    sold += 1
    const totals = orderTotals([{ quantity: 1, unit_price: Number(card.price_ttc) }], { tax_mode: 'TTC', vat_rate: Number(card.vat_percent) })
    ttc += Math.round(totals.ttc * 1000)
    ht += Math.round(totals.ht * 1000)
  }
  let renewed = 0
  for (const r of renewals) {
    if (r.cancelled || (from && r.paid_on < from)) continue
    renewed += 1
    const totals = orderTotals([{ quantity: 1, unit_price: Number(r.price_ttc) }], { tax_mode: 'TTC', vat_rate: Number(r.vat_percent) })
    ttc += Math.round(totals.ttc * 1000)
    ht += Math.round(totals.ht * 1000)
  }
  return { active, soon, sold, cancelled, renewed, gifted, ttc: ttc / 1000, ht: ht / 1000, vat: (ttc - ht) / 1000 }
}

// ── تجديد البطاقة (Saif 11/12/2026: «باهي ابدا بتجديد البطاقة») ─────────────────────────────────────────────────────

/** البطاقة تتجدّد من 30 يوم قبل ما توفى (وبعد ما توفى زادة). الملغاة لا */
export const CARD_RENEW_DAYS = 30

/** نهار يتحلّ فيه التجديد (30 يوم قبل ما توفى) */
export const renewOpensOn = (validUntil: string): string => addDays(validUntil, -CARD_RENEW_DAYS)

/** البطاقة تنجم تتجدّد اليوم؟ موش ملغاة، وتوفى في الـ30 يوم الجايين ولّا وفات */
export function cardRenewable(card: { status: string; valid_until: string }, today: string): boolean {
  return card.status === 'active' && card.valid_until <= addDays(today, CARD_RENEW_DAYS)
}

/**
 * العام الجديد: خلّص قبل ولّا نهار ما توفى ← يبدا النهار اللي بعد انتهاء القديمة (ما يخسر حتّى نهار)؛ خلّص بعد ما وفات ←
 * يبدا نهار الخلاص. ديما 12 شهر − نهار (cardValidUntil). القاعدة (renew_card) تثبّت نفس البداية.
 */
export function renewalPeriod(validUntil: string, paidOn: string): { from: string; until: string } {
  const from = paidOn <= validUntil ? addDays(validUntil, 1) : paidOn
  return { from, until: cardValidUntil(from) }
}

/** خلاص البطاقة: الأوّل نهار التفعيل، وكلّ تجديد */
export const CARD_PAYMENT_KINDS = ['first', 'renewal'] as const
export type CardPaymentKind = (typeof CARD_PAYMENT_KINDS)[number]

/** جواب renew_card في القاعدة */
export const RENEW_RESULTS = ['ok', 'same', 'cancelled', 'too_early', 'stale'] as const
export type RenewResult = (typeof RENEW_RESULTS)[number]
export const isRenewResult = (v: unknown): v is RenewResult => typeof v === 'string' && (RENEW_RESULTS as readonly string[]).includes(v)

/** البطاقات اللي توفى قريب، الأقرب الأوّل */
export function soonExpiring<T extends { status: string; valid_until: string }>(cards: readonly T[], today: string): T[] {
  const soonEnd = addDays(today, CARD_SOON_DAYS)
  return cards.filter((c) => cardState(c, today) === 'active' && c.valid_until <= soonEnd).sort((a, b) => a.valid_until.localeCompare(b.valid_until))
}

type FigureUse = { status: string; amount: number; saving: number }

export type UseFigures = { confirmed: number; pending: number; refused: number; sales: number; saved: number }

/** الشراءات بالبطاقة: العدد بالحالة، والمشتريات والتوفير المأكّدين بالملّيم */
export function useFigures(uses: readonly FigureUse[]): UseFigures {
  let confirmed = 0
  let pending = 0
  let refused = 0
  let sales = 0
  let saved = 0
  for (const u of uses) {
    if (u.status === 'pending') pending += 1
    else if (u.status === 'refused') refused += 1
    else if (u.status === 'confirmed') {
      confirmed += 1
      sales += Math.round(Number(u.amount) * 1000)
      saved += Math.round(Number(u.saving) * 1000)
    }
  }
  return { confirmed, pending, refused, sales: sales / 1000, saved: saved / 1000 }
}

export type PartnerLine = { supplierId: string | null; name: string; count: number; clients: number; sales: number; saved: number }

/** الشركاء اللي خدمو أكثر بالبطاقة: المأكّد برك، بالمبيعات ثمّ بالعدد. الحرفاء = بطاقات مختلفة */
export function partnerBoard(uses: readonly (FigureUse & { supplier_id: string | null; supplier_name: string; card_id: string })[]): PartnerLine[] {
  const by = new Map<string, { line: PartnerLine; cards: Set<string>; sales: number; saved: number }>()
  for (const u of uses) {
    if (u.status !== 'confirmed') continue
    const key = u.supplier_id ?? `name:${u.supplier_name}`
    let row = by.get(key)
    if (!row) {
      row = { line: { supplierId: u.supplier_id, name: u.supplier_name, count: 0, clients: 0, sales: 0, saved: 0 }, cards: new Set(), sales: 0, saved: 0 }
      by.set(key, row)
    }
    row.line.count += 1
    row.cards.add(u.card_id)
    row.sales += Math.round(Number(u.amount) * 1000)
    row.saved += Math.round(Number(u.saving) * 1000)
  }
  return [...by.values()]
    .map((r) => ({ ...r.line, clients: r.cards.size, sales: r.sales / 1000, saved: r.saved / 1000 }))
    .sort((a, b) => b.sales - a.sales || b.count - a.count || a.name.localeCompare(b.name))
}

/** أرقام الشريك في فضاءو: شراءاتو المأكّدة، مبيعاتو، التخفيض اللي عطاه، وقدّاش من حريف (بطاقة) */
export function partnerFigures(uses: readonly (FigureUse & { card_id: string })[]): { count: number; sales: number; saved: number; clients: number } {
  const f = useFigures(uses)
  const clients = new Set(uses.filter((u) => u.status === 'confirmed').map((u) => u.card_id)).size
  return { count: f.confirmed, sales: f.sales, saved: f.saved, clients }
}

/** «البطاقة رجّعت سومها» كي التوفير المأكّد يوصل سومها ولّا يفوتو */
export const cardPaidBack = (saved: number, price: number): boolean => price > 0 && Math.round(saved * 1000) >= Math.round(price * 1000)

/**
 * قسم البطاقة في الصفحة الأولى (Saif 11/12/2026): قدّاش من شريك حقيقي (موش «مثال») يعطي تخفيض، وأكبر تخفيض عندهم.
 * «مثال» ما يتحسبش، باش الرقم ما يكذبش.
 */
export function cardOfferSummary(partners: readonly { discount: number; example: boolean }[]): { count: number; best: number } {
  const real = partners.filter((p) => !p.example)
  return { count: real.length, best: real.reduce((max, p) => Math.max(max, p.discount), 0) }
}

// ── «بطاقات اللّبنة» مجّانية مع الباك (صاحب المشروع 12/12/2026: «هو ياخذهم ويعطيهم للي يحب يستعملوه، تخرجوا باسمه …
// البنوك لا … تتجدد مع الباك») ───────────────────────────────────────────────────────────────────────────────

/** قدّاش من بطاقة مجّانية يعطي الشريك: عدد باكو الجاري؛ البنك لا، والمستوى المجّاني لا */
export function packCardAllowance(pack: { free_cards?: number | null; is_free?: boolean | null } | null, trade: string | null | undefined): number {
  if (!pack || pack.is_free || trade === 'banque') return 0
  return Math.max(0, Math.trunc(Number(pack.free_cards ?? 0)) || 0)
}

/** البطاقات المجّانية اللي تحسب في العدد: موش ملغاة وما وفاتش */
export function packCardsUsed(cards: readonly { status: string; valid_until: string }[], today: string): number {
  return cards.filter((c) => cardState(c, today) === 'active').length
}

/** البطاقة المجّانية صالحة حتّى يوفى الباك الجاري (على الأقلّ غدوة: valid_until > paid_on)؛ باك بلا نهاية: 12 شهر */
export function packCardUntil(endsOn: string | null | undefined, today: string): string {
  if (!endsOn) return cardValidUntil(today)
  return endsOn > today ? endsOn : addDays(today, 1)
}

/** نتيجة give_pack_card */
export const isGiftResult = (v: unknown): v is 'ok' | 'full' => v === 'ok' || v === 'full'
