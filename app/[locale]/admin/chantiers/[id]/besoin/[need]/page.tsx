import Link from 'next/link'
import { notFound } from 'next/navigation'
import { NeedDetailCard } from '@/components/SiteDay'
import { Notice, PageHead } from '@/components/admin/kit'
import { requireStaff } from '@/lib/auth'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getSiteNeed } from '@/lib/site-day-queries'
import { getSiteAccess, getSiteProject } from '@/lib/site-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.needs.detailTitle }
}

/**
 * طلب سلعة وحدو (03/12/2026، صاحب المشروع: «كي ننزل على النوتيفيكاسيون تهزني لين للحاجة هذيك … يجيني طلب سلعة
 * … يهزني طول طلب السلعة»). الإشعارات الثلاثة (طلب جديد، تصادق، القرار لصاحبو) تحلّ هذه الشاشة.
 *
 * يشوفها فريق الحضيرة اللي يشوف طلباتها (كيما صفحة الحضيرة)، ومن يخدم في الشراءات. القرار لمن يصادق على
 * الشراءات والطلب مازال يستنّى؛ «عاود اطلب» لمن يطلب السلعة في الحضيرة؛ «اعمل طلب شراء» بعد الموافقة لمن يعملها.
 * طلب من حضيرة أخرى (المعرّف في العنوان) ← «ما لقيناهاش».
 */
export default async function SiteNeedDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string; need: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id, need: needId } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale)
  if (!isUuid(id) || !isUuid(needId)) notFound()
  const has = (p: string) => session.permissions.has(p)

  const [need, access, project] = await Promise.all([getSiteNeed(id, needId), getSiteAccess(session, id), getSiteProject(id)])
  if (!need || !project) notFound()
  const siteSees = !!access && (access.supply || access.all || access.validator)
  const officeSees = has('purchases.read') || has('purchases.needs') || has('purchases.request')
  if (!siteSees && !officeSees) notFound()

  const n = t.chantier.needs
  const open = project.status !== 'archived'
  const base = `/${locale}/admin`
  const againHref = access?.supply && open ? `${base}/chantiers/${id}/besoin?again=${need.id}` : null
  const purchaseHref = need.status === 'approved' && has('purchases.request') && has('purchases.read') && open ? `${base}/projets/${id}?tab=chantier#achats` : null

  return (
    <>
      <PageHead title={`${n.detailTitle} ${need.ref}`} sub={`${project.ref} · ${project.name}`} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <NeedDetailCard need={need} canDecide={has('purchases.needs')} againHref={againHref} purchaseHref={purchaseHref} locale={locale} t={t} />
      {purchaseHref && <p className="mt-2 text-sm text-muted">{n.toPurchaseHint}</p>}
      <nav id="need-links" aria-label={n.title} className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {siteSees && (
          <Link href={`${base}/chantiers/${id}#besoins`} className="font-semibold text-brand underline underline-offset-4">
            {n.siteAll}
          </Link>
        )}
        {has('purchases.read') && (
          <Link href={`${base}/achats#besoins`} className="font-semibold text-brand underline underline-offset-4">
            {n.pendingAll}
          </Link>
        )}
      </nav>
    </>
  )
}
