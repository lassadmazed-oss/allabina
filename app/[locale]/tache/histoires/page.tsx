import Link from 'next/link'
import Icon from '@/components/Icon'
import { Card, Empty, Flash, PageHeader, Pill, btnGhost, btnGold, btnSmall } from '@/components/ui'
import { updateIqtirahiStatusAction } from '@/lib/actions/iqtirahi'
import { requireStaff } from '@/lib/auth'
import { fileImage } from '@/lib/file-image'
import { formatDate, formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getMontageFeedback } from '@/lib/iqtirahi-queries'
import { getMontageProjects } from '@/lib/montage-queries'
import { videoDownloadLinks, videoLinks } from '@/lib/site-video'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).tache.cards.histoires.title }
}

/**
 * شاشة قصص النجاح والمونتاج والسوشيال ميديا (T2 — مهمّة واحدة صافية):
 * تستقبل فيديوهات وشهادات الحرفاء («اقتراحي») + صور وفيديوهات الورشات، جاهزة للتحميل والمونتاج والنشر.
 */
export default async function TacheHistoiresPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const tc = t.tache
  const q = t.iqtirahi
  const m = t.montage
  await requireStaff(locale, 'media.publish')

  const [projects, feedbacks] = await Promise.all([getMontageProjects(), getMontageFeedback()])
  const paths = feedbacks.map((f) => f.video_path).filter((p): p is string => Boolean(p))
  const [playUrls, downUrls] = paths.length > 0 ? await Promise.all([videoLinks(paths), videoDownloadLinks(paths)]) : [new Map<string, string>(), new Map<string, string>()]

  return (
    <>
      <PageHeader
        title={tc.cards.histoires.title}
        lede={tc.cards.histoires.desc}
        action={
          <Link href={`/${locale}/admin/publications`} className={`${btnGold} ${btnSmall}`}>
            {t.nav.publications}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="grid gap-6">
        <Card title={q.montageTitle} hint={q.montageLede}>
          {feedbacks.length === 0 ? (
            <Empty>{q.montageEmpty}</Empty>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {feedbacks.map((fb) => {
                const play = fb.video_path ? playUrls.get(fb.video_path) : undefined
                const down = fb.video_path ? downUrls.get(fb.video_path) : undefined
                return (
                  <li key={fb.id} className="grid gap-3 rounded-2xl border border-line bg-surface-2 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-ink">{fb.citizen_name || '—'}</p>
                        <p className="text-xs text-muted">{formatDate(fb.created_at)}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Pill tone="gold">
                          <Icon name="star" className="me-1 size-3.5" />
                          <span className="num">{fb.rating}/5</span>
                        </Pill>
                        <Pill tone={fb.allow_social ? 'green' : 'gray'}>{fb.allow_social ? q.socialAllowed : q.internalOnly}</Pill>
                      </div>
                    </div>
                    {fb.message && <p className="text-sm leading-6 text-ink-soft">{fb.message}</p>}
                    {play && <video src={play} controls playsInline preload="metadata" className="aspect-video w-full rounded-xl bg-brand" />}
                    <div className="flex flex-wrap items-center gap-2">
                      {down && (
                        <a href={down} className={`${btnGold} ${btnSmall} gap-1.5`}>
                          <Icon name="external" className="size-3.5" />
                          {q.downloadVideo}
                        </a>
                      )}
                      {fb.status !== 'published' && (
                        <form action={updateIqtirahiStatusAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="id" value={fb.id} />
                          <input type="hidden" name="status" value="published" />
                          <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                            {q.markPublished}
                          </button>
                        </form>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card title={m.title} hint={m.lede}>
          {projects.length === 0 ? (
            <Empty>{m.empty}</Empty>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((p) => (
                <li key={p.id}>
                  <Link href={`/${locale}/admin/montage/${p.id}`} className="group block overflow-hidden rounded-2xl border border-line bg-surface transition hover:border-brand">
                    {p.cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img {...fileImage(`/api/files/site/${p.cover}`, 'card')} alt="" loading="lazy" decoding="async" className="aspect-video w-full bg-surface-2 object-cover" />
                    ) : (
                      <span aria-hidden="true" className="grid aspect-video w-full place-items-center bg-brand-deep text-gold-light">
                        <Icon name="camera" className="size-8" />
                      </span>
                    )}
                    <div className="grid gap-2 p-4">
                      <p className="display font-extrabold text-ink group-hover:underline">{p.name}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {p.toSort > 0 && (
                          <Pill tone="gold">
                            {m.toSort}: <span className="num ms-1">{formatNumber(p.toSort)}</span>
                          </Pill>
                        )}
                        <Pill tone="gray">
                          <span className="num me-1">{formatNumber(p.photos)}</span> {m.photos}
                        </Pill>
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
