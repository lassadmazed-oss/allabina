import ClientOffersList from '@/components/ClientOffersList'
import { Chips, Empty, Notice, PageHead } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { requireStaff } from '@/lib/auth'
import { getOffers } from '@/lib/client-offer-queries'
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
      {/* compact (owner 08/12/2026): no lede; the doors as one row of chips with their counts; the list scrolls in its own box */}
      <PageHead title={t.nav.offerAnswers}>
        <Chips
          label={t.nav.offerAnswers}
          items={(Object.keys(TABS) as Tab[]).map((k) => ({ href: `${here}?f=${k}`, label: o.tabs[k], count: countOf(k), on: k === tab }))}
        />
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {offers.length === 0 ? (
        <Empty ai="handshake" title={o.none} />
      ) : (
        <Fit className="ak-fit--card" label={t.nav.offerAnswers}>
          <div className="p-3">
            <ClientOffersList offers={offers} locale={locale} t={t} canWithdraw={session.permissions.has('citizens.offer')} show="request" />
          </div>
        </Fit>
      )}
    </>
  )
}
