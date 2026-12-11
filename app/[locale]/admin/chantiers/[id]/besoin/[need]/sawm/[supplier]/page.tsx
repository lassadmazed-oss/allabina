import Link from 'next/link'
import { notFound } from 'next/navigation'
import OfficeQuoteForm from '@/components/OfficeQuoteForm'
import { Banner, Card, Pill } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import { requireStaff } from '@/lib/auth'
import { displayPhone } from '@/lib/citizens'
import { ltr } from '@/lib/format'
import { isUuid, withFlash } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { needQuote, needUnits, officeQuoteTarget, quoteTakesPrices, requestItems } from '@/lib/need-sourcing-queries'
import { getSiteNeed } from '@/lib/site-day-queries'
import { getSiteProject } from '@/lib/site-queries'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.needs.office.title }
}

/**
 * «عمّر السوم اللي عطاتهولنا الشركة» — شاشة وحدها (قاعدته: كلّ زرّ شاشة، والنتيجة في الأعلى). الشراءات 3ب-2
 * (11/12/2026، Saif: «اي ابنيها بالاقتراحات هذي»).
 *
 * لمن يبعث طلب الديفي (purchases.request): شركة طلبنا منها وما ردّتش (عندها فضاء ولّا لا)، ولّا شركة نزيدوها
 * («زيد شركة»). العرض اللي عمّراتو الشركة من فضاءها يبان وما يتبدّلش. الطلب لازم يكون مازال يقبل عروض.
 */
export default async function NeedOfficeQuotePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string; need: string; supplier: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id, need: needId, supplier: supplierId } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  // السرعة (11/12/2026، «الإدارة رزينة»): كانت 4 موجات. الطلب والحضيرة وطلب الديفي مع الجلسة؛ الشركة وسطور الطلب
  // وسومها كي يوصل طلب الديفي. نفس الأبواب بنفس الترتيب (الجلسة، المعرّفات، الطلب والحضيرة، طلب الديفي، الشركة)؛
  // القراية اللي تبدات قبل الباب ما تبان كان بعدو (lib/early-read.ts).
  const valid = isUuid(id) && isUuid(needId) && isUuid(supplierId)
  const needRead = started(valid ? getSiteNeed(id, needId) : Promise.resolve(null))
  const projectRead = started(valid ? getSiteProject(id) : Promise.resolve(null))
  const quoteRead = started(valid ? needQuote(needId) : Promise.resolve(null))
  const restRead = started(quoteRead.then((q) => (q ? Promise.all([officeQuoteTarget(q.id, supplierId), requestItems(q.id), quoteTakesPrices(q)]) : null)))
  const unitsRead = started(needUnits())
  await requireStaff(locale, 'purchases.request')
  if (!valid) notFound()
  const [need, project] = await Promise.all([needRead, projectRead])
  if (!need || !project) notFound()
  const quote = await quoteRead
  if (!quote) notFound()
  const [rest, units] = await Promise.all([restRead, unitsRead])
  if (!rest) notFound()
  const [target, items, takes] = rest
  if (!target) notFound()

  const o = t.chantier.needs.office
  const needPage = `/${locale}/admin/chantiers/${id}/besoin/${need.id}`
  const open = takes && project.status !== 'archived'
  const fromCompany = !!target.quote && !target.quote.byOffice
  const unitName = (code: string) => {
    const u = units.find((x) => x.code === code)
    return u ? nameOf(locale, u) : code
  }
  const s = target.supplier

  return (
    <>
      <PageHead title={o.title} sub={`${s.name} · ${project.name}`} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <div id="oq-head" className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <span className="font-semibold text-ink">{s.name}</span>
        {s.governorate && <span className="text-muted">{nameOf(locale, s.governorate)}</span>}
        {s.phone && (
          <a href={`tel:${s.phone}`} className="text-brand underline-offset-4 hover:underline">
            <bdi dir="ltr" className="num">
              {displayPhone(s.phone)}
            </bdi>
          </a>
        )}
        <Pill tone={s.hasSpace ? 'green' : 'amber'}>{s.hasSpace ? t.chantier.needs.askSpace : t.chantier.needs.askNoSpace}</Pill>
        <span className="num text-xs text-muted">{ltr(quote.ref)}</span>
      </div>

      {!open ? (
        <Banner tone="info">{o.closed}</Banner>
      ) : fromCompany ? (
        <Banner tone="info">{o.byCompany}</Banner>
      ) : (
        <Card title={o.title} hint={o.intro}>
          {!target.consulted && <p className="mb-3 rounded-lg bg-warn-soft px-3 py-2 text-sm text-ink">{o.notAsked}</p>}
          {target.quote?.byOffice && <p className="mb-3 rounded-lg bg-canvas px-3 py-2 text-sm text-ink">{o.editing}</p>}
          <OfficeQuoteForm
            locale={locale}
            needId={need.id}
            supplierId={s.id}
            lines={items.map((i) => ({ id: i.id, name: nameOf(locale, i.name), unit: unitName(i.unit_code), quantity: i.quantity, price: target.quote?.prices.get(i.id) ?? null }))}
            days={target.quote?.deliveryDays ?? null}
            note={target.quote?.note ?? null}
            donePath={`${withFlash(needPage, 'ok', 'office_quote_saved')}#qv-asked`}
            labels={{
              lines: o.lines,
              qty: o.qty,
              unitPrice: o.unitPrice,
              total: o.total,
              totalHint: o.totalHint,
              days: o.days,
              note: o.note,
              notePlaceholder: o.notePlaceholder,
              doc: o.doc,
              docPick: o.docPick,
              docChosen: o.docChosen,
              send: o.send,
              preparing: t.chantier.preparing,
              sending: t.chantier.sending,
              optional: t.common.optional,
            }}
            errors={{
              generic: t.err.generic,
              not_found: t.err.not_found,
              quote_closed: t.err.quote_closed,
              quote_empty: t.err.quote_empty,
              quote_by_company: t.err.quote_by_company,
              supplier_inactive: t.err.supplier_inactive,
              amount_invalid: t.err.amount_invalid,
              days_invalid: t.err.days_invalid,
              file_missing: t.err.file_missing,
              file_too_big: t.err.file_too_big,
              file_type: t.err.file_type,
            }}
          />
        </Card>
      )}
      <p className="mt-4 text-sm">
        <Link href={`${needPage}#qv-asked`} className="font-semibold text-brand underline underline-offset-4">
          {o.back} {ltr(need.ref)}
        </Link>
      </p>
    </>
  )
}
