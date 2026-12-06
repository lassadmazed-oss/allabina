import Link from 'next/link'
import { Card, Empty, PageHeader, Pill, btnGhost, btnGold, btnSmall } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getSites } from '@/lib/site-queries'
import { todayIso } from '@/lib/tache'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).tache.cards.besoins.title }
}

/** شاشة احتياجات الورشة والنقل المستقلة (T5). */
export default async function TacheBesoinsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const tc = t.tache
  const session = await requireStaff(locale, 'sites.supply')
  const sites = await getSites(session, todayIso())

  return (
    <>
      <PageHeader title={tc.cards.besoins.title} lede={tc.cards.besoins.desc} />
      {sites.length === 0 ? (
        <Empty>{tc.noSites}</Empty>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {sites.map((s) => (
            <li key={s.id}>
              <Card>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="num text-xs font-bold text-muted">{s.ref}</p>
                    <h2 className="display text-lg font-extrabold text-ink">{s.name}</h2>
                  </div>
                  {s.incoming > 0 && (
                    <Pill tone="gold">
                      <span className="num">{formatNumber(s.incoming)}</span>
                    </Pill>
                  )}
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href={`/${locale}/admin/chantiers/${s.id}/besoin`} className={`${btnGold} ${btnSmall}`}>
                    {tc.besoinOpen}
                  </Link>
                  <Link href={`/${locale}/admin/chantiers/${s.id}/transport`} className={`${btnGhost} ${btnSmall}`}>
                    {tc.transportOpen}
                  </Link>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
