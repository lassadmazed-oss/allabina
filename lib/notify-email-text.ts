import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { workLabel } from '@/lib/work-kinds'
import { describePool, describePoolShell, poolFromParam } from '@/lib/pool/estimate'
import { wantedStartLabel } from '@/components/admin/requests/wanted'
import { readEstimate, readFence } from '@/lib/consultation'

/**
 * نصّ إيميلات الإشعار (المرحلة الثانية، 21/11/2026): «قبل ما تبعث حاجة، ملخّص بكلّ التفاصيل» — كلّ
 * إيميل يحمل كلّ ما يلزم ليُفهم بلا دخول للمنصّة، والرابط للصفحة التي يُعالَج فيها.
 * دوالّ صافية: المعطيات من طابور القاعدة، والكلمات من القاموس. الأرقام معزولة الاتّجاه.
 */

export type Notice = { subject: string; greet: string | null; intro: string[]; recap: [string, string][]; next: string[]; link: [string, string] | null }

export type QueueRow = {
  audience: 'team' | 'citizen' | 'partner'
  kind: string
  payload: Record<string, unknown>
  link: string | null
}

type Ctx = { t: Dict; locale: Locale; site: string; governorate: (code: string) => string | null; name: string | null }

const s = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const n = (v: unknown): number | null => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
const row = (label: string, value: string | null): [string, string][] => (value ? [[label, value]] : [])

/** ملخّص مشروع الحريف: كلّ ما قاله في مطلبه */
function projectRows(p: Record<string, unknown>, c: Ctx): [string, string][] {
  const { t } = c
  const e = t.notify.email
  const kind = s(p.work_kind) || s(p.housing_type) ? workLabel({ work_kind: s(p.work_kind) ?? 'construction', housing_type: s(p.housing_type) ?? 'maison', linear_meters: n(p.linear_meters), space_kind: s(p.space_kind) }, t) : null
  const area = n(p.area)
  const floors = n(p.floors)
  const budget = n(p.budget)
  const gov = s(p.governorate) ? c.governorate(String(p.governorate)) : null
  return [
    ...row(e.kind, kind),
    ...row(e.governorate, gov),
    ...row(e.city, s(p.city)),
    ...row(e.area, area !== null ? `${ltr(formatQuantity(area))} ${t.projects.squareMeters}` : null),
    ...row(e.floors, floors !== null ? ltr(formatQuantity(floors)) : null),
    ...row(e.budget, budget !== null ? formatMoney(budget, c.locale) : null),
    ...row(e.plan, typeof p.has_plan === 'boolean' ? (p.has_plan ? e.planYes : e.planNo) : null),
    ...row(e.architect, s(p.architect)),
    // «وقتاش تحبّ تبدا؟» (V4): أوّل يوم في الشهر ← «مارس 2027»؛ «ما نعرفش توّا» ما يظهرش
    ...row(e.wantedStart, wantedStartLabel(s(p.wanted_start), c.locale)),
    ...row(e.description, s(p.description)),
  ]
}

