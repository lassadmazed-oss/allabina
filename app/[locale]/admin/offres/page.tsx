import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import OfferForm from '@/components/OfferForm'
import { OfferStatusPill } from '@/components/status'
import { Btn, Empty, Notice, PageHead, Sheet, Table, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { requireStaff } from '@/lib/auth'
import { formatMoney, formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getFinishingLevels } from '@/lib/project-queries'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).offers.adminTitle }
}

type Row = {
  id: string
  ref: string
  title_ar: string
  title_fr: string
  housing_type: string
  governorate_code: string
  price_from: number | null
  status: string
  housing_requests: { id: string }[]
}

/** العروض السكنية (§12.1): تُكتب هنا وتُنشر من بطاقة كلّ عرض */
export default async function OffersAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'citizens.read')
  const canManage = session.permissions.has('citizens.models')
  const base = `/${locale}/admin/offres`

  const [{ data }, governorates, levels] = await Promise.all([
    sb().from('housing_offers').select('id, ref, title_ar, title_fr, housing_type, governorate_code, price_from, status, housing_requests(id)').order('sort').order('created_at', { ascending: false }),
    getGovernorates(),
    getFinishingLevels(),
  ])
  const rows = (data ?? []) as unknown as Row[]

  const NEW_SHEET = 'offer-new'
  const cols: Col[] = [
    { key: 'title', label: t.offers.title, phone: 'title' },
    { key: 'ref', label: t.citizens.ref, num: true, phone: 'hide' },
    { key: 'gov', label: t.citizens.governorate, phone: 'meta' },
    { key: 'price', label: t.offers.priceFrom, num: true, phone: 'sub' },
    { key: 'n', label: t.offers.requestsCount, num: true, align: 'center', phone: 'hide' },
    { key: 'status', label: t.common.status, phone: 'meta' },
  ]

  return (
    <>
      {/* compact (owner 08/12/2026): no lede; «new offer» in a sheet; the list scrolls in its own box */}
      <PageHead
        title={t.offers.adminTitle}
        action={
          <>
            <Link href={`/${locale}/offres`} className="ak-btn ak-btn--quiet ak-btn--sm">
              {t.offers.seePublic}
            </Link>
            {canManage ? (
              <Btn sheet={NEW_SHEET} kind="line" size="sm">
                {t.offers.new}
              </Btn>
            ) : null}
          </>
        }
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {rows.length === 0 ? (
        <Empty ai="pricetag" title={t.offers.adminEmpty} />
      ) : (
        <Fit className="ak-fit--card ak-fit--duo" label={t.offers.adminTitle}>
          <Table
            dense
            caption={t.offers.adminTitle}
            cols={cols}
            rows={rows.map((o) => ({
              key: o.id,
              href: `${base}/${o.id}`,
              cells: {
                title: (
                  <>
                    {locale === 'fr' ? o.title_fr : o.title_ar}
                    <span className="block text-xs font-normal text-muted">{(t.requests.types as Record<string, string>)[o.housing_type] ?? o.housing_type}</span>
                  </>
                ),
                ref: <span className="text-xs">{ltr(o.ref)}</span>,
                gov: nameOf(locale, governorates.find((g) => g.code === o.governorate_code)),
                price:
                  o.price_from !== null ? (
                    <>
                      {formatMoney(Number(o.price_from), locale)}
                      <AmountWords amount={Number(o.price_from)} locale={locale} />
                    </>
                  ) : (
                    '—'
                  ),
                n: formatNumber(o.housing_requests.length),
                status: <OfferStatusPill status={o.status} t={t} />,
              },
            }))}
          />
        </Fit>
      )}

      {canManage && (
        <Sheet id={NEW_SHEET} title={t.offers.new} size="wide" closeLabel={t.v4admin.close}>
          <OfferForm locale={locale} t={t} governorates={governorates} levels={levels} />
        </Sheet>
      )}
    </>
  )
}
