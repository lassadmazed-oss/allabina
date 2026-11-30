import Link from 'next/link'
import { notFound } from 'next/navigation'
import ProjectFootprint from '@/components/ProjectFootprint'
import { Banner, Card, Flash, PageHeader, btnDanger, btnGhost } from '@/components/ui'
import { purgeProjectAction } from '@/lib/actions/corbeille'
import { requireStaff } from '@/lib/auth'
import { formatDate, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getProjectFootprint } from '@/lib/project-trash'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).trash.purgeProjectTitle }
}

/**
 * «امسح المشروع نهائيًا» — شاشة فيها كلّ اللي باش يتمسح قبل الزرّ (30/11/2026، «تمسح مع الحظيرة بتاعه»): المشروع،
 * الديفيات والميترات، الحضيرة (تقارير، تصاور، خدّامة، عهدة)، الفلوس والشراءات، الوثائق. المطلب متاع الحريف يقعد.
 * المشروع لازم يكون في السلّة.
 */
export default async function PurgeProjectPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const x = t.trash
  await requireStaff(locale, 'projects.delete')
  if (!isUuid(id)) notFound()
  const { data: p } = await sb().from('projects').select('id, ref, name, deleted_at').eq('id', id).maybeSingle()
  if (!p || !p.deleted_at) notFound()
  const footprint = await getProjectFootprint(id)

  return (
    <>
      <PageHeader title={x.purgeProjectTitle} lede={x.purgeProjectLede} />
      <Flash err={sp.err} t={t} />
      <Card>
        <p className="flex flex-wrap items-center gap-2 text-base">
          <span className="font-bold text-ink">{p.name as string}</span>
          <span className="num text-xs text-muted">{ltr(p.ref as string)}</span>
          <span className="text-xs text-muted">
            {x.since} <span className="num">{formatDate(p.deleted_at as string)}</span>
          </span>
        </p>
        <h2 className="mt-4 mb-2 text-sm font-bold text-brand">{x.purgeProjectWhat}</h2>
        <ProjectFootprint footprint={footprint} t={t} />
        <ul className="mt-4 list-disc ps-5 text-xs leading-6 text-muted">
          <li>{x.purgeProjectRequestStays}</li>
          <li>{x.purgeProjectKept}</li>
          <li>{x.purgeAudit}</li>
        </ul>
        <div className="mt-4">
          <Banner tone="bad">{x.purgeWarning}</Banner>
        </div>
        <form action={purgeProjectAction} className="mt-5 flex flex-wrap gap-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="project_id" value={id} />
          <input type="hidden" name="confirm" value="yes" />
          <button id="purge-confirm" type="submit" className={btnDanger}>
            {x.purgeConfirm}
          </button>
          <Link href={`/${locale}/admin/corbeille`} className={btnGhost}>
            {x.cancel}
          </Link>
        </form>
      </Card>
    </>
  )
}
