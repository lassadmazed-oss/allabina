import { notFound } from 'next/navigation'
import PriceWatchForm from '@/components/PriceWatchForm'
import { Flash, PageHeader } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { getPriceWatchAll, getReferential } from '@/lib/hasiba-data'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).priceWatch.edit }
}

/** تبديل سطر من «مرصد الأسوام» — القديم يتكتب في السجلّ */
export default async function EditPriceWatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: raw, id } = await params
  const locale = toLocale(raw)
  const sp = await searchParams
  const t = getDict(locale)
  await requireStaff(locale, 'prices.manage')
  const [rows, materials] = await Promise.all([getPriceWatchAll(), getReferential()])
  const row = rows.find((r) => r.id === id)
  if (!row) notFound()
  return (
    <>
      <PageHeader title={`${t.priceWatch.edit} · ${locale === 'fr' ? (row.name_fr ?? row.name_ar) : row.name_ar}`} lede={t.priceWatch.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <PriceWatchForm locale={locale} t={t} row={row} materials={materials} />
    </>
  )
}
