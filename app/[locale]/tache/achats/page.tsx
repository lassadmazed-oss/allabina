import Link from 'next/link'
import { Amount, TacheFlash, TaskEmpty, TaskHead } from '@/components/tache/Parts'
import { Banner, Card, Pill, btnDanger, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { tacheNeedRefuseAction, tacheOrderAction, tacheTruckAction } from '@/lib/actions/taches'
import { formatDate, formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { equipeDict } from '@/lib/i18n/esp-equipe'
import { tunisToday } from '@/lib/sites'
import { NEED_STAGE_TONE, QUICK_MATERIALS, inScope } from '@/lib/tache'
import { requireTask } from '@/lib/tache-access'
import { needOf, offersFor, purchaseQueue, unitNamer, type NeedRow, type PriceOffer } from '@/lib/tache-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: equipeDict(toLocale((await params).locale)).tasks.achats.label }
}

/**
 * T7 «المشتريات والكموند من الشركاء»: طلبات الورشات (T5) توصل هنا وحدها، بالكمّية ونهار الحاجة. «قارن وثبّت»:
 * أسوام الشركاء المصادق عليها جنب بعضها، أحسن عرض بالأصفر، وضغطة وحدة ← بون كموند للشريك. من بعد «عيّن الكميون»:
 * الشاف يشوف «الكميون في الطريق» في T5.
 */
export default async function TachePurchasesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ besoin?: string; ecran?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const w = equipeDict(locale)
  const x = w.t7
  const m5 = w.t5
  const { scope } = await requireTask(locale, 'achats')
  const unitName = await unitNamer(locale)
  const base = `/${locale}/tache/achats`
  const what = (n: NeedRow) => (n.material_key && n.material_key !== 'autre' ? m5.materials[n.material_key as keyof typeof m5.materials] : n.need.split(' — ')[0])
  const qty = (n: NeedRow) => (n.quantity !== null ? `${formatQuantity(n.quantity)} ${unitName(n.unit)}` : '—')

  // ── شاشة وحدها: المقارنة ولّا الكميون لطلب
  const need = sp.besoin && isUuid(sp.besoin) ? await needOf(sp.besoin) : null
  if (need && inScope(scope, need.project_id)) {
    const head = (
      <div id="t7-need" className="mb-4 flex flex-wrap items-center gap-2 rounded-[18px] border border-line bg-surface px-4 py-3">
        <span className="display text-lg font-extrabold text-ink">{what(need)}</span>
        <span className="num font-display text-sm font-medium text-ink">{qty(need)}</span>
        <Pill tone={NEED_STAGE_TONE[need.stage]}>{m5.stages[need.stage]}</Pill>
        <span className="text-xs text-muted">
          {need.site?.name} · <span className="num">{ltr(need.ref)}</span>
          {need.needed_on ? ` · ${x.neededOn} ${formatDate(need.needed_on)}` : ''}
        </span>
      </div>
    )

    if (sp.ecran === 'camion') {
      return (
        <>
          <TaskHead code="T7" title={`${x.truckTitle} ${what(need)}`} lede={need.supplier ? `${x.partner}: ${need.supplier}` : undefined} />
          <TacheFlash ok={sp.ok} err={sp.err} w={w} t={t} />
          {head}
          {need.stage !== 'bought' ? (
            <Banner tone="info">{m5.stages[need.stage]}</Banner>
          ) : (
            <Card className="max-w-xl">
              <form action={tacheTruckAction} className="grid gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="need_id" value={need.id} />
                <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                  {x.carrier}
                  <input id="t7-carrier" name="carrier" required minLength={2} maxLength={80} className="ui-input" />
                </label>
                <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                  {x.date}
                  <input type="date" name="needed_on" min={tunisToday()} defaultValue={need.needed_on ?? ''} className="ui-input" />
                </label>
                <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                  {x.price}
                  <input name="price" inputMode="decimal" dir="ltr" className="ui-input num" />
                </label>
                <button id="t7-assign" type="submit" className={btnGold}>
                  {x.assign}
                </button>
              </form>
            </Card>
          )}
        </>
      )
    }

    const { offers, reference, materials, suppliers } = await offersFor(need)
    // طلب قديم بلا كمّية ولا وحدة: تتكتب مع البون اليدوي
    const noQty = need.quantity === null || !need.unit
    const unitCodes = [...new Set(QUICK_MATERIALS.flatMap((m) => [...m.units]))]
    const row = (o: PriceOffer, buy: boolean) => (
      <tr key={o.key} data-offer={o.best ? 'best' : buy ? 'offer' : 'reference'} className={o.best ? 'bg-gold-soft' : ''}>
        <td className="ui-td">
          <span className="block font-display font-medium text-ink">{buy ? o.supplier : x.reference}</span>
          <span className="text-[11px] text-muted">{locale === 'fr' ? o.material : o.materialAr || o.material}</span>
          {o.best && (
            <span className="mt-1 block">
              <Pill tone="gold">★ {x.best}</Pill>
            </span>
          )}
        </td>
        <td className="ui-td">
          <Amount n={o.unitPrice} locale={locale} />
        </td>
        <td className="ui-td">{o.transport > 0 ? <Amount n={o.transport} locale={locale} /> : <span className="text-xs text-muted">—</span>}</td>
        <td className="ui-td">
          <Amount n={o.total} locale={locale} className="text-ink" />
        </td>
        <td className="ui-td">
          {buy && need.stage === 'pending' && (
            <form action={tacheOrderAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="need_id" value={need.id} />
              <input type="hidden" name="price_id" value={o.priceId} />
              <button type="submit" className={`${o.best ? btnGold : btnPrimary} ${btnSmall} whitespace-nowrap`}>
                {x.pick}
              </button>
            </form>
          )}
        </td>
      </tr>
    )
    return (
      <>
        <TaskHead code="T7" title={x.compare} lede={x.offersTitle} />
        <TacheFlash ok={sp.ok} err={sp.err} w={w} t={t} />
        {head}
        {need.stage !== 'pending' ? (
          <Banner tone="info">{m5.stages[need.stage]}</Banner>
        ) : (
          <div className="grid gap-4">
            {noQty && <Banner tone="warn">{x.qtyMissing}</Banner>}
            <Card title={x.offersTitle}>
              {offers.length === 0 && <TaskEmpty small icon="pricetag" title={x.noOffers} className="mb-3" />}
              {(offers.length > 0 || reference) && (
                <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                  <table id="t7-offers" className="w-full min-w-[36rem] border-collapse">
                    <thead>
                      <tr>
                        <th className="ui-th">{x.partner}</th>
                        <th className="ui-th">{x.unitPrice}</th>
                        <th className="ui-th">{x.transport}</th>
                        <th className="ui-th">{x.total}</th>
                        <th className="ui-th" />
                      </tr>
                    </thead>
                    <tbody>
                      {offers.map((o) => row(o, true))}
                      {reference && row(reference, false)}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card title={x.manual}>
                <form action={tacheOrderAction} className="grid gap-3">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="need_id" value={need.id} />
                  <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                    {x.partner}
                    <select id="t7-supplier" name="supplier_id" required defaultValue="" className="ui-input">
                      <option value="" disabled>
                        {x.choose}
                      </option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.company_name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                    {x.material}
                    <select id="t7-material" name="material_id" required defaultValue="" className="ui-input">
                      <option value="" disabled>
                        {x.materialPick}
                      </option>
                      {materials.map((m) => (
                        <option key={m.id} value={m.id}>
                          {locale === 'fr' ? m.name_fr : m.name_ar}
                        </option>
                      ))}
                    </select>
                  </label>
                  {noQty && (
                    <div className="grid grid-cols-2 gap-3">
                      <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                        {x.qty}
                        <input id="t7-qty" name="quantity" required inputMode="decimal" dir="ltr" className="ui-input num" />
                      </label>
                      <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                        {x.unit}
                        <select id="t7-unit" name="unit" required className="ui-input">
                          {unitCodes.map((c) => (
                            <option key={c} value={c}>
                              {unitName(c)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  )}
                  <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                    {noQty ? x.unitPrice : `${x.unitPrice} (${unitName(need.unit)})`}
                    <input id="t7-price" name="unit_price" required inputMode="decimal" dir="ltr" className="ui-input num" />
                  </label>
                  <button type="submit" className={btnPrimary}>
                    {x.order}
                  </button>
                </form>
              </Card>

              {need.status === 'sent' && (
              <Card title={x.refuse}>
                <form action={tacheNeedRefuseAction} className="grid gap-3">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="need_id" value={need.id} />
                  <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                    {x.refuseReason}
                    <input name="note" required minLength={3} maxLength={400} className="ui-input" />
                  </label>
                  <button type="submit" className={btnDanger}>
                    {x.refuse}
                  </button>
                </form>
              </Card>
              )}
            </div>
          </div>
        )}
      </>
    )
  }

  // ── القائمة: اللي يستنّى الشراء فوق، ثمّ اللي يستنّى كميون، ثمّ اللي في الطريق والواصل
  const queue = await purchaseQueue(scope)
  const pending = queue.filter((n) => n.stage === 'pending').slice(0, 20)
  const bests = new Map(await Promise.all(pending.map(async (n) => [n.id, (await offersFor(n)).offers.find((o) => o.best) ?? null] as const)))

  return (
    <>
      <TaskHead code="T7" title={w.tasks.achats.label} lede={w.tasks.achats.desc} />
      <TacheFlash ok={sp.ok} err={sp.err} w={w} t={t} />
      {queue.length === 0 ? (
        <TaskEmpty id="t7-empty" icon="bricks" title={x.none} text={x.noneText} />
      ) : (
        <Card title={x.urgent}>
          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <table id="t7-queue" className="w-full min-w-[42rem] border-collapse">
              <thead>
                <tr>
                  <th className="ui-th">{x.colSite}</th>
                  <th className="ui-th">{x.colBest}</th>
                  <th className="ui-th">{x.colStatus}</th>
                  <th className="ui-th">{x.colAction}</th>
                </tr>
              </thead>
              <tbody>
                {queue.map((n) => {
                  const best = bests.get(n.id)
                  return (
                    <tr key={n.id} id={`n-${n.id}`}>
                      <td className="ui-td">
                        <span className="block font-display font-medium text-ink">
                          {what(n)} — <span className="num">{qty(n)}</span>
                        </span>
                        <span className="text-[11px] text-muted">
                          {n.site?.name} · <span className="num">{ltr(n.ref)}</span>
                        </span>
                        {n.needed_on && (
                          <span className={`block text-[11px] ${n.needed_on <= tunisToday() && n.stage === 'pending' ? 'font-bold text-bad' : 'text-muted'}`}>
                            {x.neededOn} {formatDate(n.needed_on)}
                          </span>
                        )}
                      </td>
                      <td className="ui-td">
                        {n.stage === 'pending' ? (
                          best ? (
                            <>
                              <span className="block text-xs font-semibold text-ink">{best.supplier}</span>
                              <Amount n={best.total} locale={locale} />
                            </>
                          ) : (
                            <span className="text-xs text-muted">—</span>
                          )
                        ) : (
                          <span className="text-xs text-ink">{n.supplier ?? '—'}</span>
                        )}
                      </td>
                      <td className="ui-td">
                        <span data-stage={n.stage}>
                          <Pill tone={NEED_STAGE_TONE[n.stage]}>{m5.stages[n.stage]}</Pill>
                        </span>
                        {n.transport && <span className="mt-1 block text-[11px] text-muted">{n.transport.carrier}</span>}
                      </td>
                      <td className="ui-td">
                        {n.stage === 'pending' ? (
                          <Link href={`${base}?besoin=${n.id}`} className={`${btnGold} ${btnSmall} whitespace-nowrap`}>
                            {x.compare}
                          </Link>
                        ) : n.stage === 'bought' ? (
                          <Link href={`${base}?besoin=${n.id}&ecran=camion`} className={`${btnPrimary} ${btnSmall} whitespace-nowrap`}>
                            {x.truck}
                          </Link>
                        ) : (
                          <span className={`${btnGhost} ${btnSmall} pointer-events-none opacity-60`}>{m5.stages[n.stage]}</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  )
}
