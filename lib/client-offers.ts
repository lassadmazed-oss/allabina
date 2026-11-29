/**
 * عرض الأشغال للحريف (صاحب المشروع، 21/11/2026: «العرض في حساب الحريف»).
 *
 * العرض = إصدار مصادَق عليه من ديفي مشروع المطلب، يبعثه من له قرار المطالب، ويراه الحريف
 * في حسابه كما يُطبع، فيقبله أو يبعث ملاحظاته. القواعد نفسها محروسة في القاعدة
 * (الترحيل 20261214090000_offre_client.sql)؛ هذا الملفّ يعطي الشاشات نفس الجواب.
 */

export const OFFER_STATUSES = ['sent', 'accepted', 'declined', 'replaced', 'withdrawn'] as const
export type OfferStatus = (typeof OFFER_STATUSES)[number]

export const isOfferStatus = (v: unknown): v is OfferStatus => typeof v === 'string' && (OFFER_STATUSES as readonly string[]).includes(v)

/** أنواع سطور تاريخ المطلب التي يكتبها العرض — يراها الحريف أيضاً */
export const OFFER_HISTORY_KINDS = ['offer_sent', 'offer_accepted', 'offer_declined', 'offer_withdrawn'] as const

/** أقلّ طول لملاحظات الحريف حين لا يقبل (نفس الحدّ في القاعدة) */
export const OFFER_NOTE_MIN = 3
export const OFFER_TEXT_MAX = 1000

/** «2026-11-30» صالح؟ — اليوم نفسه صالح، وما قبله لا */
export function offerExpired(validUntil: string | null, today: string): boolean {
  return validUntil !== null && validUntil < today
}

/**
 * هل ينجّم الحريف يجاوب توّا؟ العرض ينتظر الجواب، لم تنته صلاحيته، وإصداره ما زال
 * مصادَقاً عليه (لم يؤرشفه الفريق بعد الإرسال).
 */
export function canRespond(offer: { status: string; valid_until: string | null }, versionStatus: string, today: string): boolean {
  return offer.status === 'sent' && !offerExpired(offer.valid_until, today) && versionStatus === 'validated'
}

/** تاريخ «صالح حتّى» من الاستمارة: فارغ = بلا تاريخ؛ غير ذلك يوم بصيغة 2026-11-30 لا يسبق اليوم */
export function parseValidUntil(raw: string, today: string): { ok: true; value: string | null } | { ok: false } {
  const v = raw.trim()
  if (!v) return { ok: true, value: null }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) return { ok: false }
  if (v < today) return { ok: false }
  return { ok: true, value: v }
}

/** «مدّة الإنجاز» بالأيّام (29/11/2026): يكتبها الفريق قبل ما يبعث — نفس الحدود في القاعدة */
export const OFFER_DURATION_MAX = 3650

/** خانة المدّة: عدد أيّام صحيح من 1 لـ 3650، وإلّا null */
export function parseDurationDays(raw: string): number | null {
  const v = raw.trim()
  if (!/^\d{1,4}$/.test(v)) return null
  const n = Number(v)
  return n >= 1 && n <= OFFER_DURATION_MAX ? n : null
}

/** رسالة القاعدة ← رمز الخطأ في القاموس */
export function offerError(message: string): string {
  if (message.includes('duration is required')) return 'offer_duration_required'
  if (message.includes('request is closed')) return 'offer_request_closed'
  if (message.includes('needs a validated estimate')) return 'offer_not_validated'
  if (message.includes('not for this request')) return 'offer_wrong_project'
  if (message.includes('validity date')) return 'offer_validity_past'
  if (message.includes('offer is closed')) return 'offer_closed'
  if (message.includes('has expired')) return 'offer_expired'
  if (message.includes('no longer valid')) return 'offer_stale'
  if (message.includes('unconfirmed prices')) return 'offer_prices_unconfirmed'
  if (message.includes('a note is needed')) return 'offer_note_required'
  if (message.includes('not found')) return 'not_found'
  return 'generic'
}
