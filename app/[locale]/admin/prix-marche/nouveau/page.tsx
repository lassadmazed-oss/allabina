import PriceWatchForm from '@/components/PriceWatchForm'
import { Notice, PageHead } from '@/components/admin/kit'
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
      {/* compact (owner 08/12/2026, «admin compact»): the way back on the title, no lede */}
      <PageHead back={{ href: `/${locale}/admin/prix-marche`, label: t.priceWatch.title }} title={t.priceWatch.add} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <PriceWatchForm locale={locale} t={t} row={null} materials={materials} />
    </>
  )
}
