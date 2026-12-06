import Link from 'next/link'
import { Card, Empty, PageHeader, Pill, btnGhost, btnGold, btnSmall } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { getSites } from '@/lib/site-queries'
import { todayIso } from '@/lib/tache'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).tache.cards.khlas.title }
}

/** شاشة حضور وخلاص الفرقة المستقلة (T4) — ورشات هذا الشخص فقط مع دخول مباشر للخلاص والكشف والعهدة. */
export default async function TacheKhlasPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const tc = t.tache
  const session = await requireStaff(locale, 'sites.pay')
  const sites = await getSites(session, todayIso())

  return (
    <>
      <PageHeader title={tc.cards.khlas.title} lede={tc.cards.khlas.desc} />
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
                  <Pill tone="gold">
                    <span className="num">{s.progress}%</span>
                  </Pill>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href={`/${locale}/admin/chantiers/${s.id}/khlas`} className={`${btnGold} ${btnSmall}`}>
                    {tc.khlasOpen}
                  </Link>
                  <Link href={`/${locale}/admin/chantiers/${s.id}/kashf`} className={`${btnGhost} ${btnSmall}`}>
                    {tc.kashfOpen}
                  </Link>
                  <Link href={`/${locale}/admin/chantiers/${s.id}/ahda`} className={`${btnGhost} ${btnSmall}`}>
                    {tc.ahdaOpen}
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
