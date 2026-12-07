import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import RequestsHead from '@/components/partenaire/RequestsHead'
import { Card, Empty, Flash, Pill, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { requireSupplier } from '@/lib/auth'
import { LEAD_TONE, isLeadState, leadNeedsReply, rfqRowState, type RfqRowState } from '@/lib/esp-partenaire'
import { getPartnerState, getPriceRequests } from '@/lib/esp-partenaire-queries'
import { formatDate, formatMoney, formatNumber, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ep, withEspMessages } from '@/lib/i18n/esp-partenaire'
import { fill } from '@/lib/lbina-text'
import { getGovernorates } from '@/lib/queries'
import { getOrdersFor, getRfqsFor, isRfqOpen } from '@/lib/supplier-rfq'
import { workLabel } from '@/lib/work-kinds'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: ep(toLocale((await params).locale)).req.tabs.prices }
}

const RFQ_TONE: Record<RfqRowState, 'gold' | 'amber' | 'green' | 'gray' | 'blue'> = { new: 'gold', quoted: 'blue', accepted: 'green', lost: 'gray', declined: 'gray', closed: 'gray' }

type Row = {
  key: string
  at: string
  fresh: boolean
  project: React.ReactNode
  item: React.ReactNode
  state: { label: string; tone: 'gold' | 'amber' | 'green' | 'gray' | 'blue' }
  action: { href: string; label: string; cls: string }
}

/**
 * P4 «طلبات الحرفاء» — التبويب الأوّل «طلبات الأسعار» (07/12/2026، «استوديو التصميم»): النتيجة الملموسة للشريك.
 * طلبات حقيقية بالكمّيات — حريف على قطعة من الكاتالوج، ولّا فريق اللَّبنة (طلب شراء لحضيرة) — الجديدة الأولى
 * بشارة «جديد» الذهبية. «أرسل السوم ←» يحلّ شاشة الردّ (السوم والأجل)؛ طلب الفريق يحلّ صفحتو كيما قبل.
 * الكموند المؤكّدة والاتّصالات في تبويباتهم.
 */
export default async function PriceRequestsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const d = ep(locale).req
  const session = await requireSupplier(locale)
  const portal = `/${locale}/fournisseur`
  const st = await getPartnerState(session.supplierId, portal)
  // المعماري والبنك: طلباتهم اتّصالات ومهام
  if (st.space !== 'supplier') redirect(`${portal}/contacts`)

  const [leads, rfqs, orders, governorates] = await Promise.all([getPriceRequests(session.supplierId), getRfqsFor(session.supplierId), getOrdersFor(session.supplierId), getGovernorates()])

  const fromLeads: Row[] = leads.map((l) => {
    const state = isLeadState(l.status) ? l.status : 'new'
    const unit = l.article?.quantity_mode ? d.qtyUnit[l.article.quantity_mode] : ''
    const where = l.project ? [l.project.city, nameOf(locale, l.project.governorates)].filter(Boolean).join('، ') : ''
    const reply = leadNeedsReply(state)
    return {
      key: `lead-${l.id}`,
      at: l.created_at,
      fresh: state === 'new',
      project: (
        <>
          <strong className="block text-ink">{l.project ? `${workLabel(l.project, t)}${where ? ` · ${where}` : ''}` : l.full_name}</strong>
          <span className="block text-xs text-muted">
            {d.fromClient} · {formatDate(l.created_at)}
          </span>
        </>
      ),
      item: (
        <>
          <bdi className="font-semibold text-ink">{l.article?.name ?? '—'}</bdi>
          {' · '}
          {l.quantity !== null ? (
            <span className="num">{ltr(`${formatQuantity(l.quantity)} ${unit}`.trim())}</span>
          ) : (
            <span className="text-xs text-muted">{d.noQuantity}</span>
          )}
          {state === 'answered' && l.reply_price !== null && (
            <span className="mt-0.5 block text-xs text-ink-soft">
              <span className="num font-semibold">{formatMoney(l.reply_price, locale)}</span>
              <AmountWords amount={l.reply_price} locale={locale} />
            </span>
          )}
        </>
      ),
      state: { label: d.states[state], tone: LEAD_TONE[state] },
      action: { href: `${portal}/contacts/${l.id}`, label: reply ? `${d.sendPrice} ←` : d.details, cls: reply ? btnGold : btnPrimary },
    }
  })

  const fromTeam: Row[] = rfqs.map((r) => {
    const state = rfqRowState(isRfqOpen(r.status), r.quote, null)
    const where = nameOf(locale, governorates.find((g) => g.code === r.governorate_code)) ?? ''
    return {
      key: `rfq-${r.id}`,
      at: r.submitted_at ?? '',
      fresh: state === 'new',
      project: (
        <>
          <strong className="block text-ink">
            {fill(d.teamRef, { ref: ltr(r.ref) })}
            {where ? ` · ${where}` : ''}
          </strong>
          <span className="block text-xs text-muted">
            {d.fromTeam} · {formatDate(r.submitted_at)}
          </span>
        </>
      ),
      item: (
        <>
          <span className="num">{fill(d.itemsCount, { n: formatNumber(r.items) })}</span>
          {r.quote && (
            <span className="mt-0.5 block text-xs text-ink-soft">
              <span className="num font-semibold">{formatMoney(r.quote.total, locale)}</span>
              <AmountWords amount={r.quote.total} locale={locale} />
            </span>
          )}
        </>
      ),
      state: { label: d.states[state], tone: RFQ_TONE[state] },
      action:
        state === 'accepted'
          ? { href: `${portal}/commandes`, label: d.deliveryFile, cls: btnGhost }
          : state === 'new'
            ? { href: `${portal}/demandes/${r.id}`, label: `${d.sendPrice} ←`, cls: btnGold }
            : { href: `${portal}/demandes/${r.id}`, label: d.details, cls: btnPrimary },
    }
  })

  // الجديدة الأولى، ثمّ الأحدث
  const rows = [...fromLeads, ...fromTeam].sort((a, b) => Number(b.fresh) - Number(a.fresh) || b.at.localeCompare(a.at))

  return (
    <>
      <RequestsHead base={portal} st={st} current="prices" counts={{ prices: st.newPriceRequests, orders: orders.length, contacts: st.newContacts }} d={d} lede={d.lede} />
      <Flash ok={sp.ok} err={sp.err} t={withEspMessages(t, locale)} />

      <Card>
        {rows.length === 0 ? (
          <Empty>{d.empty}</Empty>
        ) : (
          <div className="table-wrap">
            <table id="price-requests">
              <thead>
                <tr>
                  <th className="ui-th">{d.colProject}</th>
                  <th className="ui-th">{d.colItem}</th>
                  <th className="ui-th">{d.colState}</th>
                  <th className="ui-th">{d.colAction}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} id={r.key}>
                    <td className="ui-td">
                      <span className="flex items-start gap-2">
                        {r.fresh && <span className="mt-0.5 shrink-0 rounded-full bg-gold-light px-2 py-0.5 font-display text-[11px] font-bold text-ink">{d.fresh}</span>}
                        <span className="min-w-0">{r.project}</span>
                      </span>
                    </td>
                    <td className="ui-td">{r.item}</td>
                    <td className="ui-td">
                      <Pill tone={r.state.tone}>{r.state.label}</Pill>
                    </td>
                    <td className="ui-td">
                      <Link href={r.action.href} className={`${r.action.cls} ${btnSmall} whitespace-nowrap`}>
                        {r.action.label}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