export function buildNotice(q: QueueRow, c: Ctx): Notice | null {
  const { t, locale, site } = c
  const e = t.notify.email
  const p = q.payload ?? {}
  const href = q.link ? `${site}/${locale}${q.link}` : null
  const ref = s(p.ref) ? ltr(String(p.ref)) : null
  const client: [string, string][] = [...row(e.client, s(p.client)), ...row(e.phone, s(p.phone) ? ltr(String(p.phone).replace(/(\d{2})(\d{3})(\d{3})/, '$1 $2 $3')) : null)]

  switch (`${q.audience}:${q.kind}`) {
    case 'team:request_new':
      return { subject: e.requestNewSubject, greet: null, intro: [e.requestNewIntro], recap: [...row(e.request, ref), ...client, ...projectRows(p, c)], next: [e.requestNewNext], link: href ? [e.open, href] : null }
    case 'team:password_reset':
      return {
        subject: e.resetSubject,
        greet: null,
        intro: [e.resetIntro],
        recap: [...client, ...row(e.resetEmail, s(p.email) ? ltr(String(p.email)) : null)],
        next: [s(p.email) ? e.resetNextEmail : e.resetNext],
        link: href ? [e.open, href] : null,
      }
    case 'team:complement':
      return { subject: e.complementSubject, greet: null, intro: [e.complementIntro], recap: [...row(e.request, ref), ...client], next: [], link: href ? [e.open, href] : null }
    case 'team:offer_answered': {
      const accepted = p.status === 'accepted'
      const amount = n(p.amount)
      return {
        subject: accepted ? e.offerAcceptedSubject : e.offerDeclinedSubject,
        greet: null,
        intro: [accepted ? e.offerAcceptedIntro : e.offerDeclinedIntro],
        recap: [...row(e.request, ref), ...row(e.offer, s(p.offer) ? ltr(String(p.offer)) : null), ...client, ...row(e.amount, amount !== null ? formatMoney(amount, locale) : null), ...row(e.clientNote, s(p.note))],
        next: [accepted ? e.offerAcceptedNext : e.offerDeclinedNext],
        link: href ? [e.open, href] : null,
      }
    }
    case 'team:ad_request':
      return {
        subject: e.adSubject,
        greet: null,
        intro: [e.adIntro],
        recap: [...row(e.name, s(p.name)), ...row(e.company, s(p.company)), ...row(e.phone, s(p.phone) ? ltr(String(p.phone)) : null), ...row(e.message, s(p.message))],
        next: [e.adNext],
        link: href ? [e.open, href] : null,
      }
    case 'team:partner_lead':
      return {
        subject: e.partnerLeadSubject,
        greet: null,
        intro: [e.partnerLeadIntro],
        recap: [
          ...row(e.company, s(p.company)),
          ...row(e.client, s(p.name)),
          ...row(e.phone, s(p.phone) ? ltr(String(p.phone).replace(/(\d{2})(\d{3})(\d{3})/, '$1 $2 $3')) : null),
          // the client's e-mail too (14/12/2026): the team answers the message the company never got
          ...row(e.clientEmail, s(p.email) ? ltr(String(p.email)) : null),
          ...row(e.message, s(p.message)),
        ],
        next: [e.partnerLeadNext],
        link: href ? [e.open, href] : null,
      }
    // «المنزل الاقتصادي السريع» (15/12/2026): الدار كيما تحسبت في الخادم، والمرجع اللي عند الحريف
    case 'team:maison_eco': {
      const fr = c.locale === 'fr'
      const size = n(p.size)
      const total = n(p.total)
      const pool = poolFromParam(s(p.pool))
      const picksCount = Array.isArray(p.choices) ? p.choices.length : 0
      const picksTotal = n(p.choices_total)
      const house = s(fr ? p.design_fr : p.design_ar) ?? s(p.design)
      return {
        subject: e.maisonEcoSubject,
        greet: null,
        intro: [e.maisonEcoIntro],
        recap: [
          ...row(e.maisonEcoRef, s(p.ref) ? ltr(String(p.ref)) : null),
          ...row(e.client, s(p.name)),
          ...row(e.phone, s(p.phone) ? ltr(String(p.phone).replace(/(\d{2})(\d{3})(\d{3})/, '$1 $2 $3')) : null),
          ...row(e.maisonEcoHouse, house ? `${house}${size !== null ? ` · ${ltr(formatQuantity(size))} ${t.projects.squareMeters}` : ''}` : null),
          ...row(e.maisonEcoPlan, s(fr ? p.plan_fr : p.plan_ar) ?? s(p.plan)),
          // the fast house's pool is its concrete structure only since 16/12/2026 (pool_kind 'shell')
          ...row(e.maisonEcoPool, pool ? (s(p.pool_kind) === 'shell' ? describePoolShell(pool, c.locale) : describePool(pool, c.locale)) : null),
          ...row(e.maisonEcoTotal, total !== null ? formatMoney(total, c.locale) : null),
          // his catalogue picks for the house (16/12/2026): how many and their total HT; the list is on the request page
          ...row(e.maisonEcoChoices, picksCount > 0 ? `${picksCount} · ${formatMoney(picksTotal ?? 0, c.locale)}` : null),
        ],
        next: [e.maisonEcoNext],
        link: href ? [e.open, href] : null,
      }
    }
    // «كلّموني» تحت السوم (28/12/2026): الاسم، الرقم، والتقدير اللي كان قدّامو
    case 'team:call_me': {
      const est = readEstimate(p.estimate)
      const fence = readFence(p.estimate)
      return {
        subject: e.callMeSubject,
        greet: null,
        intro: [e.callMeIntro],
        recap: [
          ...row(e.client, s(p.name)),
          ...row(e.phone, s(p.phone) ? ltr(String(p.phone).replace(/(\d{2})(\d{3})(\d{3})/, '$1 $2 $3')) : null),
          ...row(
            e.callMeProject,
            est
              ? [t.requests.types[est.type as keyof typeof t.requests.types], `${ltr(formatQuantity(est.area))} ${t.projects.squareMeters}`, t.sim.stages[est.stage as keyof typeof t.sim.stages]?.name].filter(Boolean).join(' · ')
              : fence
                ? `${t.works.kinds.cloture} · ${ltr(formatQuantity(fence.ml))} ${t.works.mlUnit}`
                : null
          ),
          ...row(e.callMePrice, est ? `${t.sim.between} ${formatMoney(est.low, c.locale)} ${t.sim.and} ${formatMoney(est.high, c.locale)} ${est.tax_mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt}` : null),
        ],
        next: [e.callMeNext],
        link: href ? [e.open, href] : null,
      }
    }
    case 'citizen:offer_sent': {
      const amount = n(p.amount)
      return {
        subject: e.offerSentSubject,
        greet: c.name,
        intro: [e.offerSentIntro],
        recap: [
          ...row(e.request, ref),
          ...row(e.offer, s(p.offer) ? ltr(String(p.offer)) : null),
          ...row(e.amountHt, amount !== null ? formatMoney(amount, locale) : null),
          ...row(e.validUntil, s(p.valid_until) ? formatDate(String(p.valid_until)) : null),
          ...row(e.teamMessage, s(p.message)),
        ],
        next: [e.offerSentNext],
        link: href ? [e.seeOffer, href] : null,
      }
    }
    case 'citizen:details_request':
      return { subject: e.detailsSubject, greet: c.name, intro: [e.detailsIntro], recap: [...row(e.request, ref), ...row(e.teamMessage, s(p.note))], next: [e.detailsNext], link: href ? [e.complete, href] : null }
    case 'citizen:request_status': {
      const status = s(p.status)
      return {
        subject: e.statusSubject,
        greet: c.name,
        intro: [e.statusIntro],
        recap: [...row(e.request, ref), ...row(e.status, status ? ((t.requests.status as Record<string, string>)[status] ?? status) : null), ...row(e.teamMessage, s(p.note))],
        next: [],
        link: href ? [e.open, href] : null,
      }
    }
    case 'partner:lead':
      return {
        subject: e.leadSubject,
        greet: c.name,
        intro: [e.leadIntro],
        // الديفي مباشرة للشركة (04/12/2026): الاسم والتليفون والإيميل للشركة الكلّ، وهي تتعامل مع الحريف وحدها
        recap: [
          ...row(e.name, s(p.name)),
          ...row(e.phone, s(p.phone) ? ltr(String(p.phone).replace(/(\d{2})(\d{3})(\d{3})/, '$1 $2 $3')) : null),
          ...row(e.clientEmail, s(p.email) ? ltr(String(p.email)) : null),
          ...row(e.message, s(p.message)),
        ],
        next: [e.leadNext],
        link: href ? [e.open, href] : null,
      }
    case 'partner:chosen':
      return {
        subject: e.chosenSubject,
        greet: c.name,
        intro: [e.chosenIntro],
        recap: [...row(e.client, s(p.name)), ...row(e.phone, s(p.phone) ? ltr(String(p.phone).replace(/(\d{2})(\d{3})(\d{3})/, '$1 $2 $3')) : null), ...projectRows({ ...p, description: p.message }, c)],
        next: [e.chosenNext],
        link: href ? [e.open, href] : null,
      }
  }
  return null
}
