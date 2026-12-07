import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import RequestsBlock from '@/components/client/RequestsBlock'
import { NextStepCard } from '@/components/client/ClientParts'
import { ClientOfferPill } from '@/components/status'
import { Card, PageHeader, btnGhost, btnGold, btnSmall } from '@/components/ui'
import { requireCitizen } from '@/lib/auth'
import { convertTax, versionTotals } from '@/lib/calc'
import { getOffersByRequest } from '@/lib/client-offer-queries'
import { canRespond } from '@/lib/client-offers'
import { monthsOf, offerSections } from '@/lib/client-space-calc'
import { getClientOverview } from '@/lib/client-space'
import { loadVersion } from '@/lib/estimates'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { todayIso } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'
import { SCOPE_PARTS } from '@/lib/price-status'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).clientSpace.doors.devis }
}

/**
 * C2 «الديفي والعقد» (07/12/2026، «استوديو التصميم»): قراءة سهلة للعرض بلا جداول معقّدة — المجموع دون أداء،
 * الأداء، والنهائي بالحروف، والمدّة؛ الأبواب الكبرى (الهيكل · التجهيز · التشطيب) بالنسبة والمبلغ؛ وزرّين: «قبول
 * العرض والانطلاق» بالذهبي ولّا «اطلب تعديل». كلّ زرّ يفتح شاشتو في صفحة العرض (`?etape=`)، والديفي كامل بالتفصيل
 * يقعد غادي. تحت: العقد، ومطالبي وإشعاراتي ومحاكاتي.
 *
 * العرض = آخر عرض بُعث لـ«مطلبي» (lib/client-space.ts `mainRequestOf`)، بمعرّف ملفّ صاحب الجلسة.
 */
