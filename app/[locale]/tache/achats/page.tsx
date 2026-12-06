import Link from 'next/link'
import { Card, PageHeader, Stat, btnGold } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { countPendingNeeds, countPendingRequests, countPendingTransports } from '@/lib/queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).tache.cards.achats.title }
}

/** شاشة المشتريات والتوريد المستقلة (T7). */
export default async function TacheAchatsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const tc = t.tache
  await requireStaff(locale, 'purchases.read')

  const [needs, requests, transports] = await Promise.all([countPendingNeeds(), countPendingRequests(), countPendingTransports()])

  return (
    <>
      <PageHeader title={tc.cards.achats.title} lede={tc.cards.achats.desc} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat value={formatNumber(needs)} label={tc.cards.besoins.title} tone="gold" href={`/${locale}/admin/achats`} />
        <Stat value={formatNumber(requests)} label={t.nav.purchases} href={`/${locale}/admin/achats`} />
        <Stat value={formatNumber(transports)} label={tc.transportOpen} href={`/${locale}/admin/achats`} />
      </div>
      <Card className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold text-ink-soft">{tc.cards.achats.desc}</p>
          <Link href={`/${locale}/admin/achats`} className={btnGold}>
            {tc.achatsOpen}
          </Link>
        </div>
      </Card>
    </>
  )
}
