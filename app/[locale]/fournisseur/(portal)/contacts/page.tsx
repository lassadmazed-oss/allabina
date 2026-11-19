import { Card, Empty, PageHeader, Pill, btnGhost } from '@/components/ui'
import { markLeadsSeenAction } from '@/lib/actions/partners'
import { requireSupplier } from '@/lib/auth'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getLeads } from '@/lib/partner-queries'
import { phoneLabel } from '@/lib/partners'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).partners.leadsTitle }
}

/** «طلبات الاتّصال» — حرفاء تركوا رقمهم من صفحة الشريك. طلبات شركته هو، لا غير. */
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
                <a href={`tel:+216${l.phone}`} className="num mt-1 inline-block font-bold text-brand">
                  {ltr(phoneLabel(l.phone))}
                </a>
                {l.amount !== null && (
                  <p className="mt-1 text-sm text-ink">
                    {t.bank.amount}: <span className="num font-bold">{formatMoney(l.amount, locale)}</span>
                    {l.duration_years !== null && (
                      <>
                        {' · '}
                        {t.bank.duration}: <span className="num font-bold">{ltr(String(l.duration_years))}</span> {t.bank.years}
                      </>
                    )}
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
