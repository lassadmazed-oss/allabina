import Link from 'next/link'
import { notFound } from 'next/navigation'
import ProjectFootprint from '@/components/ProjectFootprint'
import { ProjectStatusPill } from '@/components/status'
import { Banner, Card, Flash, PageHeader, btnDanger, btnGhost } from '@/components/ui'
import { trashProjectAction } from '@/lib/actions/corbeille'
import { requireStaff } from '@/lib/auth'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getProjectFootprint } from '@/lib/project-trash'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).trash.confirmProjectTitle }
}

/**
 * «احذف المشروع» — شاشة التأكيد قبل السلّة (30/11/2026): شنوّة المشروع وشنوّة مربوط بيه. مشروع «جارٍ» ما يتحطّش في
 * السلّة (المشروع اللي نخدمو فيه بالحقّ): تتبدّل حالتو من البطاقة قبل.
 */
export default async function TrashProjectPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const x = t.trash
  await requireStaff(locale, 'projects.delete')
  if (!isUuid(id)) notFound()
  const [{ data: p }, footprint] = await Promise.all([sb().from('projects').select('id, ref, name, status, deleted_at').eq('id', id).maybeSingle(), getProjectFootprint(id)])
  if (!p) notFound()
  const back = `/${locale}/admin/projets/${id}`
  const active = p.status === 'active'

  return (
    <>
      <PageHeader title={x.confirmProjectTitle} lede={x.confirmProjectLede} />
      <Flash err={sp.err} t={t} />
      <Card>
        <p className="flex flex-wrap items-center gap-2 text-base">
          <span className="font-bold text-ink">{p.name as string}</span>
          <span className="num text-xs text-muted">{ltr(p.ref as string)}</span>
          <ProjectStatusPill status={p.status as string} t={t} />
        </p>
        <h2 className="mt-4 mb-2 text-sm font-bold text-brand">{x.footprintTitle}</h2>
        <ProjectFootprint footprint={footprint} t={t} />
        {active ? (
          <div id="trash-active" className="mt-5">
            <Banner tone="warn">{x.projectActive}</Banner>
            <Link href={back} className={`${btnGhost} mt-3 inline-flex`}>
              {x.cancel}
            </Link>
          </div>
        ) : p.deleted_at ? (
          <div className="mt-5">
            <Banner tone="info">{x.inTrash}</Banner>
          </div>
        ) : (
          <form action={trashProjectAction} className="mt-5 flex flex-wrap gap-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="project_id" value={id} />
            <button id="trash-confirm" type="submit" className={btnDanger}>
              {x.toTrash}
            </button>
            <Link href={back} className={btnGhost}>
              {x.cancel}
            </Link>
          </form>
        )}
      </Card>
    </>
  )
}
