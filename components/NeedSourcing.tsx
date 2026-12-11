import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { RequestStatusPill } from '@/components/gestion'
import { Card, Pill, btnGhost, btnPrimary, type Tone } from '@/components/ui'
import { askNeedQuotesAction, chooseNeedSupplierAction } from '@/lib/actions/need-quotes'
import { COLLECT_MODES, PAYMENT_WAYS, QUOTE_MAX_SUPPLIERS, cheapestPerLine, preselectSuppliers, type Nearness } from '@/lib/need-lines'
import type { NeedAsked, NeedOffers, NeedQuote, NeedUnit, Sourcing, SourcingCompany } from '@/lib/need-sourcing-queries'
import { displayPhone } from '@/lib/citizens'
import { fillText, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'

/**
 * «شكون يبيع؟» في شاشة طلب السلعة (11/12/2026، صاحب المشروع: «نلقى انا مثلا شنو الشركات اللي تبيعهم هذوك الكل …
 * سوامهم الكل عندنا … تظهر لنا اقرب شركة للشانتي»): السلعة سطر بسطر بأرخص سوم، الشركات اللي عندها أسوام (الأقرب،
 * ثمّ اللي عندها أكثر سطور، ثمّ الأرخص) بمجموعها، والشركات الكلّ بالقرب مع بحث بالاسم. للمكتب برك (الأسوام).
 *
 * «اطلب ديفي» (القطعة 2): الأقرب اللي عندها أسوام مختارين من الأوّل (3)، حتّى 10؛ اللي عندها فضاء يوصلها الطلب، اللي
 * لا بالتليفون. كي يتبعث، يبان «طلب الديفي DA-…: تبعث لـ3 شركات، ردّ منهم 1» ورابط المقارنة.
 *
 * «اختار الشركة هذي» (القطعة 3أ): العروض اللي جات، اللي تغطّي أكثر ثمّ الأرخص الأوّلين (الأولى مختارة)، وكيفاش نخلّصو
 * (عهدة الشيف، فيرمون، شيك، كمبيالة بتاريخها) وكيفاش تجي السلعة. ضغطة وحدة: الطلبية تتعمل وتتبعث، والشيف يتبلّغ.
 *
 * «عمّر السوم اللي عطاتهولنا الشركة» (القطعة 3ب-2): الشركات الكلّ اللي طلبنا منها، ردّت ولّا لا، بالتليفون؛ قدّام اللي
 * ما ردّتش «عمّر سومها»، وقدّام اللي عمّرو المكتب «بدّل السوم»؛ و«زيد شركة وعمّر سومها». كلّ زرّ شاشة وحدها.
 */

/** «اطلب ديفي»: آخر طلب ديفي على الطلب هذا، واللي يشوف الصفحة ينجم يبعث (وكان الطلب يستنّى، يوافق عليه) */
export type NeedAsk = {
  needId: string
  quote: NeedQuote | null
  quoteOpen: boolean
  canAsk: boolean
  pending: boolean
  today: string
  /** القطعة 3أ: العروض اللي جات مقارنة، واللي يشوف ينجم يختار (كان المطلب يستنّى، لازم يصادق زادة) */
  offers: NeedOffers | null
  ordered: boolean
  canChoose: boolean
  waitsValidation: boolean
  /** القطعة 3ب-2: الشركات اللي طلبنا منها، واللي يشوف ينجم يعمّر أسوامها (الطلب مازال يقبل عروض) */
  asked: NeedAsked[] | null
  canEnter: boolean
}

const NEAR_KEY: Record<Nearness, 'same' | 'zone' | 'far'> = { 0: 'same', 1: 'zone', 2: 'far' }
const NEAR_TONE: Record<Nearness, Tone> = { 0: 'green', 1: 'blue', 2: 'gray' }

export default function NeedSourcing({ sourcing, units, q, here, ask, locale, t }: { sourcing: Sourcing; units: NeedUnit[]; q: string; here: string; ask?: NeedAsk; locale: Locale; t: Dict }) {
  const n = t.chantier.needs
  const { lines, sellers, companies, governorate } = sourcing
  const unitName = (code: string | null) => {
    const u = code ? units.find((x) => x.code === code) : undefined
    return u ? (locale === 'fr' ? (u.symbol ?? u.name_fr) : u.name_ar) : ''
  }
  const cheapest = cheapestPerLine(
    lines.map((l) => ({ id: l.id, materialIds: l.materialIds, unit: l.unit_code, quantity: l.quantity })),
    sellers,
  )
  const nameById = new Map(companies.map((c) => [c.id, c.name]))
  const near = (v: Nearness) => <Pill tone={NEAR_TONE[v]}>{n.near[NEAR_KEY[v]]}</Pill>
  const needle = q.trim().toLocaleLowerCase('fr')
  const shown = (needle ? companies.filter((c) => c.name.toLocaleLowerCase('fr').includes(needle)) : companies).slice(0, 40)
  const covered = new Map(sellers.map((s) => [s.supplierId, s.covered]))
  // «اطلب ديفي»: المختارين من الأوّل يبانو ديما؛ بعدهم اللي لقاهم البحث، ولّا الأقرب بترتيب «شكون يبيع؟»
  const preselected = preselectSuppliers(sellers, companies)
  const byId = new Map(companies.map((c) => [c.id, c]))
  const ranked = [...sellers.map((s) => s.company), ...companies]
  const pool = needle ? companies.filter((c) => c.name.toLocaleLowerCase('fr').includes(needle)) : ranked
  const candidates: SourcingCompany[] = []
  for (const c of [...preselected.flatMap((id) => byId.get(id) ?? []), ...pool]) {
    if (candidates.length >= 15) break
    if (!candidates.some((x) => x.id === c.id)) candidates.push(c)
  }
  const showForm = !!ask && ask.canAsk && lines.length > 0 && !ask.quoteOpen

  return (
    <Card title={n.whoSells} hint={n.whoSellsHint} className="mt-4">
      <div id="qui-vend" className="grid scroll-mt-4 gap-4">
        {governorate && (
          <p className="text-sm text-muted">
            {n.siteIn} <b className="text-ink">{nameOf(locale, governorate)}</b>
          </p>
        )}

        {lines.length === 0 ? (
          <p className="rounded-md border border-line px-3 py-2 text-sm leading-7 text-muted">{n.oldNeed}</p>
        ) : (
          <>
            <section aria-labelledby="qv-lines-t" className="grid gap-2">
              <h3 id="qv-lines-t" className="font-display text-sm font-semibold text-ink">
                {n.byLine} · {fillText(n.linesCount, { n: formatQuantity(lines.length) })}
              </h3>
              <div className="overflow-x-auto">
                <table id="qv-lines" className="w-full min-w-[34rem] border-collapse text-sm">
                  <thead>
                    <tr>
                      <th className="ui-th">{n.lineItem}</th>
                      <th className="ui-th">{n.lineQty}</th>
                      <th className="ui-th">{n.cheapest}</th>
                      <th className="ui-th">{n.sellersOn}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l) => {
                      const best = cheapest[l.id]
                      return (
                        <tr key={l.id}>
                          <td className="ui-td">
                            <span className="block font-semibold text-ink">{l.label}</span>
                            {!l.material_id && <span className="block text-xs text-muted">{n.handTyped}</span>}
                          </td>
                          <td className="ui-td whitespace-nowrap">
                            <span className="num">{formatQuantity(l.quantity)}</span> {unitName(l.unit_code)}
                          </td>
                          <td className="ui-td">
                            {best ? (
                              <>
                                <span className="num block font-semibold text-ink">{formatMoney(best.total, locale)}</span>
                                <AmountWords amount={best.total} locale={locale} />
                                <span className="block text-xs text-muted">{nameById.get(best.supplierId)}</span>
                              </>
                            ) : (
                              <Pill tone="amber">{n.noPrice}</Pill>
                            )}
                          </td>
                          <td className="ui-td num">{formatQuantity(best?.count ?? 0)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section aria-labelledby="qv-sellers-t" className="grid gap-2">
              <h3 id="qv-sellers-t" className="font-display text-sm font-semibold text-ink">
                {n.sellers}
              </h3>
              {sellers.length === 0 ? (
                <p className="text-sm text-muted">{n.noSellers}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table id="qv-sellers" className="w-full min-w-[34rem] border-collapse text-sm">
                    <thead>
                      <tr>
                        <th className="ui-th">{n.company}</th>
                        <th className="ui-th">{n.covered}</th>
                        <th className="ui-th">{n.total}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sellers.map((s) => (
                        <tr key={s.supplierId}>
                          <td className="ui-td">
                            <Link href={`/${locale}/admin/fournisseurs/${s.supplierId}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                              {s.company.name}
                            </Link>
                            <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                              {s.company.governorate && nameOf(locale, s.company.governorate)} {near(s.near)}
                            </span>
                          </td>
                          <td className="ui-td num">{ltr(`${s.covered} / ${lines.length}`)}</td>
                          <td className="ui-td">
                            <span className="num block font-semibold text-ink">{formatMoney(s.total, locale)}</span>
                            <AmountWords amount={s.total} locale={locale} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="mt-1 text-xs text-muted">{n.totalHint}</p>
                </div>
              )}
            </section>
          </>
        )}

        {ask && (ask.quote || ask.canAsk) && (
          <section id="qv-ask" aria-labelledby="qv-ask-t" className="grid gap-3 rounded-lg border border-line p-3">
            <h3 id="qv-ask-t" className="font-display text-sm font-semibold text-ink">
              {n.askTitle}
            </h3>
            {ask.quote && (
              <p id="qv-quote" className="flex flex-wrap items-center gap-2 text-sm leading-7">
                <span>{fillText(n.quoteSent, { ref: ltr(ask.quote.ref), c: formatQuantity(ask.quote.consulted), a: formatQuantity(ask.quote.answered) })}</span>
                <RequestStatusPill status={ask.quote.status} t={t} />
                <Link href={`/${locale}/admin/achats/${ask.quote.id}#quotes`} className="font-semibold text-brand underline underline-offset-4">
                  {n.quoteOpen}
                </Link>
              </p>
            )}
            {ask.asked && ask.asked.length > 0 && <AskedList ask={ask} asked={ask.asked} here={here} locale={locale} t={t} />}
            {ask.offers && ask.offers.offers.length > 0 && !ask.ordered && <ChooseOffer ask={ask} offers={ask.offers} locale={locale} t={t} />}
            {ask.quote && !ask.quoteOpen && ask.canAsk && <p className="text-sm text-muted">{n.askAgain}</p>}
            {ask.canAsk && !ask.quoteOpen && lines.length === 0 && <p className="text-sm text-muted">{n.askNoLines}</p>}
            {showForm && candidates.length === 0 && <p className="text-sm text-muted">{n.askNoCompany}</p>}
            {showForm && candidates.length > 0 && (
              <form id="qv-ask-form" action={askNeedQuotesAction} className="grid gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="need_id" value={ask.needId} />
                <p className="text-sm leading-7 text-muted">{fillText(n.askHint, { n: formatQuantity(QUOTE_MAX_SUPPLIERS) })}</p>
                {ask.pending && <p className="text-sm font-semibold text-ink">{n.askApproves}</p>}
                <ul id="qv-ask-companies" className="grid gap-1.5">
                  {candidates.map((c) => (
                    <li key={c.id}>
                      <label className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-line px-3 py-2 text-sm">
                        <input type="checkbox" name="suppliers" value={c.id} defaultChecked={preselected.includes(c.id)} aria-label={c.name} className="size-4 shrink-0 accent-brand" />
                        <span className="font-semibold text-ink">{c.name}</span>
                        <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                          {c.governorate && nameOf(locale, c.governorate)}
                          {near(c.near)}
                          <span className="num">{ltr(`${covered.get(c.id) ?? 0} / ${lines.length}`)}</span>
                          {c.hasSpace ? (
                            <Pill tone="green">{n.askSpace}</Pill>
                          ) : (
                            <>
                              <Pill tone="amber">{n.askNoSpace}</Pill>
                              {c.phone && (
                                <bdi dir="ltr" className="num">
                                  {displayPhone(c.phone)}
                                </bdi>
                              )}
                            </>
                          )}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
                <label className="grid max-w-xs gap-1 text-sm">
                  <span className="font-semibold text-ink">{n.askDeadline}</span>
                  <input type="date" name="needed_by" min={ask.today} dir="ltr" className="ui-input min-h-11" />
                </label>
                <div>
                  <button type="submit" className={`${btnPrimary} min-h-11`}>
                    {n.askSend}
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

        <details id="qv-all" open={!!needle} className="rounded-lg border border-line p-3">
          <summary className="cursor-pointer font-display text-sm font-semibold text-ink">
            {n.allCompanies} <span className="num text-muted">({formatQuantity(companies.length)})</span>
          </summary>
          <form method="get" action={`${here}#qui-vend`} role="search" className="mt-3 flex flex-wrap gap-2">
            <input name="q" defaultValue={q} maxLength={60} aria-label={n.search} placeholder={n.search} className="ui-input min-h-11 flex-1" />
            <button type="submit" className={`${btnGhost} min-h-11`}>
              {n.searchGo}
            </button>
          </form>
          {shown.length === 0 ? (
            <p className="mt-3 text-sm text-muted">{n.noCompany}</p>
          ) : (
            <ul id="qv-companies" className="mt-3 grid gap-1.5">
              {shown.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line px-3 py-2 text-sm">
                  <Link href={`/${locale}/admin/fournisseurs/${c.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                    {c.name}
                  </Link>
                  <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    {c.governorate && nameOf(locale, c.governorate)}
                    {near(c.near)}
                    {lines.length > 0 && <span className="num">{ltr(`${covered.get(c.id) ?? 0} / ${lines.length}`)}</span>}
                    {c.phone && (
                      <bdi dir="ltr" className="num">
                        {displayPhone(c.phone)}
                      </bdi>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </details>
      </div>
    </Card>
  )
}

const RESPONSE_TONE: Record<string, Tone> = { pending: 'gray', quote: 'green', alternative: 'gold', details: 'blue', declined: 'red' }

/** «الشركات اللي طلبنا منها» و«عمّر سومها» (القطعة 3ب-2) */
function AskedList({ ask, asked, here, locale, t }: { ask: NeedAsk; asked: NeedAsked[]; here: string; locale: Locale; t: Dict }) {
  const n = t.chantier.needs
  const o = n.office
  const responses = o.responses as Record<string, string>
  return (
    <section id="qv-asked" aria-labelledby="qv-asked-t" className="grid scroll-mt-4 gap-2 border-t border-line pt-3">
      <h4 id="qv-asked-t" className="font-display text-sm font-semibold text-ink">
        {o.askedTitle} <span className="num text-muted">({formatQuantity(asked.length)})</span>
      </h4>
      <ul className="grid gap-1.5">
        {asked.map((a) => (
          <li key={a.supplierId} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-line px-3 py-2 text-sm">
            <span className="font-semibold text-ink">{a.name}</span>
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
              {a.governorate && nameOf(locale, a.governorate)}
              <Pill tone={RESPONSE_TONE[a.response] ?? 'gray'}>{responses[a.response] ?? a.response}</Pill>
              {a.quote?.byOffice && <Pill tone="blue">{o.byOffice}</Pill>}
              <Pill tone={a.hasSpace ? 'green' : 'amber'}>{a.hasSpace ? n.askSpace : n.askNoSpace}</Pill>
              {a.phone && (
                <bdi dir="ltr" className="num">
                  {displayPhone(a.phone)}
                </bdi>
              )}
            </span>
            {ask.canEnter && (!a.quote || a.quote.byOffice) && (
              <Link href={`${here}/sawm/${a.supplierId}`} className={`${btnGhost} ms-auto min-h-11`}>
                {a.quote ? o.edit : o.enter}
              </Link>
            )}
          </li>
        ))}
      </ul>
      {ask.canEnter && (
        <p>
          <Link id="qv-add" href={`${here}/sawm`} className="text-sm font-semibold text-brand underline underline-offset-4">
            {o.add}
          </Link>
        </p>
      )}
    </section>
  )
}

/** المقارنة و«اختار الشركة هذي» (القطعة 3أ) */
function ChooseOffer({ ask, offers, locale, t }: { ask: NeedAsk; offers: NeedOffers; locale: Locale; t: Dict }) {
  const n = t.chantier.needs
  const c = n.choose
  const itemName = new Map(offers.items.map((i) => [i.id, nameOf(locale, i.name)]))
  const total = offers.items.length
  const list = (
    <ul id="qv-offers" className="grid gap-1.5">
      {offers.offers.map((o, idx) => (
        <li key={o.supplierId}>
          <label className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-line px-3 py-2 text-sm ${ask.canChoose ? 'cursor-pointer' : ''}`}>
            {ask.canChoose && <input type="radio" name="supplier_id" value={o.supplierId} required defaultChecked={idx === 0} aria-label={o.name} className="size-4 shrink-0 accent-brand" />}
            <span className="font-semibold text-ink">{o.name}</span>
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
              {o.governorate && nameOf(locale, o.governorate)}
              <span className="num">{ltr(`${o.covered} / ${total}`)}</span>
              {o.deliveryDays !== null && <span>{fillText(c.days, { n: formatQuantity(o.deliveryDays) })}</span>}
              {o.alternative && <Pill tone="amber">{c.alternative}</Pill>}
              {o.byOffice && <Pill tone="blue">{n.office.byOffice}</Pill>}
              {!o.hasSpace && o.phone && (
                <bdi dir="ltr" className="num">
                  {displayPhone(o.phone)}
                </bdi>
              )}
              {o.docId && (
                <a href={`/api/files/project/${o.docId}`} target="_blank" rel="noopener" className="font-semibold text-brand underline underline-offset-4">
                  {n.office.docLink}
                </a>
              )}
            </span>
            <span className="ms-auto text-end">
              <span className="num font-semibold text-ink">{formatMoney(o.total, locale)}</span>
              <AmountWords amount={o.total} locale={locale} />
            </span>
            {o.missing.length > 0 && (
              <span className="basis-full text-xs text-warn">
                {c.missing} {o.missing.map((id) => itemName.get(id) ?? '—').join(locale === 'fr' ? ', ' : '، ')}
              </span>
            )}
          </label>
        </li>
      ))}
    </ul>
  )
  return (
    <section id="qv-choose" aria-labelledby="qv-choose-t" className="grid scroll-mt-4 gap-3 border-t border-line pt-3">
      <h4 id="qv-choose-t" className="font-display text-sm font-semibold text-ink">
        {fillText(c.title, { n: formatQuantity(offers.offers.length) })}
      </h4>
      <p className="text-sm leading-7 text-muted">{c.hint}</p>
      {!ask.canChoose ? (
        <>
          {list}
          <p className="text-sm text-muted">{ask.waitsValidation ? c.waitsValidation : c.noRights}</p>
        </>
      ) : (
        <form id="qv-choose-form" action={chooseNeedSupplierAction} className="grid gap-3">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="need_id" value={ask.needId} />
          {list}
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-semibold text-ink">{c.wayTitle}</legend>
            <div className="flex flex-wrap gap-2">
              {PAYMENT_WAYS.map((w) => (
                <label key={w} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line px-3 text-sm">
                  <input type="radio" name="payment_way" value={w} required className="size-4 accent-brand" />
                  {n.pickup.ways[w]}
                </label>
              ))}
            </div>
            <label className="grid max-w-xs gap-1 text-sm">
              <span className="text-muted">{c.traiteDue}</span>
              <input type="date" name="traite_due" min={ask.today} dir="ltr" className="ui-input min-h-11" />
            </label>
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-semibold text-ink">{c.collectTitle}</legend>
            <div className="flex flex-wrap gap-2">
              {COLLECT_MODES.map((m) => (
                <label key={m} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line px-3 text-sm">
                  <input type="radio" name="collect_mode" value={m} defaultChecked={m === 'pickup'} className="size-4 accent-brand" />
                  {c.collect[m]}
                </label>
              ))}
            </div>
          </fieldset>
          {ask.waitsValidation && <p className="text-sm font-semibold text-ink">{c.validates}</p>}
          <div>
            <button type="submit" className={`${btnPrimary} min-h-11`}>
              {c.send}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
