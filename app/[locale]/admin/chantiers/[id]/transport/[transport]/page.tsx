import Link from 'next/link'
import { notFound } from 'next/navigation'
import { TransportDetailCard } from '@/components/SiteDay'
import { Notice, PageHead } from '@/components/admin/kit'
import { requireStaff } from '@/lib/auth'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getSiteTransport } from '@/lib/site-day-queries'
import { getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { seesTransports } from '@/lib/sites'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.transports.detailTitle }
}

/**
 * طلب نقلة وحدو (03/12/2026): إشعار «طلب نقلة» والقرار فيه يحلّو هذه الشاشة. يشوفها من يشوف نقلات الحضيرة،
 * ومن يخدم في الشراءات؛ القرار لمن يقرّر في النقلة والطلب مازال يستنّى. طلب من حضيرة أخرى ← «ما لقيناهاش».
 */
export default async function SiteTransportDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string; transport: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id, transport: transportId } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  // السرعة (11/12/2026، «الإدارة رزينة»): قرايات الحضيرة تبدا مع الجلسة، موش بعد «يشوفها؟». الأبواب هي هي وبنفس
  // الترتيب (الجلسة، المعرّف، الباب)؛ القراية اللي تبدات قبل الباب ما تبان كان بعدو (lib/early-read.ts).
  const valid = isUuid(id) && isUuid(transportId)
  const transportRead = started(valid ? getSiteTransport(id, transportId) : Promise.resolve(null))
  const projectRead = started(valid ? getSiteProject(id) : Promise.resolve(null))
  const session = await requireStaff(locale)
  if (!valid) notFound()
  const has = (p: string) => session.permissions.has(p)

  const [transport, access, project] = await Promise.all([transportRead, getSiteAccess(session, id), projectRead])
  if (!transport || !project) notFound()
  const siteSees = !!access && seesTransports(access)
  const officeSees = has('purchases.read') || has('purchases.transport')
  if (!siteSees && !officeSees) notFound()

  const n = t.chantier.transports
  const base = `/${locale}/admin`
  const againHref = access?.transport && project.status !== 'archived' ? `${base}/chantiers/${id}/transport?again=${transport.id}` : null

  return (
    <>
      <PageHead title={`${n.detailTitle} ${transport.ref}`} sub={`${project.ref} · ${project.name}`} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <TransportDetailCard transport={transport} canDecide={has('purchases.transport')} againHref={againHref} locale={locale} t={t} />
      <nav id="transport-links" aria-label={n.title} className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {siteSees && (
          <Link href={`${base}/chantiers/${id}#transports`} className="font-semibold text-brand underline underline-offset-4">
            {n.siteAll}
          </Link>
        )}
        {has('purchases.read') && (
          <Link href={`${base}/achats#transports`} className="font-semibold text-brand underline underline-offset-4">
            {n.pendingAll}
          </Link>
        )}
      </nav>
    </>
  )
}
