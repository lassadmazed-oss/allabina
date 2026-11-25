import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import OfferForm from '@/components/OfferForm'
import { OfferStatusPill } from '@/components/status'
import { Card, Empty, Flash, PageHeader, btnGhost, tdCls, thCls } from '@/components/ui'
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

  return (
    <>
      <PageHeader
        title={t.offers.adminTitle}
        lede={t.offers.adminLede}
        action={
          <Link href={`/${locale}/offres`} className={btnGhost}>
            {t.offers.seePublic}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card>
        {rows.length === 0 ? (
          <Empty>{t.offers.adminEmpty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="ui-th">{t.citizens.ref}</th>
                  <th className={`${thCls} w-full`}>{t.offers.title}</th>
                  <th className="ui-th">{t.citizens.governorate}</th>
                  <th className="ui-th">{t.offers.priceFrom}</th>
                  <th className="ui-th">{t.offers.requestsCount}</th>
                  <th className="ui-th">{t.common.status}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id}>
                    <td className={`${tdCls} text-xs text-muted`}>{ltr(o.ref)}</td>
                    <td className={`${tdCls} min-w-48`}>
                      <Link href={`${base}/${o.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                        {locale === 'fr' ? o.title_fr : o.title_ar}
                      </Link>
                      <span className="block text-xs text-muted">{(t.requests.types as Record<string, string>)[o.housing_type] ?? o.housing_type}</span>
                    </td>
                    <td className={`${tdCls} text-muted`}>{nameOf(locale, governorates.find((g) => g.code === o.governorate_code))}</td>
                    <td className={`${tdCls} num`}>{o.price_from !== null ? formatMoney(Number(o.price_from), locale) : '—'}
                      {o.price_from !== null && <AmountWords amount={Number(o.price_from)} locale={locale} />}
                    </td>
                    <td className={`${tdCls} num`}>{formatNumber(o.housing_requests.length)}</td>
                    <td className="ui-td">
                      <OfferStatusPill status={o.status} t={t} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {canManage && (
        <Card title={t.offers.new} className="mt-5">
          <OfferForm locale={locale} t={t} governorates={governorates} levels={levels} />
        </Card>
      )}
    </>
  )
}
