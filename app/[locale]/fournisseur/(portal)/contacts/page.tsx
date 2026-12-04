import AmountWords from '@/components/AmountWords'
import { Card, Empty, PageHeader, Pill, btnGhost } from '@/components/ui'
import { markLeadsSeenAction } from '@/lib/actions/partners'
import { requireSupplier } from '@/lib/auth'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getLeads } from '@/lib/partner-queries'
import { phoneLabel } from '@/lib/partners'
import { workLabel } from '@/lib/work-kinds'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).partners.leadsTitle }
}

/**
 * «طلبات الحرفاء» — حرفاء طلبو ديفي ولّا اتّصال من صفحة الشركة ولّا من قطعة في الكاتالوج. طلبات شركته هو، لا غير.
 * الديفي مباشرة للشركة (04/12/2026): كلّ شركة تشوف تليفون الحريف وإيميلو، وتتعامل معاه وحدها.
 */
export default async function PartnerLeadsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const p = t.partners
  const session = await requireSupplier(locale)
  const leads = await getLeads(session.supplierId)
  const fresh = leads.some((l) => l.status === 'new')

  return (
    <>
      <PageHeader
        title={p.leadsTitle}
        lede={p.leadsLede}
        action={
          fresh ? (
            <form action={markLeadsSeenAction}>
              <input type="hidden" name="locale" value={locale} />
              <button type="submit" className={btnGhost}>
                {p.markSeen}
              </button>
            </form>
          ) : undefined
        }
      />
      <Card>
        {leads.length === 0 ? (
          <Empty>{p.noLeads}</Empty>
        ) : (
          <ul id="leads" className="grid gap-3">
            {leads.map((l) => (
              <li key={l.id} className="rounded-xl border border-line bg-surface p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-ink">
                    {l.full_name} {l.kind !== 'contact' && <Pill tone="blue">{(p.leadKinds as Record<string, string>)[l.kind] ?? l.kind}</Pill>} {l.status === 'new' && <Pill tone="gold">{p.newLead}</Pill>}
                  </span>
                  <span className="text-xs text-muted">{formatDate(l.created_at)}</span>
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <a href={`tel:+216${l.phone}`} className="num inline-block font-bold text-brand">
                    {ltr(phoneLabel(l.phone))}
                  </a>
                  {l.email && (
                    <a id={`lead-email-${l.id}`} href={`mailto:${l.email}`} dir="ltr" className="inline-block text-sm font-semibold break-all text-brand underline">
                      {l.email}
                    </a>
                  )}
                </p>
                {l.amount !== null && (
                  <p className="mt-1 text-sm text-ink">
                    {t.bank.amount}: <span className="num font-bold">{formatMoney(l.amount, locale)}
                    <AmountWords amount={l.amount} locale={locale} /></span>
                    {l.duration_years !== null && (
                      <>
                        {' · '}
                        {t.bank.duration}: <span className="num font-bold">{ltr(String(l.duration_years))}</span> {t.bank.years}
                      </>
                    )}
                  </p>
                )}
                {/* اختاره الحريف معمارياً في مطلبه: ملخّص المشروع، والأرقام معزولة */}
                {l.project && (
                  <p id={`lead-project-${l.id}`} className="mt-1 text-sm text-ink">
                    {workLabel(l.project, t)} · {[l.project.city, nameOf(locale, l.project.governorates)].filter(Boolean).join('، ')}
                    {l.project.desired_area_m2 !== null && (
                      <>
                        {' · '}
                        <span className="num font-semibold">{ltr(formatQuantity(Number(l.project.desired_area_m2)))}</span> {t.projects.squareMeters}
                      </>
                    )}
                    {l.project.floors !== null && (
                      <>
                        {' · '}
                        {t.works.floors}: <span className="num font-semibold">{ltr(formatQuantity(Number(l.project.floors)))}</span>
                      </>
                    )}
                    {l.project.has_plan !== null && <> · {l.project.has_plan ? t.works.planYes : t.works.planNo}</>}
                  </p>
                )}
                {l.model && (
                  <p className="mt-1 text-sm text-ink">
                    {p.leadAbout}: <strong>{locale === 'fr' ? l.model.title_fr : l.model.title_ar}</strong>
                  </p>
                )}
                {l.message && <p className="mt-1 text-sm leading-6 whitespace-pre-line text-ink-soft">{l.message}</p>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
