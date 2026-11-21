import Link from 'next/link'
import ClientOffersList from '@/components/ClientOffersList'
import { Card, Empty, Flash, PageHeader } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { getOffers } from '@/lib/client-offer-queries'
import { formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).nav.offerAnswers }
}

/** الأبواب: كلّ باب حالات */
const TABS = {
  answered: ['accepted', 'declined'],
  waiting: ['sent'],
  accepted: ['accepted'],
  declined: ['declined'],
  closed: ['replaced', 'withdrawn'],
  all: [],
} as const
type Tab = keyof typeof TABS
const isTab = (v: unknown): v is Tab => typeof v === 'string' && v in TABS

/**
 * العروض وأجوبتها (المرحلة 3، 21/11/2026: «الديفيات نخلّيوهم وحدها … الردود على الديفيات زادة وحدهم»).
 * كلّ عرض بُعث لحريف: مبلغه، المطلب، الحالة، وملاحظات الحريف إن كتبها. الباب الأوّل: اللي جاوبو —
 * فيهم الخطوة الجاية للفريق (العقد، ولّا عرض جديد).
 */
export default async function OfferAnswersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ f?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const o = t.clientOffer
  const session = await requireStaff(locale, 'citizens.read')
  const tab: Tab = isTab(sp.f) ? sp.f : 'answered'
  const all = await getOffers()
  const offers = all.filter((x) => (TABS[tab] as readonly string[]).length === 0 || (TABS[tab] as readonly string[]).includes(x.status))
  const countOf = (k: Tab) => all.filter((x) => (TABS[k] as readonly string[]).length === 0 || (TABS[k] as readonly string[]).includes(x.status)).length
  const here = `/${locale}/admin/reponses`

  return (
    <>
      <PageHeader title={t.nav.offerAnswers} lede={o.answersLede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <nav aria-label={t.nav.offerAnswers} className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(TABS) as Tab[]).map((k) => (
          <Link
            key={k}
            href={`${here}?f=${k}`}
            aria-current={k === tab ? 'page' : undefined}
            className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold ${k === tab ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink hover:border-brand'}`}
          >
            {o.tabs[k]}
            <span className={`num rounded-full px-1.5 text-xs ${k === tab ? 'bg-white/20' : 'bg-surface-2'}`}>{formatNumber(countOf(k))}</span>
          </Link>
        ))}
      </nav>

      <Card>
        {offers.length === 0 ? (
          <Empty>{o.none}</Empty>
        ) : (
          <ClientOffersList offers={offers} locale={locale} t={t} canWithdraw={session.permissions.has('citizens.decide')} show="request" />
        )}
      </Card>
    </>
  )
}
