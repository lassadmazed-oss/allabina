import FieldUpload from '@/components/tache/FieldUpload'
import { NoSite, SitePicker, Steps, TacheFlash, TaskEmpty, TaskHead } from '@/components/tache/Parts'
import { Card } from '@/components/ui'
import PhotoViewer from '@/components/PhotoViewer'
import { fileImage } from '@/lib/file-image'
import { photoLink, photoMeta } from '@/lib/photo-view'
import { ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { equipeDict } from '@/lib/i18n/esp-equipe'
import { PHOTOS_PER_UPLOAD } from '@/lib/sites'
import { pickSite, requireTask, taskSites } from '@/lib/tache-access'
import { myMediaToday, phasesOf } from '@/lib/tache-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: equipeDict(toLocale((await params).locale)).tasks.photo.label }
}

// أقلّ من 0,1 ميغا: ما فمّاش فايدة نورّيو الحجم
const sizeOk = (v: string | undefined) => (v && /^\d{1,5}(\.\d)?$/.test(v) && Number(v) >= 0.1 ? v.replace('.', ',') : null)

/**
 * T1 «التصوير الميداني للورشة»: اختار الورشة ← صوّر ولّا حمّل (ضغط تلقائي) ← تمّ الإرسال. تصاور وفيديوهات بلا عدد،
 * توصل للمونتاج وقصص النجاح وتقرير الجمعة. تحتها: اللي بعثو اليوم في هذي الورشة.
 */
export default async function TachePhotoPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ chantier?: string; ok?: string; err?: string; n?: string; v?: string; avant?: string; apres?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const w = equipeDict(locale)
  const x = w.t1
  const { session, scope } = await requireTask(locale, 'photo')
  const sites = await taskSites(scope)
  const site = pickSite(sites, sp.chantier)
  const [phaseInfo, today] = site ? await Promise.all([phasesOf(site.id), myMediaToday(site.id, session.userId)]) : [null, []]
  const here = (id: string) => `/${locale}/tache/photo?chantier=${id}`
  const before = sizeOk(sp.avant)
  const after = sizeOk(sp.apres)
  const photos = today.filter((m) => m.kind === 'photo')
  const videos = today.filter((m) => m.kind === 'video')

  return (
    <>
      <TaskHead code="T1" title={w.tasks.photo.label} lede={w.tasks.photo.desc}>
        {/* on a phone its second step says it: «صوّر ولّا حمّل (ضغط تلقائي)» */}
        <span className="inline-flex min-h-9 items-center rounded-full bg-ok-soft px-3.5 font-display text-xs font-medium text-ok max-sm:hidden">{x.shrinkOn}</span>
      </TaskHead>
      <TacheFlash ok={sp.ok} err={sp.err} w={w} t={t} />
      {sp.ok === 'media_sent' && before && after && (
        <p id="tache-photo-sizes" className="-mt-2 mb-4 text-sm text-ink-soft">
          {x.sizeDone}: <span className="num font-bold text-ink">{after}</span> {x.mb} {x.instead} <span className="num">{before}</span> {x.mb}
        </p>
      )}
      <Steps steps={x.steps} at={!site ? 0 : sp.ok === 'media_sent' ? 2 : 1} />
      <SitePicker sites={sites} current={site?.id ?? null} href={here} w={w} />

      {!site ? (
        <NoSite w={w} />
      ) : (
        <div className="grid gap-3 sm:gap-4">
          {/* the picker above already shows the chosen site: its heading only when there is no picker (one site) */}
          <Card title={`${x.today}: ${site.name}`} hint={ltr(site.ref)} className={sites.length > 1 ? '[&>div:first-child]:hidden' : ''}>
            <FieldUpload
              locale={locale}
              projectId={site.id}
              phases={(phaseInfo?.phases ?? []).map((p) => ({ code: p.code, name: nameOf(locale, p) }))}
              defaultPhase={phaseInfo?.current?.code ?? ''}
              perUpload={PHOTOS_PER_UPLOAD}
              donePath={here(site.id)}
              labels={x}
              errors={{ ...(t.err as Record<string, string>), ...(w.err as Record<string, string>) }}
            />
          </Card>

          <Card title={x.sentTitle}>
            {today.length === 0 ? (
              <TaskEmpty small icon="upload" title={x.sentNone} />
            ) : (
              <>
                <p id="tache-photo-today" className="mb-3 text-sm font-semibold text-ink">
                  <span className="num">{photos.length}</span> {x.photos}
                  {videos.length > 0 && (
                    <>
                      {' · '}
                      <span className="num">{videos.length}</span> {x.videos}
                    </>
                  )}
                </p>
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {today.map((m) => (
                    <li key={m.id} className="overflow-hidden rounded-[14px] border border-line bg-surface-2">
                      {m.kind === 'photo' ? (
                        <a {...photoLink(m.id, { caption: m.caption, meta: photoMeta(x.today, site.name) })} className="block">
                          <img {...fileImage(`/api/files/site/${m.id}`, 'small')} alt={m.caption ?? ''} loading="lazy" decoding="async" className="aspect-square w-full object-cover" />
                        </a>
                      ) : (
                        <span className="grid aspect-square w-full place-items-center bg-ink font-display text-xs font-medium text-white">▶ {x.videos}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
        </div>
      )}
      <PhotoViewer />
    </>
  )
}