export default async function ClientDevisPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const d = t.clientSpace
  const session = await requireCitizen(locale)
  const base = `/${locale}/citoyen`

  const { request, project } = await getClientOverview(session.citizenId)
  const offer = request ? ((await getOffersByRequest(request.id))[0] ?? null) : null
  const loaded = offer ? await loadVersion(offer.version_id) : null

  const view =
    offer && loaded
      ? (() => {
          const vat = loaded.version.vat_rate
          const ht = offer.amount_ht
          const ttc = convertTax(ht, 'HT', 'TTC', vat)
          const partOf = new Map(loaded.lots.map((l) => [l.id, l.stage_part]))
          const rows = Object.entries(versionTotals(loaded.items, loaded.version).saleByLot).map(([lot, parts]) => ({ part: partOf.get(lot) ?? 'gros_oeuvre', amount: Number(parts.total ?? 0) }))
          return {
            ht,
            ttc,
            tax: Math.round((ttc - ht) * 1000) / 1000,
            months: monthsOf(offer.duration_days),
            answerable: canRespond(offer, loaded.version.status, todayIso()),
            page: `${base}/demandes/${offer.request_id}/offre/${offer.id}`,
            sections: offerSections(rows, SCOPE_PARTS, ttc),
          }
        })()
      : null

  return (
    <>
      <PageHeader title={d.doors.devis} lede={d.devisLede} />

      {offer && view ? (
        <div className="grid gap-4">
          <section id="client-offer" className="card rounded-[22px] border-[1.5px] border-gold-light bg-surface p-4 shadow-xs sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="display text-lg font-extrabold text-ink">{offer.status === 'sent' ? d.offerReady : fill(d.offerOf, { ref: offer.ref })}</p>
                <p className="num text-xs text-muted">
                  {ltr(offer.ref)} · {formatDate(offer.sent_at)}
                </p>
              </div>
              <ClientOfferPill status={offer.status} t={t} client />
            </div>

            <dl className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-canvas p-3">
                <dt className="text-xs font-semibold text-muted">{d.totalHt}</dt>
                <dd id="client-offer-ht" className="num display mt-1 text-lg font-extrabold text-ink">
                  {formatMoney(view.ht, locale)}
                </dd>
                <AmountWords amount={view.ht} locale={locale} className="text-[11px] text-ink-soft" />
              </div>
              <div className="rounded-xl bg-canvas p-3">
                <dt className="text-xs font-semibold text-muted">{d.vat}</dt>
                <dd id="client-offer-vat" className="num display mt-1 text-lg font-extrabold text-ink">
                  {formatMoney(view.tax, locale)}
                </dd>
                <AmountWords amount={view.tax} locale={locale} className="text-[11px] text-ink-soft" />
              </div>
              <div className="rounded-xl bg-gold-soft p-3">
                <dt className="text-xs font-semibold text-ink">{d.totalTtc}</dt>
                <dd id="client-offer-ttc" className="num display mt-1 text-2xl font-extrabold text-ink">
                  {formatMoney(view.ttc, locale)}
                </dd>
                <AmountWords amount={view.ttc} locale={locale} label className="text-xs text-ink-soft" />
              </div>
            </dl>
            {view.months !== null && <p className="mt-3 text-sm font-semibold text-ink">{fill(d.months, { n: view.months })}</p>}

            <div className="mt-4 flex flex-wrap gap-2">
              {view.answerable && (
                <>
                  <Link id="client-offer-accept" href={`${view.page}?etape=accepter`} className={btnGold}>
                    {d.accept}
                  </Link>
                  <Link id="client-offer-change" href={`${view.page}?etape=remarques`} className={btnGhost}>
                    {d.change}
                  </Link>
                </>
              )}
              <Link id="client-offer-full" href={view.page} className={`${btnGhost} ${btnSmall} self-center`}>
                {d.fullOffer}
              </Link>
            </div>
          </section>

          {view.sections.length > 0 && (
            <Card title={d.sections}>
              <div className="overflow-x-auto">
                <table id="client-offer-sections" className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-start text-xs text-muted">
                      <th className="py-2 text-start font-semibold">{d.sectionCol}</th>
                      <th className="py-2 text-end font-semibold">{d.shareCol}</th>
                      <th className="py-2 text-end font-semibold">{d.amountCol}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.sections.map((s) => (
                      <tr key={s.part} data-part={s.part} className="border-b border-line last:border-0">
                        <td className="py-2.5 font-semibold text-ink">{(d.parts as Record<string, string>)[s.part] ?? s.part}</td>
                        <td className="num py-2.5 text-end text-ink-soft">{ltr(`${s.share}%`)}</td>
                        <td className="py-2.5 text-end">
                          <span className="num font-bold text-ink">{formatMoney(s.amount, locale)}</span>
                          <AmountWords amount={s.amount} locale={locale} className="text-[11px] text-ink-soft" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      ) : request ? (
        <NextStepCard title={d.noProjectTitle} body={d.noOffer} href={`${base}/demandes/${request.id}`} cta={ltr(request.ref)} />
      ) : (
        <NextStepCard title={d.noRequestTitle} body={d.noRequestBody} href={`${base}/demandes/nouvelle`} cta={d.newRequest} />
      )}

      {project && (
        <Card title={d.contractTitle} className="mt-4">
          <dl id="client-contract" className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">{d.contractRef}</dt>
              <dd className="num font-bold text-ink">{ltr(project.contractRef ?? project.ref)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{d.contractDate}</dt>
              <dd className="font-bold text-ink">{project.contractSignedOn ? formatDate(project.contractSignedOn) : d.contractNone}</dd>
            </div>
          </dl>
        </Card>
      )}

      <div className="mt-8 mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-bold tracking-[0.18em] text-muted uppercase">{d.myRequests}</h2>
        <Link id="client-new-request" href={`${base}/demandes/nouvelle`} className={`${btnGhost} ${btnSmall}`}>
          {d.newRequest}
        </Link>
      </div>
      <RequestsBlock citizenId={session.citizenId} userId={session.userId} locale={locale} t={t} />
    </>
  )
}
