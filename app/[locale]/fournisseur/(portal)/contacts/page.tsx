import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { StayForm, StayToast } from '@/components/PartnerPageLive'
import RequestsHead from '@/components/partenaire/RequestsHead'
import { Card, Empty, Flash, Pill, btnGhost, btnSmall } from '@/components/ui'
import { stayEspaceAction } from '@/lib/actions/esp-partenaire'
import { markLeadsSeenAction } from '@/lib/actions/partners'
import { requireSupplier } from '@/lib/auth'
import { LEAD_TONE, isLeadState } from '@/lib/esp-partenaire'
import { getPartnerState, getPriceRequests } from '@/lib/esp-partenaire-queries'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ep, withEspMessages } from '@/lib/i18n/esp-partenaire'
import { getLeads } from '@/lib/partner-queries'
import { phoneLabel } from '@/lib/partners'
import { getOrdersFor } from '@/lib/supplier-rfq'
import { workLabel } from '@/lib/work-kinds'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: ep(toLocale((await params).locale)).req.tabs.contacts }
}

/**
 * P4 «طلبات الحرفاء» — تبويب «اتّصالات الحرفاء»: حرفاء طلبو يتّصلو من صفحة الشركة، ولّا اختارو المعماري، ولّا طلبو
 * تمويل من البنك. طلبات شركته هو، لا غير. الديفي مباشرة للشركة (04/12/2026): كلّ شركة تشوف تليفون الحريف وإيميلو،
 * وتتعامل معاه وحدها. طلبات الأسعار على القطع في تبويبها («طلبات الأسعار»).
 */
export default async function PartnerLeadsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.partners
  const d = ep(locale).req
  const session = await requireSupplier(locale)
  const portal = `/${locale}/fournisseur`
  const st = await getPartnerState(session.supplierId, portal)
  const supplier = st.space === 'supplier'
  const [all, prices, orders] = await Promise.all([getLeads(session.supplierId), supplier ? getPriceRequests(session.supplierId) : Promise.resolve([]), supplier ? getOrdersFor(session.supplierId) : Promise.resolve([])])
  // المزوّد: طلبات الأسعار في تبويبها؛ هنا الاتّصالات برك
  const priced = new Set(prices.map((x) => x.id))
  const leads = all.filter((l) => !priced.has(l.id))
  const fresh = all.some((l) => l.status === 'new')

  return (
    <>
      <RequestsHead base={portal} st={st} current="contacts" counts={{ prices: st.newPriceRequests, orders: orders.length, contacts: st.newContacts, missions: st.newMissions }} d={d} lede={d.contactsLede} />
      <Flash ok={sp.ok} err={sp.err} t={withEspMessages(t, locale)} />
      {fresh && (
        <StayForm name="seen" stay={stayEspaceAction} action={markLeadsSeenAction} className="mb-3">
          <input type="hidden" name="locale" value={locale} />
          <button type="submit" id="mark-seen" className={`${btnGhost} ${btnSmall}`}>
            {d.markSeen}
          </button>
        </StayForm>
      )}
      <Card>
        {leads.length === 0 ? (
          <Empty>{p.noLeads}</Empty>
        ) : (
          <ul id="leads" className="grid gap-3">
            {leads.map((l) => {
              const state = isLeadState(l.status) ? l.status : 'new'
              return (
                <li key={l.id} id={`lead-${l.id}`} className="rounded-[16px] border border-line bg-surface p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex flex-wrap items-center gap-1.5 font-semibold text-ink">
                      {state === 'new' && <span className="rounded-full bg-gold-light px-2 py-0.5 font-display text-[11px] font-bold text-ink">{d.fresh}</span>}
                      {l.full_name} {l.kind !== 'contact' && <Pill tone="blue">{(p.leadKinds as Record<string, string>)[l.kind] ?? l.kind}</Pill>}
                      {state !== 'new' && <Pill tone={LEAD_TONE[state]}>{d.states[state]}</Pill>}
                    </span>
                    <span className="text-xs text-muted">{formatDate(l.created_at)}</span>
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <a href={`tel:+216${l.phone}`} className="num inline-block font-bold text-ink underline underline-offset-4">
                      {ltr(phoneLabel(l.phone))}
                    </a>
                    {l.email && (
                      <a id={`lead-email-${l.id}`} href={`mailto:${l.email}`} dir="ltr" className="inline-block text-sm font-semibold break-all text-ink underline">
                        {l.email}
                      </a>
                    )}
                  </p>
                  {l.amount !== null && (
                    <p className="mt-1 text-sm text-ink">
                      {t.bank.amount}:{' '}
                      <span className="num font-bold">
                        {formatMoney(l.amount, locale)}
                        <AmountWords amount={l.amount} locale={locale} />
                      </span>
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
                  <p className="mt-2">
                    <Link href={`${portal}/contacts/${l.id}`} className={`${btnGhost} ${btnSmall}`}>
                      {d.details}
                    </Link>
                  </p>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
      <StayToast close={t.safhati.packs.close} />
    </>
  )
}
