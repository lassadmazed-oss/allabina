import Link from 'next/link'
import { Card, Empty, Flash, PageHeader, Pill, btnDanger, btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import { dayLabel } from '@/components/site'
import { disconnectMetaAction } from '@/lib/actions/meta'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getMetaConnection, metaReady } from '@/lib/meta'
import { getMontageProjects } from '@/lib/montage-queries'
import { fileImage } from '@/lib/file-image'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).montage.title }
}

/**
 * المونتاج والنشر (25/11/2026): «صور كل مشروع دونك تجي تبع المشروع هذاك … الصور الكل تتلمّ في بلاصة بتاع المونتاج
 * … وتجيب اسم المشروع متاعها». بطاقة لكلّ مشروع فيه تصاور ولّا فيديوات، باسمو ومرجعو، الأحدث في الأوّل، وقدّاش
 * يستنّى الفرز. لمسؤول النشر والمونتاج وحدو (media.publish).
 */
export default async function MontagePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const m = t.montage
  await requireStaff(locale, 'media.publish')
  const [projects, meta] = await Promise.all([getMontageProjects(), getMetaConnection()])
  const ready = metaReady()

  return (
    <>
      <PageHeader title={m.title} lede={m.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      {/* ── الربط مع فيسبوك وإنستغرام (25/11/2026، «i want a full link»): مرّة وحدة، ومن بعد كلّ فيديو بضغطة ── */}
      <Card title={m.metaTitle} hint={m.metaLede} className="mb-5">
        <div id="meta-link" className="grid gap-3">
          {meta ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Pill tone="green">{m.metaConnected}</Pill>
                <span className="text-ink">
                  {m.metaPage}: <strong>{meta.pageName}</strong>
                </span>
                <span className="text-muted">·</span>
                <span className="text-ink">
                  {m.metaIg}: {meta.igUsername ? <strong dir="ltr">@{meta.igUsername}</strong> : <span className="text-bad">—</span>}
                </span>
              </div>
              {!meta.igUserId && <p className="text-xs leading-6 text-warn">{m.metaIgMissing}</p>}
              <p className="text-xs text-faint">
                {meta.connectedBy && `${m.metaBy}: ${meta.connectedBy} · `}
                <span className="num">{formatDate(meta.connectedAt)}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {/* رابط عادي (موش Link): الخادم يحوّل لفيسبوك */}
                <a id="meta-reconnect" href={`/api/meta/connect?locale=${locale}`} className={`${btnGhost} ${btnSmall}`}>
                  {m.metaReconnect}
                </a>
                <form action={disconnectMetaAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                    {m.metaDisconnect}
                  </button>
                </form>
              </div>
            </>
          ) : ready ? (
            <div>
              <a id="meta-connect" href={`/api/meta/connect?locale=${locale}`} className={btnPrimary}>
                {m.metaConnect}
              </a>
            </div>
          ) : (
            <p className="text-sm text-muted">{m.metaKeysMissing}</p>
          )}
        </div>
      </Card>

      {projects.length === 0 ? (
        <Empty>{m.empty}</Empty>
      ) : (
        <ul id="montage-projects" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => (
            <li key={p.id}>
              <Link href={`/${locale}/admin/montage/${p.id}`} className="group block overflow-hidden rounded-xl border border-line bg-surface transition hover:border-brand">
                {p.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img {...fileImage(`/api/files/site/${p.cover}`, 'card')} alt="" loading="lazy" decoding="async" className="aspect-[16/9] w-full bg-surface-2 object-cover" />
                ) : (
                  <span aria-hidden="true" className="flex aspect-[16/9] w-full items-center justify-center bg-brand-deep text-4xl">
                    🎬
                  </span>
                )}
                <div className="grid gap-2 p-4">
                  <p className="display text-lg leading-7 font-bold text-brand group-hover:underline">{p.name}</p>
                  <p className="text-xs text-muted">
                    <span className="num">{p.ref}</span>
                    {p.last && (
                      <>
                        {' · '}
                        {m.lastUpload}: {dayLabel(p.last.slice(0, 10), locale)}
                      </>
                    )}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {p.toSort > 0 && (
                      <Pill tone="gold">
                        {m.toSort}: <span className="num ms-1">{formatNumber(p.toSort)}</span>
                      </Pill>
                    )}
                    <Pill tone="gray">
                      <span className="num me-1">{formatNumber(p.photos)}</span> {m.photos}
                    </Pill>
                    {p.videos > 0 && (
                      <Pill tone="gray">
                        <span className="num me-1">{formatNumber(p.videos)}</span> {m.videos}
                      </Pill>
                    )}
                    {p.finals > 0 && (
                      <Pill tone="blue">
                        <span className="num me-1">{formatNumber(p.finals)}</span> {m.finals}
                      </Pill>
                    )}
                    {p.story && <Pill tone={p.story === 'published' ? 'green' : 'gray'}>{t.chantier.storyStatus[p.story]}</Pill>}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
