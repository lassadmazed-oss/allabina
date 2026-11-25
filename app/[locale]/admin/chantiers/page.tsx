import Link from 'next/link'
import { ProgressBar, ReportStatusPill } from '@/components/site'
import { ProjectStatusPill } from '@/components/status'
import { Card, Empty, Flash, PageHeader, btnGhost, btnGold, btnPrimary } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getSites } from '@/lib/site-queries'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.title }
}

/**
 * «حضائري» — أوّل ما يراه من يشتغل في الميدان: حضائره، وزرّ واحد كبير لتقرير اليوم.
 * من يدير الحضائر يراها كلّها، مع ما ينتظر مصادقته.
 */
export default async function SitesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'sites.work')
  const manager = session.permissions.has('sites.all')
  const validator = session.permissions.has('sites.validate')
  const today = tunisToday()
  const base = `/${locale}/admin/chantiers`

  const sites = await getSites(session, today)
  const waiting = validator ? sites.filter((s) => s.toValidate > 0) : []

  return (
    <>
      <PageHeader title={manager ? t.chantier.title : t.chantier.myTitle} lede={t.chantier.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      {waiting.length > 0 && (
        <Card title={t.chantier.toValidate} className="mb-5">
          <ul className="grid gap-2">
            {waiting.map((s) => (
              <li key={s.id}>
                <Link href={`${base}/${s.id}#rapports`} className="flex items-center justify-between gap-3 rounded-lg border border-line px-4 py-3 transition hover:border-brand">
                  <span className="min-w-0 text-sm font-medium break-words">{s.name}</span>
                  <span className="num display text-xl font-extrabold text-gold">{formatNumber(s.toValidate)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {sites.length === 0 ? (
        <Empty>{manager ? t.chantier.emptyManager : t.chantier.empty}</Empty>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {sites.map((s) => {
            const reportHref = `${base}/${s.id}/rapport/${today}`
            // قصّة النجاح مهمّة وحدها (25/11/2026): من كُلّف بها وحدها يرى بطاقة القصّة، لا بطاقة الحضيرة
            if (s.storyOnly)
              return (
                <li key={s.id} className="flex flex-col gap-3 rounded-xl border border-gold/40 bg-surface p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`${base}/${s.id}`} className="display block text-lg font-bold text-brand underline-offset-4 hover:underline">
                        {s.name}
                      </Link>
                      <span className="text-xs text-faint">{ltr(s.ref)}</span>
                    </div>
                    <span className="rounded-full border border-gold/40 bg-gold-soft px-3 py-1 text-xs font-semibold text-gold">{t.chantier.story}</span>
                  </div>
                  <p className="text-sm text-muted">
                    {t.chantier.storyTeam.onStory}
                    {s.mission ? ` · ${t.chantier.storyTeam.shifts[s.mission]}` : ''}
                  </p>
                  <div className="mt-auto grid gap-2 sm:grid-cols-2">
                    <Link href={`${base}/${s.id}/histoire`} className={`${btnGold} min-h-12 text-base`}>
                      {t.chantier.storyTeam.open}
                    </Link>
                    <Link href={`${base}/${s.id}/histoire/photos`} className={`${btnGhost} min-h-12 text-base`}>
                      {t.chantier.storyAddPhotos}
                    </Link>
                  </div>
                </li>
              )
            return (
              <li key={s.id} className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`${base}/${s.id}`} className="display block text-lg font-bold text-brand underline-offset-4 hover:underline">
                      {s.name}
                    </Link>
                    <span className="text-xs text-faint">{ltr(s.ref)}</span>
                  </div>
                  <ProjectStatusPill status={s.status} t={t} />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted">
                    <span>
                      {t.chantier.phaseNow}: <strong className="text-ink">{nameOf(locale, s.phase)}</strong>
                    </span>
                  </div>
                  <ProgressBar value={s.progress} label={t.chantier.progress} />
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span className="flex items-center gap-2">
                    <span className="text-muted">{t.chantier.todayReport}</span>
                    <ReportStatusPill status={s.todayStatus} t={t} />
                  </span>
                  {s.mission && (
                    <Link href={`${base}/${s.id}/histoire`} className="font-semibold text-gold underline-offset-4 hover:underline">
                      {t.chantier.storyTeam.onStory}
                    </Link>
                  )}
                  {s.incoming > 0 && (
                    <Link href={`${base}/${s.id}#livraisons`} className="font-semibold text-gold underline-offset-4 hover:underline">
                      {t.chantier.goods.incoming}: <span className="num font-bold">{formatNumber(s.incoming)}</span>
                    </Link>
                  )}
                  {s.myTasks > 0 && (
                    <Link href={`${base}/${s.id}#taches`} className="text-brand underline-offset-4 hover:underline">
                      {t.chantier.myTasks}: <span className="num font-bold">{formatNumber(s.myTasks)}</span>
                    </Link>
                  )}
                </div>

                <div className="mt-auto grid gap-2 sm:grid-cols-2">
                  <Link href={reportHref} className={`${s.todayStatus === null ? btnGold : btnPrimary} min-h-12 text-base`}>
                    {s.todayStatus === null ? t.chantier.writeToday : s.todayStatus === 'draft' ? t.chantier.continueToday : t.chantier.seeToday}
                  </Link>
                  <Link href={`${base}/${s.id}`} className={`${btnGhost} min-h-12 text-base`}>
                    {t.chantier.enter}
                  </Link>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
