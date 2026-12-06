import Link from 'next/link'
import { Card, Empty, PageHeader, Pill, btnGhost, btnGold, btnSmall } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getSites } from '@/lib/site-queries'
import { todayIso } from '@/lib/tache'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).tache.cards.rapport.title }
}

/** شاشة تقرير الجمعة وتقدّم المراحل المستقلة (T6). */
export default async function TacheRapportPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const tc = t.tache
  const session = await requireStaff(locale, 'sites.work')
  const today = todayIso()
  const sites = await getSites(session, today)

  return (
    <>
      <PageHeader title={tc.cards.rapport.title} lede={tc.cards.rapport.desc} />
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
                    {s.phase && <p className="mt-1 text-xs font-semibold text-ink-soft">{nameOf(locale, s.phase)}</p>}
                  </div>
                  <Pill tone="gold">
                    <span className="num">{s.progress}%</span>
                  </Pill>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href={`/${locale}/admin/chantiers/${s.id}/rapport/${today}`} className={`${btnGold} ${btnSmall}`}>
                    {tc.rapportToday}
                  </Link>
                  <Link href={`/${locale}/admin/chantiers/${s.id}/etapes`} className={`${btnGhost} ${btnSmall}`}>
                    {tc.etapesOpen}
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
