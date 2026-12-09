import Link from 'next/link'
import { ProgressBar, ReportStatusPill } from '@/components/site'
import { ProjectStatusPill } from '@/components/status'
import { Card, Empty, btnGhost, btnGold, btnPrimary } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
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
 * باب «الحضائر» (النموذج V3، 02/12/2026): «في التنفيذ» و«بقية الملفات» في سطر فوق بعددهم، وكلّ بطاقة فيها «ملف المشروع»
 * لمن يشوف الملفات.
 */
export default async function SitesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; etat?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'sites.work')
  const manager = session.permissions.has('sites.all')
  const validator = session.permissions.has('sites.validate')
  const today = tunisToday()
  const base = `/${locale}/admin/chantiers`

  const all = await getSites(session, today)
  const waiting = validator ? all.filter((s) => s.toValidate > 0) : []
  const seesFiles = session.permissions.has('projects.read')
  // «في التنفيذ» = المشروع «جارٍ»؛ الباقي (مخطّط، مقبول، موقوف…) في «بقية الملفات». المفتوح أوّلاً كان فيه حضائر جارية
  const running = all.filter((s) => s.status === 'active')
  const other = all.filter((s) => s.status !== 'active')
  const tab: 'active' | 'other' = sp.etat === 'autres' || (sp.etat !== 'en-cours' && running.length === 0) ? 'other' : 'active'
  const sites = tab === 'active' ? running : other
  const s3 = t.admin3.sites

  return (
    <>
      <PageHead title={manager ? t.chantier.title : t.chantier.myTitle} sub={t.chantier.lede} />
      <Notice ok={sp.ok} err={sp.err} t={t} />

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

      {all.length > 0 && (
        <nav aria-label={s3.tabs} className="mb-4">
          <ul id="sites-tabs" className="flex flex-wrap gap-1.5">
            {(
              [
                ['active', s3.active, running.length, `${base}?etat=en-cours`],
                ['other', s3.other, other.length, `${base}?etat=autres`],
              ] as const
            ).map(([k, label, n, href]) => (
              <li key={k}>
                <Link
                  href={href}
                  aria-current={tab === k ? 'page' : undefined}
                  data-tab={k}
                  className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 text-sm font-bold transition ${tab === k ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-ink hover:bg-brand-soft'}`}
                >
                  {label}
                  <span className={`num min-w-5 rounded-md px-1 text-center text-xs ${tab === k ? 'bg-white/20 text-white' : 'bg-brand-soft text-brand'}`}>{formatNumber(n)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {all.length === 0 ? (
        <Empty>{manager ? t.chantier.emptyManager : t.chantier.empty}</Empty>
      ) : sites.length === 0 ? (
        <Empty>{s3.empty}</Empty>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {sites.map((s) => {
            const reportHref = `${base}/${s.id}/rapport/${today}`
            // قصّة النجاح مهمّة وحدها (25/11/2026): من كُلّف بها وحدها يرى بطاقة القصّة، لا بطاقة الحضيرة
            if (s.storyOnly)
              return (
                <li key={s.id} className="flex flex-col gap-3 rounded-xl border border-[#f2d77e] bg-surface p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`${base}/${s.id}`} className="display block text-lg font-bold text-brand underline-offset-4 hover:underline">
                        {s.name}
                      </Link>
                      <span className="flex flex-wrap items-center gap-x-3 text-xs text-faint">
                      {ltr(s.ref)}
                      {seesFiles && (
                        <Link href={`/${locale}/admin/projets/${s.id}`} className="font-semibold text-brand underline underline-offset-4 hover:text-ink">
                          {s3.file}
                        </Link>
                      )}
                    </span>
                    </div>
                    <span className="rounded-full border border-[#f2d77e] bg-gold-soft px-3 py-1 text-xs font-semibold text-gold">{t.chantier.story}</span>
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
                    <span className="flex flex-wrap items-center gap-x-3 text-xs text-faint">
                      {ltr(s.ref)}
                      {seesFiles && (
                        <Link href={`/${locale}/admin/projets/${s.id}`} className="font-semibold text-brand underline underline-offset-4 hover:text-ink">
                          {s3.file}
                        </Link>
                      )}
                    </span>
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
