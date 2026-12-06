import Link from 'next/link'
import { Card, PageHeader, Stat, btnGold } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { countPendingEstimates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).tache.cards.devis.title }
}

/** شاشة المتري وإعداد الديفي المستقلة (T8). */
export default async function TacheDevisPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const tc = t.tache
  await requireStaff(locale, 'estimates.read')

  const [pending, { count: drafts }] = await Promise.all([
    countPendingEstimates(),
    sb().from('devis').select('id', { count: 'exact', head: true }).eq('status', 'draft'),
  ])

  return (
    <>
      <PageHeader title={tc.cards.devis.title} lede={tc.cards.devis.desc} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Stat value={formatNumber(drafts ?? 0)} label={t.nav.estimates} tone="gold" href={`/${locale}/admin/devis`} />
        <Stat value={formatNumber(pending)} label={t.estimates.status.pending_validation} href={`/${locale}/admin/devis`} />
      </div>
      <Card className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold text-ink-soft">{tc.cards.devis.desc}</p>
          <Link href={`/${locale}/admin/devis`} className={btnGold}>
            {tc.devisOpen}
          </Link>
        </div>
      </Card>
    </>
  )
}
