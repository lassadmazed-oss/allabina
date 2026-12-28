import { fillText, formatDate, formatMoney, formatSignedMoney, isolate, ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { primeDict } from '@/lib/i18n/prime'
import { isTrialCode } from '@/lib/partners'

/**
 * الإشعارات داخل المنصّة — نصّها ورابطها (المرحلة الثانية من خطّة 21/11/2026: «بوب اب بتاع
 * النوتيفيكاسيون … يحلّ هو البلاتفورم يلقاها»).
 *
 * الإشعار يُكتب في القاعدة بنوعه ومعطياته (المرجع، الاسم…) ورابطه بلا لغة؛ وهنا تُكتب الجملة
 * بلغة القارئ. المراجع تُعرض وحدها معزولة (`ref`)، لا داخل الجملة: لا رقم ينقلب.
 */

export const STAFF_NOTIFICATION_KINDS = [
  'staff.request_new',
  'staff.offer_answered',
  'staff.complement',
  'staff.pro_application',
  'staff.ad_request',
  'staff.report_submitted',
  'staff.estimate_submitted',
  'staff.partner_signup',
  'staff.pack_request',
  'staff.partner_lead',
  'staff.password_reset',
  // حريف فتح حسابه بنفسه (كود SMS، 23/11/2026): الفريق يعرف بيه من أوّل لحظة
  'staff.citizen_new',
  // طلب سلعة من حضيرة ينتظر من يصادق على الشراءات (24/11/2026)
  'staff.site_need',
  // سلعة سُجّل استلامها في الحضيرة: لمن يحرّر الطلبيات (25/11/2026)
  'staff.site_delivery',
  // طلب نقلة من حضيرة ينتظر من يقرّر في النقلة (25/11/2026)
  'staff.site_transport',
  // مهام المعماريين (25/11/2026): عرض وصل، اعتذار، خدمة تسلّمت — لمن يكلّف المعماريين
  'staff.mission',
  // «مشكل أو حاجة ناقصة؟» في تقرير اليوم: للإدارة من وقتو، بنصّو (28/11/2026، «ابعث لي دي نوتيفيكاسيون»)
  'staff.report_issue',
  // سلعة الحضيرة تصادق عليها: للّي يعملو طلبات الشراء (إشعارات الحضيرة، 28/11/2026)
  'staff.site_need_approved',
  // الشراءات والفلوس (الدفعة الثانية، 28/11/2026): طلب شراء يستنّى المصادقة، تصادق ← الطلبية، فاتورة ← الخلاص
  'staff.purchase_submitted',
  'staff.purchase_validated',
  'staff.invoice_recorded',
  // الشركاء (الدفعة الثالثة، 28/11/2026): اللي يقترحو الشريك يوصل للّي يقرّر
  'staff.price_proposed',
  'staff.material_proposed',
  'staff.article_pending',
  'staff.banner_pending',
  'staff.model_submitted',
  // الحرفاء والديفي (الدفعة الرابعة، 28/11/2026)
  'staff.client_document',
  'staff.estimate_validated',
  'staff.metre_validated',
  // الحسابات والمتابعة (الدفعة الخامسة، 28/11/2026)
  'staff.prospect_referred',
  'staff.story_media',
  // طلب عهدة من الحضيرة (30/11/2026): للّي يعطي العهدة، والرابط شاشة القرار
  'staff.site_advance_request',
  // خدّامة الحضيرة (30/11/2026): خدّام خدم وأجرتو ناقصة، نهار فات بلا تقرير — للإدارة
  'staff.site_worker_no_rate',
  'staff.site_no_report',
  // «احجز استشارة» من نتيجة الحاسبة (05/12/2026): للّي يتبعو المطالب
  'staff.consultation',
] as const

/** إشعارات ردود طلبات التسعيرة (تفاصيل / بديل / اعتذار وردّ الفريق) */
export const RFQ_NOTIFICATION_KINDS = ['staff.rfq_response', 'rfq_team_reply'] as const

/**
 * إشعارات الحضيرة لشخص بعينو (28/11/2026، «ديما تجي نوتيفيكاسيون أي حاجة»): التقرير رجع ولّا تصادق عليه،
 * مهمّة تعطاتلو ولّا كملت، تزاد لفريق، تسبقة باسمو.
 */
export const SITE_PERSON_NOTIFICATION_KINDS = ['site_report_returned', 'site_report_validated', 'site_task_assigned', 'site_task_done', 'site_member_added', 'site_advance_given', 'site_advance_refused', 'site_pay_day', 'site_worker_rate_changed', 'site_worker_paid_office', 'site_float_returned'] as const

/** الشراءات والفلوس لشخص بعينو (الدفعة الثانية): القرار في طلبو، عرض سوم، المشروع؛ وللمزوّد: طلبية تلغات، فاتورتو تخلّصت */
export const MONEY_PERSON_NOTIFICATION_KINDS = ['purchase_decided', 'purchase_quote_received', 'project_lead_assigned', 'order_cancelled', 'invoice_paid'] as const

/** للشريك (الدفعة الثالثة): القرار في سومو، منتجو، اختيارو، شعارو، تصميمو؛ حسابو؛ الباك؛ وثائق المهمّة */
export const PARTNER_PERSON_NOTIFICATION_KINDS = ['price_decided', 'material_decided', 'article_decided', 'banner_decided', 'partner_status', 'partner_verified', 'pack_subscribed', 'pack_invoice_paid', 'model_decided', 'mission_documents_shared'] as const

/** الحرفاء والديفي لشخص بعينو (الدفعة الرابعة): مطلب تعطاه، وثيقة في ملفّ الحريف، عرض تسحب، القرار في ديفيه */
export const CLIENT_PERSON_NOTIFICATION_KINDS = ['request_assigned', 'client_document_added', 'offer_withdrawn', 'estimate_decided', 'lead_replied'] as const

/** الحسابات والمتابعة لشخص بعينو (الدفعة الخامسة): حقوقو، فضاء الإدارة، شركات المتابعة */
export const ACCOUNT_PERSON_NOTIFICATION_KINDS = ['account_rights_changed', 'admin_opened', 'admin_closed', 'prospect_assigned', 'prospect_signed_up'] as const

/** القرار في حاجة اقترحها الشريك: الجملة حسب الحالة («تصادق»، «تنشر»، «ترفض») */
const DECIDED_KEYS: Record<string, Record<string, string>> = {
  price_decided: { validated: 'price_validated_mine', refused: 'price_refused_mine' },
  material_decided: { validated: 'material_validated_mine', refused: 'material_refused_mine' },
  article_decided: { published: 'article_published_mine', refused: 'article_refused_mine' },
  banner_decided: { published: 'banner_published_mine', refused: 'banner_refused_mine' },
  model_decided: { published: 'model_published_mine', refused: 'model_refused_mine' },
  partner_status: { active: 'partner_activated', suspended: 'partner_suspended', rejected: 'partner_rejected' },
  // قصّة النجاح متاع العون (11/12/2026): المدير قبلها ولّا رجّعها بسبب
  prospect_story_decided: { approved: 'prospect_story_approved', returned: 'prospect_story_returned' },
}

/** الحالات اللي يتزاد فيها السبب للجملة: رفض حاجة اقترحها، ولّا رفض طلب شركتو */
const REASON_STATUSES = new Set(['refused', 'rejected', 'returned'])

/**
 * «اعمل إشعار للشريك كي يترفض طلبو» (03/12/2026): نفس نوع «حالة حسابك» بحالة «rejected»، باسم الشركة والسبب
 * (مقصوص كيف بقيّة الرفض، 160 حرف).
 */
export function partnerRejectedPayload(ref: string | null, company: string | null, reason: string): Record<string, string | null> {
  return { ref, status: 'rejected', name: company, note: reason.trim().slice(0, 160) }
}

/**
 * «اعمل إشعار للفريق كي الشريك يعاود يبعث» (04/12/2026): نفس نوع «شريك جديد سجّل» (نفس الطريق: اللي يقبلو الشركاء)،
 * و«resubmitted» يبدّل الجملة لـ«شريك صلّح وعاود بعث طلبو».
 */
export function partnerResubmittedPayload(ref: string | null, company: string | null): Record<string, string | number | null> {
  return { ref, name: company, resubmitted: 1 }
}

export const PARTNER_NOTIFICATION_KINDS = ['partner.lead', 'partner.chosen', 'partner.mission'] as const

export type NotificationRow = {
  id: number
  kind: string
  request_id: string | null
  payload: Record<string, string | number | null | undefined>
  link: string | null
  read_at: string | null
  /** طلعت في النافذة مرّة (29/11/2026): ما تطلعش وحدها مرّة أخرى */
  seen_at?: string | null
  created_at: string
}

/** سطر جاهز للعرض: الجملة، المرجع وحده، والرابط بلغة القارئ */
export type NotificationLine = { id: number; text: string; ref: string | null; href: string | null; read: boolean; seen: boolean; at: string }

/** رابط الإشعار بلا ?… ولا #… — باش يتقارن بالصفحة اللي هو فيها (29/11/2026) */
export const pagePath = (href: string): string => href.split(/[?#]/)[0]

/**
 * طلب السلعة وطلب النقلة (03/12/2026، «كي ننزل على طلب السلعة يهزني طول طلب السلعة»): الرابط المكتوب في القاعدة
 * قائمة («/admin/achats#besoins») ولّا صفحة الحضيرة. كي يتقرا الإشعار، الطلب يتلقى بمرجعو (فريد) والرابط يولّي
 * شاشتو هو (lib/notification-queries.ts · withPreciseLinks) — للإشعارات القديمة زادة، بلا ترحيل.
 */
export const NEED_NOTIFICATION_KINDS: ReadonlySet<string> = new Set(['staff.site_need', 'staff.site_need_approved', 'site_need_decided'])
export const TRANSPORT_NOTIFICATION_KINDS: ReadonlySet<string> = new Set(['staff.site_transport', 'site_transport_decided'])

/** شاشة الطلب بلا لغة (localizedLink يزيدها) — كيما روابط القاعدة */
export const needLink = (t: { id: string; project_id: string }): string => `/admin/chantiers/${t.project_id}/besoin/${t.id}`
export const transportLink = (t: { id: string; project_id: string }): string => `/admin/chantiers/${t.project_id}/transport/${t.id}`

/** مرجع الطلب اللي يتحكى عليه الإشعار، كان من النوعين — وإلّا null */
export function requestRefOf(n: Pick<NotificationRow, 'kind' | 'payload'>): { table: 'site_needs' | 'site_transports'; ref: string } | null {
  const ref = n.payload?.ref
  if (typeof ref !== 'string' || !ref.trim()) return null
  if (NEED_NOTIFICATION_KINDS.has(n.kind)) return { table: 'site_needs', ref }
  if (TRANSPORT_NOTIFICATION_KINDS.has(n.kind)) return { table: 'site_transports', ref }
  return null
}

/**
 * العناوين القديمة (Saif، 17/12/2026: «احنا شركة خاصّة» — «citoyen» ← «client»): القاعدة تكتب في الإشعارات روابط
 * «/citoyen/…» (المحفّزات القديمة، والإشعارات اللي تبعثت قبل). الجرس يفتح العنوان الجديد ديراكت، بلا تحويل زايد
 * (next.config.mjs يحوّل اللي يجي من برّا: الإيميلات، الـSMS، المفضّلات).
 */
export const renamedPath = (path: string): string =>
  path.replace(/^\/citoyen(?=[/?#]|$)/, '/client').replace(/^\/admin\/citoyens(?=[/?#]|$)/, '/admin/clients')

/** رابط بلا لغة ← بلغة القارئ. لا رابط خارجي، ولا رابط لا يبدأ بـ/ */
export function localizedLink(link: string | null, locale: string): string | null {
  if (!link || !/^\/[a-z]/.test(link) || link.includes('//')) return null
  return `/${locale}${renamedPath(link)}`
}

export function notificationLine(n: NotificationRow, t: Dict, locale: string): NotificationLine {
  const k = t.notify.kinds as Record<string, string>
  const p = n.payload ?? {}
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null)
  let text = k[n.kind] ?? k.generic
  let ref: string | null = str(p.ref)
  // الإشعارات القديمة (قبل هذه المرحلة) بلا رابط: نفس روابطها في فضاءاتها
  let link = n.link
  switch (n.kind) {
    // «بطاقة اللّبنة»، القطعة الثانية (11/12/2026): الفريق فعّل بطاقة الحريف — الرقم بعد الجملة
    case 'card_activated': {
      // التجديد (11/12/2026): نفس النوع، «تجدّدت» عوض «تفعّلت»
      if (str(p.event) === 'renewed' && k.card_renewed) text = k.card_renewed
      const number = str(p.number)
      if (number) text = `${text}: ${ltr(number)}`
      link ??= '/client/carte'
      break
    }
    // القطعة الثالثة: شريك سجّل شراء ← الحريف يأكّد (اسم الشركة بعد الجملة)
    case 'card_use': {
      const who = str(p.name)
      if (who) text = `${text}: ${who}`
      link ??= '/client/carte'
      break
    }
    // الحريف جاوب ← الشريك: الحدث يختار الجملة، ورقم البطاقة بعدها
    case 'card_use_decided': {
      const event = str(p.event)
      if (event && k[`card_use_${event}`]) text = k[`card_use_${event}`]
      const number = str(p.number)
      if (number) text = `${text}: ${ltr(number)}`
      link ??= '/fournisseur/carte'
      break
    }
    case 'request_status': {
      const status = str(p.status)
      text = `${k.request_status}: ${status ? ((t.requests.status as Record<string, string>)[status] ?? status) : ''}`
      link ??= n.request_id ? `/client/demandes/${n.request_id}` : null
      break
    }
    case 'details_request':
      link ??= n.request_id ? `/client/demandes/${n.request_id}#complement` : null
      break
    case 'client_offer':
      link ??= n.request_id ? `/client/demandes/${n.request_id}#offre` : null
      break
    case 'staff.offer_answered':
      text = p.status === 'accepted' ? k.offer_accepted : k.offer_declined
      break
    // تكليف بقصّة نجاح (25/11/2026): بوقته إن حُدّد
    case 'story_mission': {
      const shift = str(p.shift)
      const shifts = t.chantier.storyTeam.shifts as Record<string, string>
      if (shift && shift !== 'any' && shifts[shift]) text = `${text} — ${shifts[shift]}`
      break
    }
    // «حضيرتك» (29/11/2026): تقرير صادقت عليه الإدارة ← الحريف، بنهارو (20270210090000_notif_client_rapport.sql)
    case 'client_site_report': {
      const day = str(p.date)
      if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) text = `${text} — ${formatDate(day)}`
      link ??= n.request_id ? `/client/demandes/${n.request_id}/chantier` : null
      break
    }
    // إشعارات الحضيرة (28/11/2026): الحضيرة دايماً، وما يلزم باش يتفهم من غير ما يتحلّ
    case 'site_report_returned':
    case 'site_report_validated':
    case 'site_member_added':
    case 'staff.site_need_approved':
    case 'site_task_done':
    case 'site_advance_given': {
      const site = str(p.site)
      if (site) text = `${text} — ${site}`
      if (n.kind === 'site_report_returned' && str(p.note)) text = `${text}: «${str(p.note)}»`
      if (n.kind === 'site_member_added') {
        const role = (t.chantier.siteRoles as Record<string, string>)[str(p.role) ?? '']
        if (role) text = `${text} (${role})`
      }
      if (n.kind === 'site_task_done') {
        if (str(p.title)) text = `${text}: «${str(p.title)}»`
        if (str(p.name)) text = `${text} · ${str(p.name)}`
      }
      if (n.kind === 'site_advance_given' && typeof p.amount === 'number') text = `${text}: ${formatMoney(p.amount, locale as Locale)}`
      if (n.kind === 'site_task_done' || n.kind === 'site_member_added') ref = null
      break
    }
    // الشركاء (الدفعة الثالثة، 28/11/2026): اسم الحاجة بلغة القارئ
    case 'staff.price_proposed':
    case 'staff.material_proposed':
    case 'staff.article_pending':
    case 'staff.model_submitted':
    case 'staff.banner_pending': {
      const company = str(p.company) ?? (n.kind === 'staff.banner_pending' ? str(p.name) : null)
      const name = n.kind === 'staff.banner_pending' ? str(p.text) : (locale === 'fr' ? str(p.name_fr) : null) ?? str(p.name)
      if (company) text = `${text}: ${company}`
      if (name) text = n.kind === 'staff.banner_pending' ? `${text} — «${name}»` : `${text} — ${name}`
      break
    }
    case 'price_decided':
    case 'material_decided':
    case 'article_decided':
    case 'banner_decided':
    case 'model_decided':
    case 'prospect_story_decided':
    case 'partner_status': {
      const key = DECIDED_KEYS[n.kind]?.[str(p.status) ?? '']
      if (key && k[key]) text = k[key]
      const name = (locale === 'fr' ? str(p.name_fr) : null) ?? str(p.name)
      if (name) text = `${text} — ${name}`
      if (REASON_STATUSES.has(str(p.status) ?? '') && str(p.note)) text = `${text}: «${str(p.note)}»`
      break
    }
    case 'pack_subscribed':
    case 'pack_invoice_paid': {
      const pack = (locale === 'fr' ? str(p.pack_fr) : null) ?? str(p.pack)
      if (pack) text = `${text}: ${pack}`
      if (n.kind === 'pack_invoice_paid' && typeof p.amount === 'number') text = `${text} — ${formatMoney(p.amount, locale as Locale)}`
      break
    }
    // «التجربة 3 شهور» (14/12/2026): قبل ما توفى بـ15 يوم — للشركة، وللعون المسؤول عليها (باسمها)
    case 'trial_ending':
    case 'prospect_trial_ending': {
      const name = str(p.name)
      if (n.kind === 'prospect_trial_ending' && name) text = `${text}: ${name}`
      const until = str(p.until)
      if (until && /^\d{4}-\d{2}-\d{2}$/.test(until)) text = `${text} — ${formatDate(until)}`
      break
    }
    case 'mission_documents_shared': {
      const title = str(p.title)
      if (title) text = `${text}: ${title}`
      break
    }
    // الحسابات والمتابعة (الدفعة الخامسة، 28/11/2026)
    case 'prospect_assigned': {
      const count = typeof p.count === 'number' ? p.count : Number(p.count ?? 1)
      text = count > 1 ? `${count} ${k.prospects_assigned}` : text
      if (count <= 1 && str(p.name)) text = `${text}: ${str(p.name)}`
      if (count > 1) ref = null
      break
    }
    // قصّة نجاح جديدة من عون (11/12/2026): الشركة وشكون كتبها
    case 'staff.prospect_story': {
      const name = str(p.name)
      if (name) text = `${text}: ${name}`
      if (str(p.by)) text = `${text} — ${str(p.by)}`
      break
    }
    // سطر يدوي في البريم (11/12/2026): الوحدة × العدد، المبلغ، والسبب
    case 'prime_line_added': {
      const unit = (locale === 'fr' ? str(p.unit_fr) : null) ?? str(p.unit)
      if (unit) text = `${text}: ${unit}${typeof p.quantity === 'number' ? ` × ${p.quantity}` : ''}`
      if (typeof p.amount === 'number' && p.amount > 0) text = `${text} (${formatMoney(p.amount, locale as Locale)})`
      if (str(p.note)) text = `${text} · «${str(p.note)}»`
      break
    }
    // كشف البريم (القطعة 3أ، 11/12/2026): الثلاثي، والمبلغ (المجموع ولّا متاع الموظّف)
    case 'staff.prime_closed':
    case 'staff.prime_approved':
    case 'prime_approved':
    case 'prime_paid': {
      const m = /^(\d{4})-Q([1-4])$/.exec(str(p.quarter) ?? '')
      if (m) text = `${text}${locale === 'fr' ? '\u202F' : ''}: ${fillText(primeDict(locale as Locale).quarterName[Number(m[2]) as 1 | 2 | 3 | 4], { y: m[1] })}`
      const amount = typeof p.amount === 'number' ? p.amount : typeof p.total === 'number' ? p.total : null
      if (amount != null && amount > 0) text = `${text} (${formatMoney(amount, locale as Locale)})`
      break
    }
    // البريم، القطعة 3ب: «تصحيح في بريمك: PK-0012 · الثلاثي الأوّل 2027 (−36,000 د.ت)»
    case 'prime_correction': {
      const label = str(p.label)
      const m = /^(\d{4})-Q([1-4])$/.exec(str(p.origin) ?? '')
      const what = [label ? isolate(label) : null, m ? fillText(primeDict(locale as Locale).quarterName[Number(m[2]) as 1 | 2 | 3 | 4], { y: m[1] }) : null].filter(Boolean).join(' · ')
      if (what) text = `${text}${locale === 'fr' ? '\u202F' : ''}: ${what}`
      if (typeof p.amount === 'number' && p.amount !== 0) text = `${text} (${formatSignedMoney(p.amount, locale as Locale)})`
      break
    }
    // «أخبار الفريق» (12/12/2026): بداية الخبر بعد الجملة؛ الضغط يحلّ الخبر بعينو
    case 'team_news': {
      const excerpt = str(p.excerpt)
      if (excerpt) text = `${text}${locale === 'fr' ? '\u202F' : ''}: ${excerpt}`
      link ??= '/admin/equipe/akhbar'
      break
    }
    // مهمّة من الإدارة للعون (11/12/2026): الشركة، النهار والساعة، وكلمة الإدارة
    case 'prospect_mission': {
      const name = str(p.name)
      if (name) text = `${text}: ${name}`
      const day = str(p.day)
      const time = str(p.time)
      if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) text = `${text} — ${formatDate(day)}${time && /^\d{2}:\d{2}/.test(time) ? ` ${time.slice(0, 5)}` : ''}`
      if (str(p.note)) text = `${text} · «${str(p.note)}»`
      break
    }
    case 'prospect_signed_up':
    case 'staff.prospect_referred': {
      const name = str(p.name)
      if (name) text = `${text}: ${name}`
      if (n.kind === 'staff.prospect_referred' && str(p.by)) text = `${text} — ${str(p.by)}`
      break
    }
    // طلب العهدة (30/11/2026): المبلغ والحضيرة وشكون؛ والرفض بسببو
    case 'staff.site_advance_request':
    case 'site_advance_refused': {
      if (typeof p.amount === 'number') text = `${text}: ${formatMoney(p.amount, locale as Locale)}`
      const site = str(p.site)
      if (site) text = `${text} — ${site}`
      if (n.kind === 'staff.site_advance_request' && str(p.name)) text = `${text} · ${str(p.name)}`
      if (n.kind === 'site_advance_refused' && str(p.note)) text = `${text}: «${str(p.note)}»`
      break
    }
    // خدّامة الحضيرة وخلاص السبت (30/11/2026)
    case 'staff.site_worker_no_rate':
    case 'site_worker_rate_changed':
    case 'staff.site_no_report':
    case 'site_pay_day':
    // كشف الحساب (30/11/2026): المكتب خلّص خدّام، رجوع فلوس من العهدة
    case 'site_worker_paid_office':
    case 'site_float_returned': {
      // تسبقة من المكتب (04/12/2026): نفس الإشعار، بنصّ التسبقة
      if (n.kind === 'site_worker_paid_office' && p.kind === 'advance') text = t.chantier.pay.officeAdvanced
      if (str(p.name)) text = `${text}: ${str(p.name)}`
      if (n.kind === 'site_worker_rate_changed' && typeof p.rate === 'number') text = `${text} (${formatMoney(p.rate, locale as Locale)})`
      if ((n.kind === 'site_worker_paid_office' || n.kind === 'site_float_returned') && typeof p.amount === 'number') text = `${text}: ${formatMoney(p.amount, locale as Locale)}`
      const site = str(p.site)
      if (site) text = `${text} — ${site}`
      const day = str(p.date)
      if (n.kind === 'staff.site_no_report' && day && /^\d{4}-\d{2}-\d{2}$/.test(day)) text = `${text} · ${formatDate(day)}`
      break
    }
    case 'staff.story_media': {
      const site = str(p.site)
      if (site) text = `${text} — ${site}`
      break
    }
    // الحرفاء والديفي (الدفعة الرابعة، 28/11/2026)
    case 'request_assigned':
    case 'staff.client_document':
    case 'client_document_added': {
      const name = str(p.name)
      const title = str(p.title)
      if (name) text = `${text}: ${name}`
      if (title) text = `${text}${name ? ' — ' : ': '}«${title}»`
      break
    }
    case 'estimate_decided':
    case 'staff.estimate_validated':
    case 'staff.metre_validated': {
      if (n.kind === 'estimate_decided') text = p.status === 'validated' ? k.estimate_validated_mine : p.status === 'refused' ? k.estimate_refused_mine : text
      const title = str(p.title)
      const site = str(p.site)
      if (title) text = `${text}: ${title}`
      if (site) text = `${text} — ${site}`
      if (n.kind === 'estimate_decided' && p.status === 'refused' && str(p.note)) text = `${text}: «${str(p.note)}»`
      break
    }
    // V4 (07/12/2026): الشريك جاوب على مطلب الحريف من المنصّة (الشركة، السوم، المدّة)
    case 'lead_replied': {
      const company = str(p.company)
      if (company) text = `${text}: ${company}`
      if (typeof p.price === 'number') text = `${text} — ${formatMoney(p.price, locale as Locale)}`
      if (typeof p.delay_days === 'number') text = `${text} · ${fillText(k.lead_replied_days, { n: String(p.delay_days) })}`
      break
    }
    // V4 (09/12/2026): الحريف بعث اختيارات التشطيبات لمطلبه (20270412090000_v4_notif_choices_sent.sql)
    case 'staff.choices_sent': {
      const name = str(p.name)
      if (name) text = `${text}: ${name}`
      if (typeof p.total === 'number' && p.total > 0) text = `${text} — ${formatMoney(p.total, locale as Locale)}`
      break
    }
    // الشراءات والفلوس (الدفعة الثانية، 28/11/2026)
    case 'staff.purchase_submitted':
    case 'staff.purchase_validated':
    case 'project_lead_assigned': {
      const site = str(p.site)
      if (site) text = `${text} — ${site}`
      if (n.kind === 'staff.purchase_submitted' && typeof p.amount === 'number') text = `${text}: ${formatMoney(p.amount, locale as Locale)}`
      break
    }
    case 'purchase_decided': {
      text = p.status === 'validated' ? k.purchase_validated_mine : p.status === 'refused' ? k.purchase_refused_mine : text
      const site = str(p.site)
      if (site) text = `${text} — ${site}`
      if (p.status === 'refused' && str(p.note)) text = `${text}: «${str(p.note)}»`
      break
    }
    case 'purchase_quote_received': {
      const company = str(p.company)
      const site = str(p.site)
      if (company) text = `${text}: ${company}`
      if (site) text = `${text} — ${site}`
      ref = str(p.request_ref) ?? ref
      break
    }
    case 'staff.invoice_recorded':
    case 'invoice_paid': {
      const company = str(p.company)
      if (company) text = `${text}: ${company}`
      if (typeof p.amount === 'number') text = `${text}${company ? ' — ' : ': '}${formatMoney(p.amount, locale as Locale)}`
      break
    }
    // مهامّ جديدة: وحدة بعنوانها، ولّا عددها كي تتحمّل مع بعضها
    case 'site_task_assigned': {
      const count = typeof p.count === 'number' ? p.count : Number(p.count ?? 1)
      const site = str(p.site)
      const title = str(p.title)
      text = count > 1 ? `${count} ${k.site_tasks_assigned}` : text
      if (site) text = `${text} — ${site}`
      if (count <= 1 && title) text = `${text}: «${title}»`
      ref = null
      break
    }
    // مشكل في تقرير اليوم: الحضيرة ونصّ المشكل في الجملة، باش يتقرا من غير ما يتحلّ التقرير
    case 'staff.report_issue': {
      const site = str(p.site)
      const issue = str(p.issue)
      if (site) text = `${text} — ${site}`
      if (issue) text = `${text}: «${issue}»`
      break
    }
    // استلامٌ من الحضيرة: الطلبية وصلت كاملة، أو جزء منها
    case 'staff.site_delivery': {
      if (p.status !== 'received') text = k.site_delivery_partial
      // «أخذت السلعة وخلّصت من عهدتي» (الشراءات 3ب-1، 11/12/2026): شكون خلّص، الشركة، والمبلغ
      const paid = typeof p.paid === 'number' ? p.paid : Number(p.paid)
      if (p.paid !== undefined && Number.isFinite(paid) && paid > 0) {
        text = fillText(k.site_delivery_float, { by: str(p.by) ?? '—', supplier: str(p.supplier) ?? '—' })
        text = `${text}${locale === 'fr' ? '\u202F' : ''}: ${formatMoney(paid, locale as Locale)}`
      }
      break
    }
    // القرار في طلب سلعة: لصاحب الطلب
    // والشركة اللي تختارت (الشراءات، القطعة 3أ، 11/12/2026): «امشي خوذ …» ولّا «جاية من …» باسمها
    case 'site_need_decided': {
      const supplier = str(p.supplier)
      if (p.status === 'pickup' || p.status === 'coming') text = `${p.status === 'pickup' ? k.site_need_pickup : k.site_need_coming}${supplier ? ` ${supplier}` : ''}`
      else text = p.status === 'approved' ? k.site_need_approved : k.site_need_refused
      break
    }
    // والقرار في طلب نقلة
    case 'site_transport_decided':
      text = p.status === 'approved' ? k.site_transport_approved : k.site_transport_refused
      break
    case 'staff.partner_signup':
    case 'staff.pack_request':
    case 'staff.pro_application':
    case 'staff.ad_request':
    case 'staff.partner_lead':
    case 'staff.consultation':
    // «بطاقة اللّبنة» (11/12/2026): الاسم بعد الجملة، بلا رقم
    case 'staff.card_request':
    case 'staff.card_use_refused':
    case 'staff.password_reset':
    case 'staff.citizen_new':
    case 'partner.lead':
    case 'partner.chosen': {
      if (n.kind === 'staff.partner_signup' && p.resubmitted && k.partner_resubmitted) text = k.partner_resubmitted
      // تجديد البطاقة (11/12/2026): نفس النوع، الحدث يختار الجملة
      if (n.kind === 'staff.card_request' && str(p.event) === 'renewal' && k.card_renewal_request) text = k.card_renewal_request
      // «بطاقاتي المجّانية» (12/12/2026): شريك عطى بطاقة مجّانية ← الفريق يطبعها
      if (n.kind === 'staff.card_request' && str(p.event) === 'gift' && k.card_gift) text = k.card_gift
      // «التجربة 3 شهور» (14/12/2026): طلب التجربة يتقرا غير طلب باك
      if (n.kind === 'staff.pack_request' && isTrialCode(str(p.pack)) && k.trial_request) text = k.trial_request
      // «المنزل الاقتصادي السريع» (15/12/2026): نفس جرس الاستشارة، يتقرا «طلب دار»
      if (n.kind === 'staff.consultation' && str(p.source) === 'maison_eco' && k.maison_eco_request) text = k.maison_eco_request
      // «كلّموني» تحت السوم (28/12/2026)
      if (n.kind === 'staff.consultation' && str(p.source) === 'call_me' && k.call_me_request) text = k.call_me_request
      const who = str(p.name) ?? str(p.company)
      if (who) text = `${text}: ${who}`
      if (n.kind !== 'staff.partner_signup' && n.kind !== 'staff.pack_request' && n.kind !== 'staff.citizen_new') ref = null
      break
    }
    // مهام المعماريين: الحدث يختار الجملة (بُعثت، قُبل العرض، رُفض، تسلّمت، رجعت، تلغات / عرض، اعتذار، تسليم)
    case 'partner.mission':
    case 'staff.mission': {
      const event = str(p.event)
      const key = event ? `mission_${n.kind === 'staff.mission' ? 'staff_' : ''}${event}` : null
      if (key && k[key]) text = k[key]
      break
    }
    case 'rfq':
    case 'rfq_team_reply':
    case 'quote_accepted':
    case 'quote_declined':
    case 'order_sent': {
      // الإشعار يحلّ ما يتحدّث عنه: طلب السعر أو الطلبية
      const order = str(p.order)
      const request = str(p.request)
      link ??= n.kind === 'order_sent' ? (order ? `/fournisseur/commandes/${order}` : '/fournisseur/commandes') : request ? `/fournisseur/demandes/${request}` : '/fournisseur/demandes'
      if (n.kind === 'quote_accepted' || n.kind === 'quote_declined') ref = str(p.request_ref) ?? ref
      break
    }
  }
  return { id: n.id, text, ref, href: localizedLink(link, locale), read: n.read_at !== null, seen: n.read_at != null || n.seen_at != null, at: n.created_at }
}
