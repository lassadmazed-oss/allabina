import Link from 'next/link'
import Icon from '@/components/Icon'
import StoryPhotoInput from '@/components/StoryPhotoInput'
import { Card, Empty, Flash, PageHeader, btnGhost, btnGold, btnSmall } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getPhaseRows, getPhases, getSites, getStoryAccess } from '@/lib/site-queries'
import { PHOTOS_PER_UPLOAD, currentPhase } from '@/lib/sites'
import { todayIso } from '@/lib/tache'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).tache.cards.photo.title }
}

/**
 * شاشة التصوير الميداني المستقلة (T1 — مهمّة واحدة = شاشة واحدة صافية):
 * اختار الورشة ← صوّر قدّ ما تحبّ (تصغير تلقائي في المتصفّح) ← تترفع مباشرة للمونتاج وقصص النجاح.
 */
export default async function TachePhotoPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ site?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.chantier
  const tc = t.tache
  const session = await requireStaff(locale, 'sites.work')

  const sites = await getSites(session, todayIso())
  const picked = sites.find((s) => s.id === sp.site) ?? sites[0] ?? null
  const [access, phases, phaseRows] = picked
    ? await Promise.all([getStoryAccess(session, picked.id), getPhases(), getPhaseRows(picked.id)])
    : [null, [], []]

  return (
    <>
      <PageHeader title={tc.cards.photo.title} lede={tc.cards.photo.desc} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl border border-ok/25 bg-ok-soft px-4 py-3 text-xs font-bold text-ok">
        <Icon name="check" className="size-4 shrink-0" />
        <span>{tc.autoShrinkNote}</span>
      </div>

      {sites.length === 0 ? (
        <Empty>{tc.noSites}</Empty>
      ) : (
        <div className="grid gap-5">
          <Card title={tc.pickSite}>
            <div className="flex flex-wrap gap-2">
              {sites.map((s) => {
                const on = picked?.id === s.id
                return (
                  <Link
                    key={s.id}
                    href={`/${locale}/tache/photo?site=${s.id}`}
                    className={`${on ? btnGold : btnGhost} ${btnSmall}`}
                  >
                    <span className="num">{s.ref}</span> · {s.name}
                  </Link>
                )
              })}
            </div>
          </Card>

          {picked && access?.prepare ? (
            <Card title={`${picked.name} · ${picked.ref}`}>
              <StoryPhotoInput
                locale={locale}
                projectId={picked.id}
                phases={phases.map((p) => ({ code: p.code, name: nameOf(locale, p) }))}
                defaultPhase={currentPhase(phases, phaseRows)?.code ?? ''}
                perUpload={PHOTOS_PER_UPLOAD}
                donePath={`/${locale}/tache/photo?site=${picked.id}&ok=story_photos_added`}
                labels={{
                  phase: c.mediaPhase,
                  noPhase: c.noPhase,
                  take: c.takePhoto,
                  takeHint: c.takePhotoHint,
                  pick: c.storyPickPhotos,
                  pickHint: c.storyPickPhotosHint,
                  chosen: c.storyPhotosChosen,
                  clear: c.clearChosen,
                  caption: c.photoCaption,
                  send: c.sendToStory,
                  preparing: c.preparing,
                  sending: c.sending,
                }}
                errors={t.err}
              />
            </Card>
          ) : picked ? (
            <Card title={`${picked.name} · ${picked.ref}`}>
              <Link href={`/${locale}/admin/chantiers/${picked.id}/rapport/${todayIso()}`} className={`${btnGold} ${btnSmall}`}>
                {tc.rapportToday}
              </Link>
            </Card>
          ) : null}
        </div>
      )}
    </>
  )
}
