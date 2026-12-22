import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ProjectDocuments, RequestStatusPill } from '@/components/gestion'
import { PriceTag } from '@/components/price'
import { Btn, Empty, MoreItem, Notice, PageHead, Sheet, Table, btn, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { Banner, Field, Pill, btnDanger, btnGhost, btnPrimary, btnSmall, tdCls } from '@/components/ui'
import { importQuoteToDevisAction } from '@/lib/actions/estimates'
import { byOffice, lineMaterial } from '@/lib/need-lines'
import {
  addAlternativeSupplierAction,
  addRequestItemAction,
  createOrderAction,
  decideRequestAction,
  deleteRequestItemAction,
  moveRequestAction,
  replyRfqMessageAction,
  setRequestSuppliersAction,
} from '@/lib/actions/purchases'
import { requireStaff } from '@/lib/auth'
import { getLots } from '@/lib/estimates'
import { formatDate, formatMoney, formatNumber, formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getBudgetRows, getProjectDocuments, priceRequestItems } from '@/lib/gestion'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getAllUnits, getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import { getRfqResponsesForAdmin } from '@/lib/admin-rfq-queries'
import { quoteTotal, type RfqResponseKind } from '@/lib/supplier-rfq'
import KeepFold from '@/components/admin/kit/KeepFold'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).purchases.title }
}

type Quote = {
  id: string
  ref: string
  supplier_id: string
  status: string
  delivery_days: number | null
  valid_until: string | null
  payment_terms: string | null
  note: string | null
  submitted_at: string
  devis_version_id?: string | null
  /** الشراءات 3ب-2: اللي سجّل العرض (موش حساب الشركة = عمّرو المكتب) */
  submitted_by: string | null
  supplier_quote_items: { request_item_id: string; unit_price: number }[]
}

type Item = {
  id: string
  /** فارغ = سطر مكتوب باليد من طلب الشيف (11/12/2026): اسمو في `label` */
  material_id: string | null
  label: string | null
  unit_code: string
  quantity: number
  note: string | null
  materials: { ref: string; name_ar: string; name_fr: string } | null
}

type Offer = {
  id: string
  material_id: string
  supplier_id: string
  governorate_code: string | null
  unit_code: string
  amount: number
  tax_mode: string
  transport_included: boolean
  transport_cost: number | null
  suppliers: { company_name: string; payment_terms: string | null; status: string } | null
}

/**
 * مطلب شراء (§8.1) ودورته (§8.2): الموادّ والكمّيات، فحص الميزانية، مقارنة
 * العروض، المصادقة، ثمّ الطلبية. المسودّة وحدها تُعدَّل.
 */
