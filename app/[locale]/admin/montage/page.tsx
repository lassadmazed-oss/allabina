import Link from 'next/link'
import MetaLinkCard from '@/components/MetaLinkCard'
import { Empty, Flash, PageHeader, Pill } from '@/components/ui'
import { dayLabel } from '@/components/site'
import { requireStaff } from '@/lib/auth'
import { formatNumber } from '@/lib/format'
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
      <MetaLinkCard locale={locale} t={t} meta={meta} ready={ready} className="mb-5" />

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
