import PriceWatchForm from '@/components/PriceWatchForm'
import { Flash, PageHeader } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { getReferential } from '@/lib/hasiba-data'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).priceWatch.add }
}

/** سطر جديد في «مرصد الأسوام» */
export default async function NewPriceWatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  await requireStaff(locale, 'prices.manage')
  const materials = await getReferential()
  return (
    <>
      <PageHeader title={t.priceWatch.add} lede={t.priceWatch.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <PriceWatchForm locale={locale} t={t} row={null} materials={materials} />
    </>
  )
}