export default async function PurchaseRequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  // السرعة (25/11/2026): كلّ ما يلزمو المعرّف برك يتقرا مع المطلب، والباقي (اللي يلزمو المطلب ولّا أسطرو) في
  // رحلة ثانية — كانت أربعة رحلات متتابعة. (11/12/2026): واللي ما يستحقّش الجلسة يبدا معاها، موش بعدها — الأبواب
  // هي هي وبنفس الترتيب (الجلسة، ثمّ المعرّف)، والقراية اللي تبدات قبل الباب ما تبان كان بعدو
  const valid = isUuid(id)
  const firstRead = valid
    ? Promise.all([
        sb()
          .from('purchase_requests')
          .select(
            '*, projects(id, ref, name, governorate_code), creator:users!purchase_requests_created_by_fkey(full_name), decider:users!purchase_requests_decided_by_fkey(full_name)'
          )
          .eq('id', id)
          .maybeSingle(),
        sb().from('purchase_request_items').select('id, material_id, label, unit_code, quantity, note, materials(ref, name_ar, name_fr)').eq('request_id', id).order('created_at'),
        sb().from('purchase_request_suppliers').select('supplier_id').eq('request_id', id),
        sb().from('suppliers').select('id, ref, company_name, user_id').eq('status', 'active').eq('is_house', false).order('company_name'),
        getLots(),
        getAllUnits(),
        getGovernorates(),
        sb().from('purchase_orders').select('id, ref, status').eq('request_id', id).maybeSingle(),
        getProjectDocuments({ request_id: id }),
        getRfqResponsesForAdmin(id),
      ])
    : null
  firstRead?.catch(() => {})
  const session = await requireStaff(locale, 'purchases.read')
  const has = (p: string) => session.permissions.has(p)
  if (!valid || !firstRead) notFound()
  const here = `/${locale}/admin/achats/${id}`

  // ── عروض المستشارين على هذا المطلب (من فضائهم): بالأداء وشاملة التسليم — تتقرا مع الرحلة الثانية، موش قبلها
  const quotesRead = has('prices.read')
    ? sb()
        .from('supplier_quotes')
        .select('id, ref, supplier_id, status, delivery_days, valid_until, payment_terms, note, submitted_at, devis_version_id, submitted_by, supplier_quote_items(request_item_id, unit_price)')
        .eq('request_id', id)
    : Promise.resolve({ data: [] })
  const [{ data: request }, { data: itemData }, { data: consultedData }, { data: supplierData }, lots, units, governorates, { data: orderData }, docs, rfqResponses] = await firstRead
  if (!request) notFound()
  const project = request.projects as unknown as { id: string; ref: string; name: string; governorate_code: string }
  const status = request.status as string
  const canManage = has('purchases.request')
  const editable = canManage && status === 'draft'
  const items = ((itemData ?? []) as unknown as Item[]).map((i) => ({ ...i, quantity: Number(i.quantity), materials: lineMaterial(i.materials, i.label) }))
  const consulted = new Set(((consultedData ?? []) as { supplier_id: string }[]).map((c) => c.supplier_id))
  const suppliers = (supplierData ?? []) as { id: string; ref: string; company_name: string; user_id: string | null }[]
  const order = orderData as { id: string; ref: string; status: string } | null

  // ── فحص الميزانية: كلفة المطلب بالمرجعي، مقابل ما بقي في اللوط
  const [{ data: catalogueData }, pricing, budgetRows, { data: offerData }, { data: openDevisData }, { data: quoteData }] = await Promise.all([
    editable
      ? sb().from('materials').select('ref, name_ar, name_fr').eq('status', 'validated').order('name_fr').limit(3000)
      : Promise.resolve({ data: [] }),
    priceRequestItems(items, project.governorate_code),
    has('budgets.read') ? getBudgetRows(project.id) : Promise.resolve([]),
    items.some((i) => i.material_id)
      ? sb()
          .from('material_prices')
          .select('id, material_id, supplier_id, governorate_code, unit_code, amount, tax_mode, transport_included, transport_cost, suppliers(company_name, payment_terms, status)')
          .in(
            'material_id',
            items.flatMap((i) => (i.material_id ? [i.material_id] : []))
          )
          .eq('price_type', 'fournisseur')
          .eq('status', 'validated')
          .order('amount')
      : Promise.resolve({ data: [] }),
    has('estimates.prepare')
      ? sb()
          .from('estimate_version_overview')
          .select('id, ref, version_no, title, status')
          .eq('project_id', project.id)
          .in('status', ['draft', 'in_preparation'])
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] }),
    quotesRead,
  ])
  const openDevisVersions = (openDevisData ?? []) as { id: string; ref: string; version_no: number; title: string; status: string }[]
  const offers = (offerData ?? []) as unknown as Offer[]
  const catalogue = (catalogueData ?? []) as { ref: string; name_ar: string; name_fr: string }[]
  const quotes = (quoteData ?? []) as unknown as Quote[]
  const quoteRows = suppliers
    .filter((s) => consulted.has(s.id))
    .map((s) => {
      const quote = quotes.find((q) => q.supplier_id === s.id) ?? null
      const prices = new Map((quote?.supplier_quote_items ?? []).map((l) => [l.request_item_id, Number(l.unit_price)]))
      return { supplier: s, quote, ...quoteTotal(items, prices) }
    })
  // بعد الإرسال: الرقم المحفوظ يومها هو ما فُحص به
  const estimated = status === 'draft' || request.estimated_amount === null ? pricing.amount : Number(request.estimated_amount)
  const lotId = request.work_category_id as string | null
  const budget = budgetRows.find((r) => r.work_category_id === lotId && r.budget_id !== null)

  const unitName = (code: string) => {
    const u = units.find((x) => x.code === code)
    return u ? nameOf(locale, u) : code
  }
  const govName = (code: string | null) => (code ? nameOf(locale, governorates.find((g) => g.code === code)) : t.common.national)

  const Move = ({ to, label, cls }: { to: string; label: string; cls: string }) => (
    <form action={moveRequestAction}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="request_id" value={id} />
      <input type="hidden" name="to" value={to} />
      <button type="submit" className={cls}>
        {label}
      </button>
    </form>
  )

  const NEW_ITEM_SHEET = 'request-new-item'
  const DECIDE_SHEET = 'request-decide'
  const ORDER_SHEET = 'request-order'
  const canDecide = status === 'submitted' && has('purchases.validate')
  const canOrder = status === 'validated' && has('purchases.order') && !order
  const canCancel = canManage && (status === 'draft' || status === 'validated')
  // an error comes back to the page its form was on: the sheet of this state opens again over it
  const closeHref = sp.err ? here : undefined

  const itemCols: Col[] = [
    { key: 'material', label: t.estimates.material, phone: 'title' },
    { key: 'quantity', label: t.estimates.quantity, phone: 'meta', num: true },
    { key: 'price', label: t.materials.referencePrice, phone: 'meta' },
    { key: 'amount', label: t.estimates.amount, phone: 'meta', num: true },
  ]
  const itemRows = items.map((i) => {
    const price = pricing.byItem.get(i.id)
    return {
      key: i.id,
      tone: price ? undefined : ('warn' as const),
      cells: {
        material: (
          <>
            <span className="font-semibold">{nameOf(locale, i.materials)}</span>
            {i.material_id ? <span className="ms-2 text-xs text-faint">{ltr(i.materials.ref)}</span> : <span className="ms-2 text-xs text-faint">{t.chantier.needs.handTyped}</span>}
            {i.note && <span className="block text-xs text-muted">{i.note}</span>}
          </>
        ),
        quantity: (
          <>
            {formatQuantity(i.quantity)} {unitName(i.unit_code)}
          </>
        ),
        price: price ? (
          <>
            <span className="num">{formatMoney(price.price, locale)}</span> <Pill tone={price.origin === 'reference' ? 'gold' : 'gray'}>{(t.estimates.origin as Record<string, string>)[price.origin]}</Pill>
            <AmountWords amount={price.price} locale={locale} />
          </>
        ) : (
          <Pill tone="amber">{t.materials.noReference}</Pill>
        ),
        amount: price ? (
          <>
            <span className="font-semibold">{formatMoney(price.amount, locale)}</span>
            <AmountWords amount={price.amount} locale={locale} />
          </>
        ) : (
          '—'
        ),
      },
      actions: editable ? (
        <form action={deleteRequestItemAction}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="request_id" value={id} />
          <input type="hidden" name="row_id" value={i.id} />
          <button type="submit" className={`${btnDanger} ${btnSmall}`}>
            {t.common.remove}
          </button>
        </form>
      ) : undefined,
    }
  })

  // ── 2. فحص الميزانية: one line of state, on the strip of its numbers
  const budgetState = !has('budgets.read')
    ? null
    : !budget
      ? { tone: 'warn', text: t.purchases.budgetNone }
      : status === 'ordered' || status === 'cancelled' || status === 'refused'
        ? null
        : estimated > budget.status.remaining
          ? { tone: 'bad', text: t.purchases.budgetOver }
          : { tone: 'ok', text: t.purchases.budgetOk }

  return (
    <>
      {/* compact (owner 08/12/2026, «admin compact»): the request's state and its next step on the title row; the budget
          check in one strip; the materials in their own box; suppliers, quotes, catalogue prices and documents folded behind
          one line with their count; «add a material», the decision and «create the order» in a sheet */}
      <PageHead
        back={{ href: `/${locale}/admin/achats`, label: t.purchases.title }}
        title={`${t.purchases.request} ${ltr(request.ref)}`}
        sub={
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <RequestStatusPill status={status} t={t} />
            <span>{request.reason}</span>
          </span>
        }
        action={
          editable || canManage || canDecide || canOrder || order ? (
            <>
              {editable && (
                <Btn sheet={NEW_ITEM_SHEET} kind={items.length > 0 ? 'line' : 'gold'} size="sm">
                  + {t.estimates.addMaterial}
                </Btn>
              )}
              {editable && items.length > 0 && <Move to="submitted" label={t.purchases.submit} cls={btn('gold', 'sm')} />}
              {canManage && status === 'submitted' && <Move to="draft" label={t.purchases.withdraw} cls={btn('line', 'sm')} />}
              {canDecide && (
                <Btn sheet={DECIDE_SHEET} kind="gold" size="sm">
                  {t.purchases.validate}
                </Btn>
              )}
              {canOrder && (
                <Btn sheet={ORDER_SHEET} kind="gold" size="sm">
                  {t.purchases.createOrder}
                </Btn>
              )}
              {order && (
                <Link href={`/${locale}/admin/commandes/${order.id}`} className={btn('gold', 'sm')}>
                  {t.purchases.order} {ltr(order.ref)}
                </Link>
              )}
            </>
          ) : undefined
        }
        more={
          <>
            <MoreItem href={`/${locale}/admin/projets/${project.id}?tab=chantier#achats`} ai="house" label={project.name} />
            <MoreItem href={`/${locale}/admin/achats`} ai="wallet" label={t.purchases.title} />
            {canCancel ? (
              <MoreItem label={t.purchases.cancel}>
                <Move to="cancelled" label={t.purchases.cancel} cls={btnDanger} />
              </MoreItem>
            ) : null}
          </>
        }
        moreLabel={t.v4admin.more}
        closeLabel={t.v4admin.close}
        moreId="request-more"
      >
        <p id="request-meta" className="text-xs text-muted">
          <Link href={`/${locale}/admin/projets/${project.id}?tab=chantier#achats`} className="font-semibold text-brand underline-offset-4 hover:underline">
            {project.name}
          </Link>
          {' · '}
          {(request.creator as { full_name: string } | null)?.full_name ?? '—'} · {formatDate(request.created_at)}
          {request.needed_by && (
            <>
              {' · '}
              {t.purchases.neededBy}: {formatDate(request.needed_by)}
            </>
          )}
          {' · '}
          {t.purchases.lot}: {lotId ? nameOf(locale, lots.find((l) => l.id === lotId)) : t.budget.general}
        </p>
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      {request.decision_note && (
        <div className="mb-2">
          <Banner tone={status === 'refused' ? 'bad' : 'info'}>
            {t.estimates.decisionNote}: {request.decision_note}
            {request.decider ? ` — ${(request.decider as { full_name: string }).full_name}` : ''}
          </Banner>
        </div>
      )}

      {/* ── 2. فحص الميزانية ── */}
      <dl id="request-budget" className="aa-strip aa-strip--sums" aria-label={t.purchases.budgetCheck}>
        <div>
          <dt>{t.purchases.estimated}</dt>
          <dd className="num text-brand">{formatMoney(estimated, locale)}</dd>
          <dd>
            <AmountWords amount={estimated} locale={locale} />
          </dd>
          {pricing.unpriced > 0 && (
            <dd className="text-xs text-warn">
              {formatNumber(pricing.unpriced)} {t.purchases.unpriced}
            </dd>
          )}
        </div>
        {budget && (
          <div>
            <dt>{t.purchases.lotRemaining}</dt>
            <dd className={`num ${budget.status.remaining < 0 ? 'text-bad' : ''}`}>{formatMoney(budget.status.remaining, locale)}</dd>
            <dd>
              <AmountWords amount={budget.status.remaining} locale={locale} />
            </dd>
          </div>
        )}
        {budgetState && (
          <div data-tone={budgetState.tone} role="status">
            <dt>{t.purchases.budgetCheck}</dt>
            <dd className="aa-strip-say">{budgetState.text}</dd>
          </div>
        )}
      </dl>

      {/* ── 1. الموادّ المطلوبة ── */}
      <section id="request-items" className="mt-3">
        <h2 className="aa-h2">
          {t.purchases.items} (<span className="num">{formatNumber(items.length)}</span>)
        </h2>
        {items.length === 0 ? (
          <Empty ai="bricks" title={t.purchases.noItems} />
        ) : (
          <Fit className="ak-fit--card ak-fit--duo" label={t.purchases.items}>
            <Table cols={itemCols} rows={itemRows} caption={t.purchases.items} actionsLabel={t.common.remove} />
          </Fit>
        )}
      </section>

      <div className="ak-folds aa-folds">
        {/* ── المزوّدون المستشارون ── */}
        <details id="request-suppliers" className="ak-fold">
          <summary>
            {t.purchases.suppliers} (<span className="num">{formatNumber(consulted.size)}</span>)
          </summary>
          <div>
            <p className="mb-2 text-xs leading-5 text-muted">{t.purchases.suppliersHint}</p>
            {editable ? (
              <form action={setRequestSuppliersAction} className="grid gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="request_id" value={id} />
                <div className="grid max-h-[40dvh] gap-x-4 gap-y-1.5 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
                  {suppliers.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" name="suppliers" value={s.id} defaultChecked={consulted.has(s.id)} className="size-4 accent-[#12313c]" />
                      {s.company_name}
                    </label>
                  ))}
                </div>
                <div>
                  <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                    {t.common.save}
                  </button>
                </div>
              </form>
            ) : consulted.size === 0 ? (
              <p className="text-sm text-faint">{t.purchases.noSuppliers}</p>
            ) : (
              <div className="grid gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {suppliers
                    .filter((s) => consulted.has(s.id))
                    .map((s) => {
                      const st = rfqResponses.get(s.id)
                      const rk: RfqResponseKind = st?.response_kind ?? 'pending'
                      const tone = rk === 'quote' ? 'green' : rk === 'alternative' ? 'gold' : rk === 'details' ? 'blue' : rk === 'declined' ? 'red' : 'gray'
                      return (
                        <Pill key={s.id} tone={tone}>
                          {s.company_name} · {t.nav.rfqResponses[rk]}
                        </Pill>
                      )
                    })}
                </div>
                {(status === 'submitted' || status === 'validated') && has('purchases.request') && (
                  <form action={addAlternativeSupplierAction} className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="request_id" value={id} />
                    <Field label={t.nav.rfqRouteAlternative} hint={t.nav.rfqRouteHint}>
                      <select name="supplier_id" required defaultValue="" className="ui-input min-w-56">
                        <option value="" disabled>
                          —
                        </option>
                        {suppliers
                          .filter((s) => !consulted.has(s.id))
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.company_name} ({s.ref})
                            </option>
                          ))}
                      </select>
                    </Field>
                    <button type="submit" className={`${btnGhost} ${btnSmall} min-h-10`}>
                      {t.nav.rfqRouteSubmit}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </details>

        {/* ── 3. عروض المستشارين على هذا المطلب (§4.3: لا اختيار آلي) ── */}
        {status !== 'draft' && quoteRows.length > 0 && has('prices.read') && (
          <details id="request-quotes" className="ak-fold" open={sp.ok === 'rfq_routed'}>
            <summary>
              {t.purchases.quotes} (<span className="num">{formatNumber(quoteRows.filter((r) => r.quote).length)}</span> / <span className="num">{formatNumber(quoteRows.length)}</span>)
            </summary>
            <div>
              <p className="mb-2 text-xs leading-5 text-muted">
                {t.purchases.quotesHint} {t.purchases.quoteUsed}
              </p>
              <div id="quotes" className="table-wrap max-h-[50dvh] scroll-mt-4 overflow-y-auto">
                <table>
                  <thead>
                    <tr>
                      <th className="ui-th">{t.purchases.supplier}</th>
                      <th className="ui-th">{t.portal.quoteTotal}</th>
                      <th className="ui-th">{t.purchases.coverage}</th>
                      <th className="ui-th">{t.purchases.quoteDelivery}</th>
                      <th className="ui-th">{t.portal.validUntil}</th>
                      <th className="ui-th">{t.suppliers.paymentTerms}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quoteRows.map(({ supplier, quote, total, covered }) => {
                      const st = rfqResponses.get(supplier.id)
                      const rk: RfqResponseKind = st?.response_kind ?? (quote ? 'quote' : 'pending')
                      const rkTone = rk === 'quote' ? 'green' : rk === 'alternative' ? 'gold' : rk === 'details' ? 'blue' : rk === 'declined' ? 'red' : 'gray'
                      return (
                        <tr key={supplier.id}>
                          <td className="ui-td">
                            <span className="font-semibold">{supplier.company_name}</span>
                            {quote && <span className="ms-2 text-xs text-faint">{ltr(quote.ref)}</span>}
                            <span className="ms-2">
                              <Pill tone={rkTone}>{t.nav.rfqResponses[rk]}</Pill>
                            </span>
                            {quote && byOffice(quote.submitted_by, supplier.user_id) && (
                              <span className="ms-2">
                                <Pill tone="blue">{t.chantier.needs.office.byOffice}</Pill>
                              </span>
                            )}
                            {st?.supply_mode && <span className="ms-2 text-xs text-muted">· {t.nav.rfqModes[st.supply_mode]}</span>}
                            {quote?.status === 'accepted' && (
                              <span className="ms-2">
                                <Pill tone="green">{t.portal.quoteStatus.accepted}</Pill>
                              </span>
                            )}
                            {quote?.devis_version_id && (
                              <span className="ms-2">
                                <Link href={`/${locale}/admin/devis/${quote.devis_version_id}`} className="inline-block">
                                  <Pill tone="green">{t.nav.importQuoteDone}</Pill>
                                </Link>
                              </span>
                            )}
                            {quote && !quote.devis_version_id && has('estimates.prepare') && (
                              openDevisVersions.length > 0 ? (
                                <form action={importQuoteToDevisAction} className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg border border-[#f2d77e] bg-gold-soft/30 p-2">
                                  <input type="hidden" name="locale" value={locale} />
                                  <input type="hidden" name="request_id" value={id} />
                                  <input type="hidden" name="quote_id" value={quote.id} />
                                  <select name="version_id" aria-label={t.nav.importQuoteVersion} defaultValue={openDevisVersions[0].id} className="ui-input text-xs">
                                    {openDevisVersions.map((v) => (
                                      <option key={v.id} value={v.id}>
                                        {v.ref} v{v.version_no}
                                      </option>
                                    ))}
                                  </select>
                                  <select name="work_category_id" aria-label={t.nav.importQuoteLot} defaultValue={lotId ?? lots[0]?.id ?? ''} className="ui-input text-xs">
                                    {lots.map((l) => (
                                      <option key={l.id} value={l.id}>
                                        {nameOf(locale, l)}
                                      </option>
                                    ))}
                                  </select>
                                  <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
                                    {t.nav.importQuoteCta}
                                  </button>
                                </form>
                              ) : (
                                <span className="mt-1 block text-xs text-muted">{t.nav.importQuoteNoOpenDevis}</span>
                              )
                            )}
                            {st?.alternatives && st.alternatives.length > 0 && (
                              <ul className="mt-1 grid gap-0.5 text-xs font-semibold text-gold">
                                {st.alternatives.map((a) => (
                                  <li key={a.request_item_id}>↺ {a.alternative_text}</li>
                                ))}
                              </ul>
                            )}
                            {quote?.note && <span className="mt-0.5 block text-xs text-muted">{quote.note}</span>}
                            {!quote && st?.response_note && <span className="mt-0.5 block text-xs text-ink-soft">{st.response_note}</span>}
                            {st && st.messages.length > 0 && (
                              <div className="mt-2 grid gap-1.5 rounded-lg border border-line bg-surface-2 p-2">
                                {st.messages.map((m) => (
                                  <p key={m.id} className="text-xs text-ink">
                                    <span className="font-bold text-muted">{m.sender_kind === 'team' ? t.nav.rfqTeamReply : supplier.company_name}: </span>
                                    {m.body}
                                  </p>
                                ))}
                                {has('purchases.request') && (status === 'submitted' || status === 'validated') && (
                                  <form action={replyRfqMessageAction} className="mt-1 flex gap-1.5">
                                    <input type="hidden" name="locale" value={locale} />
                                    <input type="hidden" name="request_id" value={id} />
                                    <input type="hidden" name="supplier_id" value={supplier.id} />
                                    <input name="body" required minLength={2} maxLength={1000} placeholder={t.nav.rfqReplyPlaceholder} className="ui-input text-xs" />
                                    <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
                                      {t.nav.rfqSendReply}
                                    </button>
                                  </form>
                                )}
                              </div>
                            )}
                          </td>
                          {quote ? (
                            <>
                              <td className={`${tdCls} num font-bold text-brand`}>
                                {formatMoney(total, locale)}
                                <AmountWords amount={total} locale={locale} />
                              </td>
                              <td className={`${tdCls} num ${covered < items.length ? 'font-semibold text-warn' : ''}`}>{ltr(`${covered} / ${items.length}`)}</td>
                              <td className={`${tdCls} whitespace-nowrap`}>
                                {quote.delivery_days !== null ? (
                                  <>
                                    <span className="num">{formatNumber(quote.delivery_days)}</span> {t.purchases.days}
                                  </>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td className={`${tdCls} text-muted`}>{formatDate(quote.valid_until)}</td>
                              <td className={`${tdCls} text-muted`}>{quote.payment_terms ?? '—'}</td>
                            </>
                          ) : (
                            <td colSpan={5} className={`${tdCls} text-faint`}>
                              {rk === 'declined' ? t.nav.rfqResponses.declined : rk === 'details' ? t.nav.rfqResponses.details : t.purchases.noQuote}
                            </td>
                          )}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        )}

        {/* ── 3 مكرّر. أسعار الكاتالوج المصادَق عليها، مادّةً مادّة ── */}
        {items.length > 0 && has('prices.read') && (
          <details id="request-offers" className="ak-fold">
            <summary>
              {t.purchases.offers} (<span className="num">{formatNumber(offers.length)}</span>)
            </summary>
            <div>
              <p className="mb-2 text-xs leading-5 text-muted">{t.purchases.offersHint}</p>
              <div className="grid max-h-[50dvh] min-w-0 gap-4 overflow-y-auto">
                {items.map((i) => {
                  const mine = i.material_id ? offers.filter((o) => o.material_id === i.material_id) : []
                  return (
                    <div key={i.id} className="min-w-0">
                      <p className="mb-1 text-sm font-bold text-brand">{nameOf(locale, i.materials)}</p>
                      {mine.length === 0 ? (
                        <p className="text-sm text-faint">{t.purchases.noOffers}</p>
                      ) : (
                        <div className="table-wrap">
                          <table>
                            <thead>
                              <tr>
                                <th className="ui-th">{t.purchases.supplier}</th>
                                <th className="ui-th">{t.prices.amount}</th>
                                <th className="ui-th">{t.prices.zone}</th>
                                <th className="ui-th">{t.prices.transport}</th>
                                <th className="ui-th">{t.suppliers.paymentTerms}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {mine.map((o) => (
                                <tr key={o.id}>
                                  <td className="ui-td">
                                    {o.suppliers?.company_name ?? '—'}
                                    {consulted.has(o.supplier_id) && (
                                      <span className="ms-2">
                                        <Pill tone="blue">{t.purchases.consulted}</Pill>
                                      </span>
                                    )}
                                  </td>
                                  <td className="ui-td">
                                    <PriceTag amount={Number(o.amount)} unit={o.unit_code} tax={o.tax_mode} locale={locale} units={units} />
                                  </td>
                                  <td className={`${tdCls} text-muted`}>{govName(o.governorate_code)}</td>
                                  <td className={`${tdCls} text-muted`}>
                                    {o.transport_included
                                      ? t.prices.transportIncluded
                                      : o.transport_cost !== null
                                        ? `${t.prices.transportCost}: ${formatMoney(Number(o.transport_cost), locale)}`
                                        : t.prices.transportExtra}
                                  </td>
                                  <td className={`${tdCls} text-muted`}>{o.suppliers?.payment_terms ?? '—'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </details>
        )}

        <details id="request-documents" className="ak-fold">
          <summary>
            {t.purchases.documents} (<span className="num">{formatNumber(docs.length)}</span>)
          </summary>
          <div>
            <p className="mb-2 text-xs leading-5 text-muted">{t.purchases.documentsHint}</p>
            <ProjectDocuments
              docs={docs}
              locale={locale}
              t={t}
              canAdd={status !== 'cancelled'}
              projectId={project.id}
              back={here}
              link={{ request_id: id }}
              kinds={['devis_fournisseur', 'autre']}
            />
          </div>
        </details>
      </div>

      {/* ── 1 مكرّر. مادّة جديدة (المسودّة وحدها) ── */}
      {editable && (
        <Sheet id={NEW_ITEM_SHEET} title={t.estimates.addMaterial} kicker={ltr(request.ref)} defaultOpen={!!sp.err} closeHref={closeHref} closeLabel={t.v4admin.close} notice={<Notice err={sp.err} t={t} />}>
          <datalist id="catalogue">
            {catalogue.map((m) => (
              <option key={m.ref} value={`${m.ref} — ${nameOf(locale, m)}`} />
            ))}
          </datalist>
          <form action={addRequestItemAction} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="request_id" value={id} />
            <div className="sm:col-span-2">
              <Field label={t.estimates.material}>
                <input id="ri-pick" name="material_pick" list="catalogue" required autoComplete="off" placeholder={t.estimates.materialPick} className="ui-input" />
              </Field>
            </div>
            <Field label={t.estimates.quantity}>
              <input id="ri-quantity" name="quantity" inputMode="decimal" dir="ltr" required className="ui-input" />
            </Field>
            <Field label={t.estimates.unit}>
              <select id="ri-unit" name="unit" defaultValue="" className="ui-input">
                <option value="">{t.estimates.materialUnit}</option>
                {units
                  .filter((u) => u.is_active)
                  .map((u) => (
                    <option key={u.code} value={u.code}>
                      {nameOf(locale, u)}
                    </option>
                  ))}
              </select>
            </Field>
            <div className="sm:col-span-2">
              <button type="submit" className={btnPrimary}>
                {t.estimates.addMaterial}
              </button>
            </div>
          </form>
        </Sheet>
      )}

      {/* ── 4. المصادقة ── */}
      {status === 'submitted' && has('purchases.validate') && (
        <Sheet id={DECIDE_SHEET} title={t.purchases.validate} kicker={ltr(request.ref)} defaultOpen={!!sp.err} closeHref={closeHref} closeLabel={t.v4admin.close} notice={<Notice err={sp.err} t={t} />}>
          <form action={decideRequestAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="request_id" value={id} />
            <Field label={t.estimates.decisionNote} hint={t.prices.decisionNoteHint}>
              <input id="decide-note" name="note" maxLength={500} className="ui-input" />
            </Field>
            <div className="flex flex-wrap gap-2">
              <button type="submit" name="decision" value="validate" className={btnPrimary}>
                {t.purchases.validate}
              </button>
              <button type="submit" name="decision" value="refuse" className={btnDanger}>
                {t.purchases.refuse}
              </button>
            </div>
          </form>
        </Sheet>
      )}

      {/* ── 5. الطلبية ── */}
      {status === 'validated' && has('purchases.order') && !order && (
        <Sheet id={ORDER_SHEET} title={t.purchases.createOrder} kicker={ltr(request.ref)} defaultOpen={!!sp.err} closeHref={closeHref} closeLabel={t.v4admin.close} notice={<Notice err={sp.err} t={t} />}>
          <p className="mb-3 text-xs leading-5 text-muted">{t.purchases.createOrderHint}</p>
          <form action={createOrderAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="request_id" value={id} />
            <Field label={t.purchases.supplier}>
              <select id="order-supplier" name="supplier_id" required defaultValue="" className="ui-input">
                <option value="" disabled>
                  —
                </option>
                {[...suppliers]
                  .sort((a, b) => Number(consulted.has(b.id)) - Number(consulted.has(a.id)))
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.company_name}
                      {consulted.has(s.id) ? ` — ${t.purchases.consulted}` : ''}
                    </option>
                  ))}
              </select>
            </Field>
            <div>
              <button type="submit" className={btnPrimary}>
                {t.purchases.createOrder}
              </button>
            </div>
          </form>
        </Sheet>
      )}
    </>
  )
}
