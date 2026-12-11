import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Banner, Card, Pill, btnGhost, type Tone } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import { requireStaff } from '@/lib/auth'
import { displayPhone } from '@/lib/citizens'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import type { Nearness } from '@/lib/need-lines'
import { needAsked, needLines, needQuote, needSourcing, quoteTakesPrices } from '@/lib/need-sourcing-queries'
import { getSiteNeed } from '@/lib/site-day-queries'
import { getSiteProject } from '@/lib/site-queries'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.needs.office.addTitle }
}

const NEAR_KEY: Record<Nearness, 'same' | 'zone' | 'far'> = { 0: 'same', 1: 'zone', 2: 'far' }
const NEAR_TONE: Record<Nearness, Tone> = { 0: 'green', 1: 'blue', 2: 'gray' }

/**
 * «زيد شركة وعمّر سومها» — الشراءات 3ب-2 (11/12/2026). الشركات اللي تبيع سلعة وما طلبناش منها الديفي هذا، الأقرب
 * للحضيرة الأوّلين (نفس ترتيب «شكون يبيع؟»)، بحث بالاسم؛ كلّ وحدة تحلّ شاشة «عمّر سومها». شركة موش في القائمة
 * متاعنا أصلاً: موش هنا (Saif: «نزيدوها في القائمة الأوّل»).
 */
export default async function NeedOfficeQuotePickPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string; need: string }>
  searchParams: Promise<{ ok?: string; err?: string; q?: string }>
}) {
  const { locale: rawLocale, id, need: needId } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  // السرعة (11/12/2026، «الإدارة رزينة»): كانت 7 موجات. كلّ قراية تبدا كي يوصل اللي تستحقّو برك (الطلب والحضيرة
  // وطلب الديفي والسطور و«شكون يبيع؟» مع الجلسة؛ الشركات اللي طلبنا منها كي يوصل طلب الديفي). نفس الأبواب بنفس الترتيب
  // (الجلسة، المعرّفات، الطلب والحضيرة، طلب الديفي)؛ القراية اللي تبدات قبل الباب ما تبان كان بعدو.
  const valid = isUuid(id) && isUuid(needId)
  const needRead = started(valid ? getSiteNeed(id, needId) : Promise.resolve(null))
  const projectRead = started(valid ? getSiteProject(id) : Promise.resolve(null))
  const quoteRead = started(valid ? needQuote(needId) : Promise.resolve(null))
  const sourcingRead = started(valid ? needSourcing(id, needLines(needId)) : Promise.resolve(null))
  const askedRead = started(quoteRead.then((q) => (q ? Promise.all([needAsked(q.id), quoteTakesPrices(q)]) : null)))
  await requireStaff(locale, 'purchases.request')
  if (!valid) notFound()
  const [need, project] = await Promise.all([needRead, projectRead])
  if (!need || !project) notFound()
  const quote = await quoteRead
  if (!quote) notFound()
  const [sourcing, askedTakes] = await Promise.all([sourcingRead, askedRead])
  if (!sourcing || !askedTakes) notFound()
  const [asked, takes] = askedTakes
  // سطور الطلب: «شكون يبيع؟» يرجّعهم كيما هوما (نفس العدد، بنفس الترتيب)
  const lines = sourcing.lines

  const n = t.chantier.needs
  const o = n.office
  const here = `/${locale}/admin/chantiers/${id}/besoin/${need.id}/sawm`
  const open = takes && project.status !== 'archived'
  const already = new Set(asked.map((a) => a.supplierId))
  const covered = new Map(sourcing.sellers.map((s) => [s.supplierId, s.covered]))
  const q = typeof sp.q === 'string' ? sp.q.slice(0, 60) : ''
  const needle = q.trim().toLocaleLowerCase('fr')
  // الأقرب، ثمّ اللي عندها أسوام على سطور أكثر (كيما «شكون يبيع؟»)
  const pool = sourcing.companies
    .filter((c) => !already.has(c.id) && (!needle || c.name.toLocaleLowerCase('fr').includes(needle)))
    .sort((a, b) => a.near - b.near || (covered.get(b.id) ?? 0) - (covered.get(a.id) ?? 0))
    .slice(0, 40)

  return (
    <>
      <PageHead title={o.addTitle} sub={`${ltr(need.ref)} · ${project.name}`} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      {!open ? (
        <Banner tone="info">{o.closed}</Banner>
      ) : (
        <Card title={o.addTitle} hint={o.addIntro}>
          <form method="get" action={here} role="search" className="mb-3 flex flex-wrap gap-2">
            <input name="q" defaultValue={q} maxLength={60} aria-label={o.search} placeholder={o.search} className="ui-input min-h-11 flex-1" />
            <button type="submit" className={`${btnGhost} min-h-11`}>
              {o.searchGo}
            </button>
          </form>
          {pool.length === 0 ? (
            <p className="text-sm text-muted">{o.none}</p>
          ) : (
            <ul id="oq-pick" className="grid gap-1.5">
              {pool.map((c) => (
                <li key={c.id}>
                  <Link href={`${here}/${c.id}`} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-line px-3 py-2 text-sm hover:border-brand">
                    <span className="font-semibold text-brand">{c.name}</span>
                    <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      {c.governorate && nameOf(locale, c.governorate)}
                      <Pill tone={NEAR_TONE[c.near]}>{n.near[NEAR_KEY[c.near]]}</Pill>
                      {lines.length > 0 && <span className="num">{ltr(`${covered.get(c.id) ?? 0} / ${lines.length}`)}</span>}
                      {c.hasSpace ? <Pill tone="green">{n.askSpace}</Pill> : <Pill tone="amber">{n.askNoSpace}</Pill>}
                      {c.phone && (
                        <bdi dir="ltr" className="num">
                          {displayPhone(c.phone)}
                        </bdi>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      <p className="mt-4 text-sm">
        <Link href={`/${locale}/admin/chantiers/${id}/besoin/${need.id}#qv-asked`} className="font-semibold text-brand underline underline-offset-4">
          {o.back} {ltr(need.ref)}
        </Link>
      </p>
    </>
  )
}
