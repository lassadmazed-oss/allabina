import Link from 'next/link'
import { notFound } from 'next/navigation'
import { FamilyReferences, ReferenceOf, type ReferenceRow } from '@/components/MaterialFamily'
import MaterialForm from '@/components/MaterialForm'
import {
  MaterialConversions,
  MaterialDocuments,
  MaterialPhotos,
  MaterialSpecs,
  MaterialSuppliers,
  type ConversionRow,
  type Doc,
  type Photo,
  type Seller,
  type Spec,
} from '@/components/MaterialSections'
import { PriceCardLine, PriceFields, PriceStatePill, PriceStatusPill, PriceTag, PriceTypePill } from '@/components/price'
import { Card, Empty, Field, Pill, btnDanger, btnGhost, btnGold, btnPrimary, btnSmall, tdCls, type Tone } from '@/components/ui'
import { Btn, MoreItem, Notice, PageHead, Sheet, btn } from '@/components/admin/kit'
import { setMaterialStatusAction } from '@/lib/actions/catalog'
import { decidePriceAction, recordIndicativeAction, setReferenceAction } from '@/lib/actions/prices'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { gapToReference, isDecidable, priceRowState } from '@/lib/prices'
import { getAllUnits, getCategories, getConversions, getGovernorates, getPriceSources, getUnits, unitsFor } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import KeepFold from '@/components/admin/kit/KeepFold'

// عنوان القسم، لا اسم المادّة: العنوان يُحسب قبل فحص الصلاحية
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).materials.title }
}

const STATUS_TONE: Record<string, Tone> = { pending: 'amber', validated: 'green', refused: 'red', archived: 'gray' }

type Named = { name_ar: string; name_fr: string }

type PriceRow = {
  id: string
  price_type: string
  supplier_id: string | null
  governorate_code: string | null
  unit_code: string
  amount: number
  amount_min: number | null
  amount_max: number | null
  tax_mode: string
  transport_included: boolean
  transport_cost: number | null
  valid_to: string | null
  status: string
  is_reference: boolean
  /** بطاقة السوم (المرحلة 2) */
  pack_quantity: number | null
  pack_unit: string | null
  min_quantity: number | null
  installation_included: boolean
  note: string | null
  proposed_at: string
  decided_at: string | null
  decision_note: string | null
  suppliers: { company_name: string; ref: string; payment_terms: string | null } | null
  price_sources: Named | null
  decider: { full_name: string } | null
}

export default async function MaterialPage({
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
  // speed (11/12/2026): the card's reads that need no rights start with the session check (a refused session drops
  // them); the ones that depend on the viewer's rights (sellers, prices, the references' price columns) start right
  // after it, all together with the family reads. Same reads, same rights, as before.
  const valid = isUuid(id)
  const materialRead = valid
    ? started(
        Promise.resolve(
          sb()
            .from('materials')
            .select('*, proposer:suppliers!materials_proposed_by_supplier_fkey(company_name, ref)')
            .eq('id', id)
            .maybeSingle(),
        ),
      )
    : null
  const cardRead = valid ? started(cardReads(id)) : null
  // العائلات والمراجع (26/11/2026): العائلة (المرجع وعائلتو) كي توصل المادّة
  const parentRead = materialRead
    ? started(
        materialRead.then(async ({ data: m }): Promise<{ data: unknown }> =>
          m?.parent_id ? await sb().from('materials').select('id, ref, name_ar, name_fr').eq('id', m.parent_id).maybeSingle() : { data: null },
        ),
      )
    : null
  const session = await requireStaff(locale, 'catalog.read')
  const has = (p: string) => session.permissions.has(p)
  if (!isUuid(id) || !materialRead || !cardRead || !parentRead) notFound()

  const base = `/${locale}/admin/materiaux`
  const here = `${base}/${id}`

  const sellerRead = started(
    Promise.resolve(
      has('suppliers.read')
        ? sb()
            .from('supplier_products')
            .select('supplier_id, availability, lead_time_days, suppliers(company_name, ref, status, governorate_code)')
            .eq('material_id', id)
            .eq('is_active', true)
        : { data: [] },
    ),
  )
  // الأسوام ما تتقراش أصلاً لمن ما عندوش «prices.read» (26/11/2026: check-access لقى «TTC» في بطاقة العون
  // التجاري — الأسوام كانت توصل في معطيات الصفحة ولو ما تبانش)
  const canPrices = has('prices.read')
  type Read = { data: unknown }
  const pricesRead = started<readonly [Read, Read, Read]>(
    canPrices
      ? Promise.all([
          sb()
            .from('material_prices')
            .select(
              'id, price_type, supplier_id, governorate_code, unit_code, amount, amount_min, amount_max, tax_mode, transport_included, transport_cost, valid_to, status, is_reference, pack_quantity, pack_unit, min_quantity, installation_included, note, proposed_at, decided_at, decision_note, suppliers(company_name, ref, payment_terms), price_sources(name_ar, name_fr), decider:users!material_prices_decided_by_fkey(full_name)'
            )
            .eq('material_id', id)
            .order('proposed_at', { ascending: false })
            .limit(300),
          sb().from('supplier_products').select('supplier_id, availability, lead_time_days').eq('material_id', id),
          // حالة السوم للمادّة (المرحلة 2): من القاعدة، بنفس القاعدة اللي تحسبها للقائمة
          sb().from('material_overview').select('price_state').eq('id', id).maybeSingle(),
        ])
      : Promise.resolve([{ data: [] }, { data: [] }, { data: null }]),
  )
  // the family's references, straight from the overview by parent (before: the children's ids, then the overview by
  // those ids — the same rows: same parent, same «not refused», same order by ref)
  const referenceRead = started(
    materialRead.then(async ({ data: m }): Promise<{ data: unknown }> =>
      m?.is_family === true
        ? await sb()
            .from('material_overview')
            .select(
              canPrices
                ? 'id, ref, name_ar, name_fr, unit_code, status, reference_amount, reference_unit, reference_tax, indicative_amount, indicative_unit, indicative_tax, price_state'
                : 'id, ref, name_ar, name_fr, unit_code, status'
            )
            .eq('parent_id', id)
            .neq('status', 'refused')
            .order('ref')
        : { data: [] },
    ),
  )

  const [
    { data: material },
    [categories, units, allUnits, governorates, sources, conversions, { data: photoData }, { data: specData }, { data: documentData }, { data: conversionData }],
    { data: sellerData },
  ] = await Promise.all([materialRead, cardRead, sellerRead])
  if (!material) notFound()
  const isFamily = material.is_family === true
  const [{ data: parentData }, { data: referenceData }, [{ data: priceData }, { data: productData }, { data: stateData }]] = await Promise.all([parentRead, referenceRead, pricesRead])
  const familyReferences = ((referenceData ?? []) as unknown as Partial<ReferenceRow>[]).map((r) => ({
    reference_amount: null,
    reference_unit: null,
    reference_tax: null,
    indicative_amount: null,
    indicative_unit: null,
    indicative_tax: null,
    price_state: 'manquant',
    ...r,
  })) as ReferenceRow[]
  const parent = parentData as { id: string; ref: string; name_ar: string; name_fr: string } | null
  // بطاقة المادّة مفصّلة (25/11/2026): من يعدّل البطاقة ليس من يصادق عليها، ولا من يكتب معاملات التحويل
  const canManage = has('catalog.materials')
  const canValidate = has('catalog.validate')
  const photos = (photoData ?? []) as Photo[]
  const specs = (specData ?? []) as Spec[]
  const documents = (documentData ?? []) as unknown as Doc[]
  const ownConversions = (conversionData ?? []) as unknown as ConversionRow[]
  const sellers = (sellerData ?? []) as unknown as Seller[]
  // نماذج الأسعار تعرض الوحدات الجائزة لهذه المادّة وحدها
  const priceUnits = unitsFor(units, material.unit_code, conversions, material.id)

  const priceState = (stateData as { price_state: string } | null)?.price_state ?? 'manquant'
  const today = new Date().toISOString().slice(0, 10)

  const prices = (priceData ?? []) as unknown as PriceRow[]
  const products = new Map(
    ((productData ?? []) as { supplier_id: string; availability: string; lead_time_days: number | null }[]).map((p) => [
      p.supplier_id,
      p,
    ])
  )
  const govName = (code: string | null) =>
    code ? nameOf(locale, governorates.find((g) => g.code === code)) : t.common.national

  const references = prices.filter((p) => p.is_reference)
  const nationalRef = references.find((p) => p.governorate_code === null) ?? null
  const indicatives = prices.filter((p) => p.price_type === 'indicatif' && p.status === 'validated')
  const offers = prices.filter((p) => p.price_type === 'fournisseur' && (p.status === 'pending' || p.status === 'validated'))
  const refFor = (gov: string | null) => references.find((p) => p.governorate_code === gov) ?? nationalRef

  const status = material.status as string
  const proposer = material.proposer as { company_name: string; ref: string } | null

  // compact (owner 08/12/2026, «admin compact»): the decision (or «set the reference») on the title row, archiving behind
  // «⋯»; the price state, the reference and the indicative price in one strip; every part of the card folded behind one
  // line with its count, two a row on a phone; «record an indicative price», «set the reference» and «refuse» in a sheet
  const name = nameOf(locale, material)
  const INDICATIVE_SHEET = 'material-indicative'
  const REFERENCE_SHEET = 'material-reference'
  const REFUSE_SHEET = 'material-refuse'
  const closeHref = sp.err ? here : undefined
  const canRecordIndicative = canPrices && status === 'validated' && has('prices.manage')
  const canSetReference = canPrices && status === 'validated' && has('prices.reference')
  const shownReference = nationalRef ?? references[0] ?? null
  const shownIndicative = indicatives[0] ?? null
  const count = (n: number) => <span className="num text-muted"> ({formatNumber(n)})</span>

  return (
    <>
      <PageHead
        back={{ href: base, label: t.materials.title }}
        title={name}
        sub={
          <>
            <Pill tone={STATUS_TONE[status] ?? 'gray'}>{(t.materials.status as Record<string, string>)[status] ?? status}</Pill>{' '}
            <span className="num">{ltr(material.ref)}</span>
            {/* the name in the other language: wide screens (a phone keeps one line here; the card has both names) */}
            <span className="aa-wide-only"> · {locale === 'fr' ? material.name_ar : material.name_fr}</span>
            {proposer && (
              <>
                {' · '}
                {t.materials.proposedBy}: <b className="text-ink">{proposer.company_name}</b>
              </>
            )}
          </>
        }
        action={
          <>
            {canSetReference && (
              <Btn sheet={REFERENCE_SHEET} kind="gold" size="sm">
                {t.prices.setReference}
              </Btn>
            )}
            {canValidate && (
              <>
                {status === 'pending' && (
                  <>
                    <StatusButton locale={locale} id={id} to="validated" label={t.materials.validate} cls={btn('gold', 'sm')} />
                    <Btn sheet={REFUSE_SHEET} kind="danger" size="sm">
                      {t.materials.refuse}
                    </Btn>
                  </>
                )}
                {status === 'archived' && <StatusButton locale={locale} id={id} to="validated" label={t.materials.restore} cls={btn('line', 'sm')} />}
              </>
            )}
          </>
        }
        more={
          canValidate && status === 'validated' ? (
            <MoreItem label={t.materials.archive}>
              <StatusButton locale={locale} id={id} to="archived" label={t.materials.archive} cls={btnGhost} />
            </MoreItem>
          ) : undefined
        }
        moreLabel={t.v4admin.more}
        closeLabel={t.v4admin.close}
        moreId="material-more"
      >
        {material.status_note && (status === 'refused' || status === 'pending') && (
          <p className="text-sm text-muted">
            {t.materials.decisionNote}: <span className="text-ink">{material.status_note}</span>
          </p>
        )}
        {parent && <ReferenceOf locale={locale} t={t} parent={parent} />}
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      {canPrices && (
        <dl id="price-state" className="aa-strip aa-strip--sums">
          <div title={t.prices.stateHint}>
            <dt>{t.prices.stateLabel}</dt>
            <dd>
              <PriceStatePill state={priceState} t={t} />
            </dd>
            {isFamily && <dd className="aa-strip-say">{t.materials.familyPrice}</dd>}
          </div>
          <div data-tone={shownReference ? undefined : 'warn'}>
            <dt>{t.prices.currentReference}</dt>
            <dd>
              {shownReference ? (
                <PriceTag amount={shownReference.amount} unit={shownReference.unit_code} tax={shownReference.tax_mode} locale={locale} units={units} strong />
              ) : (
                <Pill tone="amber">{t.materials.noReference}</Pill>
              )}
            </dd>
            {shownReference && <dd className="aa-strip-say">{govName(shownReference.governorate_code)}</dd>}
          </div>
          <div>
            <dt>{t.materials.indicativePrice}</dt>
            <dd>
              {shownIndicative ? (
                <PriceTag amount={shownIndicative.amount} unit={shownIndicative.unit_code} tax={shownIndicative.tax_mode} locale={locale} units={units} />
              ) : (
                <span className="text-faint">—</span>
              )}
            </dd>
            {canRecordIndicative && (
              <dd className="mt-1">
                <Btn sheet={INDICATIVE_SHEET} kind="line" size="sm">
                  {t.prices.recordIndicative}
                </Btn>
              </dd>
            )}
          </div>
        </dl>
      )}

      <div className="ak-folds aa-folds aa-folds--grid aa-in-folds">
        {isFamily && (
          <details id="material-references" className="ak-fold">
            <summary>
              {t.materials.referencesTitle}
              {count(familyReferences.length)}
            </summary>
            <div>
              <FamilyReferences
                locale={locale}
                t={t}
                familyId={id}
                familyRef={material.ref as string}
                familyUnit={material.unit_code as string}
                rows={familyReferences}
                units={units}
                canManage={canManage}
                canSeePrices={has('prices.read')}
              />
            </div>
          </details>
        )}
        <details id="material-card" className="ak-fold">
          <summary>{t.materials.identity}</summary>
          <div>
            <MaterialForm locale={locale} t={t} categories={categories} units={units} values={material} readOnly={!canManage} />
          </div>
        </details>
        <details id="material-photos" className="ak-fold">
          <summary>
            {t.materials.photos}
            {count(photos.length)}
          </summary>
          <div>
            <MaterialPhotos locale={locale} t={t} materialId={id} canManage={canManage} photos={photos} />
          </div>
        </details>
        <details id="material-specs" className="ak-fold">
          <summary>
            {t.materials.specs}
            {count(specs.length)}
          </summary>
          <div>
            <MaterialSpecs locale={locale} t={t} materialId={id} canManage={canManage} specs={specs} />
          </div>
        </details>
        <details id="material-documents" className="ak-fold">
          <summary>
            {t.materials.documents}
            {count(documents.length)}
          </summary>
          <div>
            <MaterialDocuments locale={locale} t={t} materialId={id} canManage={canManage} documents={documents} />
          </div>
        </details>
        <details id="material-units" className="ak-fold">
          <summary>
            {t.materials.conversions}
            {count(ownConversions.length)}
          </summary>
          <div>
            <MaterialConversions
              locale={locale}
              t={t}
              materialId={id}
              canManage={has('catalog.structure')}
              conversions={ownConversions}
              units={allUnits}
              materialUnit={material.unit_code}
              back={here}
            />
          </div>
        </details>
        {has('suppliers.read') && (
          <details id="material-suppliers" className="ak-fold">
            <summary>
              {t.materials.associatedSuppliers}
              {count(sellers.length)}
            </summary>
            <div>
              <MaterialSuppliers locale={locale} t={t} sellers={sellers} governorateName={govName} />
            </div>
          </details>
        )}

        {canPrices && (
          <>
            {/* ── الأسعار الجارية: كلّ مرجع وكلّ سعر استرشادي، بولايتو ── */}
            <details id="material-prices" className="ak-fold">
              <summary>
                {t.prices.currentReference} · {t.materials.indicativePrice}
                {count(references.length + indicatives.length)}
              </summary>
              <div className="grid gap-4 md:grid-cols-2">
                <Card title={t.prices.currentReference}>
                  {references.length === 0 ? (
                    <Pill tone="amber">{t.materials.noReference}</Pill>
                  ) : (
                    <ul className="grid gap-2">
                      {references.map((p) => (
                        <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-2">
                          <span>
                            <PriceTag amount={p.amount} unit={p.unit_code} tax={p.tax_mode} locale={locale} units={units} strong />
                            <PriceCardLine p={p} units={allUnits} locale={locale} t={t} />
                          </span>
                          <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                            <PriceStatePill state={priceRowState(p, today)} t={t} />
                            {govName(p.governorate_code)} · {formatDate(p.decided_at)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
                <Card title={t.materials.indicativePrice}>
                  {indicatives.length === 0 ? (
                    <span className="text-sm text-faint">—</span>
                  ) : (
                    <ul className="grid gap-2">
                      {indicatives.map((p) => (
                        <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-2">
                          <span>
                            <PriceTag amount={p.amount} unit={p.unit_code} tax={p.tax_mode} locale={locale} units={units} />
                            {(p.amount_min !== null || p.amount_max !== null) && (
                              <span className="num ms-2 text-xs text-muted">
                                {ltr(`${p.amount_min !== null ? formatNumber(p.amount_min, 3) : '…'} – ${p.amount_max !== null ? formatNumber(p.amount_max, 3) : '…'}`)}
                              </span>
                            )}
                            <PriceCardLine p={p} units={allUnits} locale={locale} t={t} />
                          </span>
                          <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                            <PriceStatePill state={priceRowState(p, today)} t={t} />
                            {govName(p.governorate_code)} · {nameOf(locale, p.price_sources)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            </details>
            <details id="material-offers" className="ak-fold">
              <summary>
                {t.prices.offersTitle}
                {count(offers.length)}
              </summary>
              <div>
                {/* ── عروض المزوّدين: مقارنة لا ترتيب ── */}
                <Card title={t.prices.offersTitle} hint={t.prices.offersNote} className="aa-fold-card">
                  {offers.length === 0 ? (
                    <Empty>{t.prices.offersEmpty}</Empty>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th className="ui-th">{t.prices.supplier}</th>
                            <th className="ui-th">{t.prices.amount}</th>
                            <th className="ui-th">{t.prices.vsReference}</th>
                            <th className="ui-th">{t.prices.zone}</th>
                            <th className="ui-th">{t.prices.transport}</th>
                            <th className="ui-th">{t.portal.availability}</th>
                            <th className="ui-th">{t.suppliers.paymentTerms}</th>
                            <th className="ui-th">{t.common.status}</th>
                            {(has('prices.validate') || has('prices.reference')) && <th className="ui-th">{t.common.actions}</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {offers.map((p) => {
                            const product = p.supplier_id ? products.get(p.supplier_id) : undefined
                            const gap = gapToReference(p, refFor(p.governorate_code))
                            return (
                              <tr key={p.id}>
                                <td className="ui-td">
                                  {p.supplier_id ? (
                                    <Link href={`/${locale}/admin/fournisseurs/${p.supplier_id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                                      {p.suppliers?.company_name ?? '—'}
                                    </Link>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className="ui-td">
                                  <PriceTag amount={p.amount} unit={p.unit_code} tax={p.tax_mode} locale={locale} units={units} />
                                </td>
                                <td className={`${tdCls} num`}>
                                  {gap === null ? <span className="text-faint">—</span> : ltr(`${gap > 0 ? '+' : ''}${String(gap).replace('.', ',')} %`)}
                                </td>
                                <td className={`${tdCls} text-muted`}>{govName(p.governorate_code)}</td>
                                <td className={`${tdCls} min-w-48 text-muted`}>
                                  <PriceCardLine p={p} units={allUnits} locale={locale} t={t} />
                                </td>
                                <td className={`${tdCls} text-muted`}>
                                  {product ? (
                                    <>
                                      {(t.prices.availability as Record<string, string>)[product.availability] ?? product.availability}
                                      {product.lead_time_days !== null && (
                                        <span className="num block text-xs">
                                          {formatNumber(product.lead_time_days)} {t.prices.days}
                                        </span>
                                      )}
                                    </>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className={`${tdCls} text-muted`}>{p.suppliers?.payment_terms ?? '—'}</td>
                                <td className="ui-td">
                                  <PriceStatePill state={priceRowState(p, today)} t={t} />
                                </td>
                                {(has('prices.validate') || has('prices.reference')) && (
                                  <td className="ui-td">
                                    {isDecidable(p) ? (has('prices.validate') && (
                                      <form action={decidePriceAction} className="grid min-w-52 gap-2">
                                        <input type="hidden" name="locale" value={locale} />
                                        <input type="hidden" name="price_id" value={p.id} />
                                        <input type="hidden" name="back" value={here} />
                                        <input name="note" aria-label={t.prices.decisionNote} placeholder={t.prices.decisionNote} className="ui-input" />
                                        <div className="flex gap-2">
                                          <button type="submit" name="decision" value="validate" className={`${btnPrimary} ${btnSmall}`}>
                                            {t.prices.validate}
                                          </button>
                                          <button type="submit" name="decision" value="refuse" className={`${btnDanger} ${btnSmall}`}>
                                            {t.prices.refuse}
                                          </button>
                                        </div>
                                      </form>
                                    )) : (
                                      status === 'validated' && has('prices.reference') && (
                                        <form action={setReferenceAction}>
                                          <input type="hidden" name="locale" value={locale} />
                                          <input type="hidden" name="material_id" value={id} />
                                          <input type="hidden" name="derived_from" value={p.id} />
                                          <button type="submit" className={`${btnGold} ${btnSmall}`}>
                                            {t.prices.adoptAsReference}
                                          </button>
                                        </form>
                                      )
                                    )}
                                  </td>
                                )}
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>

              </div>
            </details>
            <details id="material-history" className="ak-fold">
              <summary>
                {t.prices.historyTitle}
                {count(prices.length)}
              </summary>
              <div>
                {/* ── التاريخ: لا يُمحى منه شيء ── */}
                <Card title={t.prices.historyTitle} hint={t.prices.historyNote} className="aa-fold-card">
                  {prices.length === 0 ? (
                    <Empty>{t.prices.historyEmpty}</Empty>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th className="ui-th">{t.common.date}</th>
                            <th className="ui-th">{t.prices.amount}</th>
                            <th className="ui-th">{t.prices.source}</th>
                            <th className="ui-th">{t.prices.zone}</th>
                            <th className="ui-th">{t.common.status}</th>
                            <th className="ui-th">{t.common.note}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {prices.map((p) => (
                            <tr key={p.id} className={p.status === 'superseded' || p.status === 'refused' ? 'text-muted' : ''}>
                              <td className={`${tdCls} text-xs`}>{formatDate(p.proposed_at)}</td>
                              <td className="ui-td">
                                <PriceTag amount={p.amount} unit={p.unit_code} tax={p.tax_mode} locale={locale} units={units} />
                              </td>
                              <td className="ui-td">
                                <span className="flex flex-wrap items-center gap-1.5">
                                  <PriceTypePill type={p.price_type} t={t} />
                                  <span className="text-xs text-muted">{p.suppliers?.company_name ?? nameOf(locale, p.price_sources)}</span>
                                </span>
                              </td>
                              <td className={`${tdCls} text-muted`}>{govName(p.governorate_code)}</td>
                              <td className="ui-td">
                                <span className="flex flex-wrap items-center gap-1.5">
                                  <PriceStatusPill status={p.status} t={t} />
                                  {p.is_reference && <Pill tone="gold">{t.prices.reference}</Pill>}
                                </span>
                                {p.decider && (
                                  <span className="mt-0.5 block text-xs text-faint">
                                    {t.common.by} {p.decider.full_name}
                                  </span>
                                )}
                              </td>
                              <td className={`${tdCls} text-xs text-muted`}>{p.decision_note ?? p.note ?? ''}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              </div>
            </details>
          </>
        )}
      </div>

      {/* ── تسجيل سعر: في ورقة ── */}
      {canRecordIndicative && (
        <Sheet id={INDICATIVE_SHEET} title={t.prices.recordIndicative} kicker={name} size="wide" defaultOpen={!!sp.err} closeHref={closeHref} closeLabel={t.v4admin.close} notice={<Notice err={sp.err} t={t} />}>
          <p className="mb-4 text-xs leading-6 text-muted">{t.prices.recordIndicativeHint}</p>
          <form action={recordIndicativeAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="material_id" value={id} />
            <PriceFields locale={locale} t={t} units={priceUnits} governorates={governorates} sources={sources} defaultUnit={material.unit_code} idPrefix="ind" withRange withTransport withValidTo withCard allUnits={allUnits} />
            <div>
              <button type="submit" className={btnPrimary}>
                {t.common.save}
              </button>
            </div>
          </form>
        </Sheet>
      )}
      {canSetReference && (
        <Sheet id={REFERENCE_SHEET} title={t.prices.setReference} kicker={name} size="wide" closeHref={closeHref} closeLabel={t.v4admin.close}>
          <p className="mb-4 text-xs leading-6 text-muted">{t.prices.setReferenceHint}</p>
          <form action={setReferenceAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="material_id" value={id} />
            <PriceFields locale={locale} t={t} units={priceUnits} governorates={governorates} sources={sources} defaultUnit={material.unit_code} idPrefix="ref" withTransport withValidTo withCard allUnits={allUnits} />
            <div>
              <button type="submit" className={btnGold}>
                {t.prices.setReference}
              </button>
            </div>
          </form>
        </Sheet>
      )}
      {canValidate && status === 'pending' && (
        <Sheet id={REFUSE_SHEET} title={t.materials.refuse} kicker={name} closeHref={closeHref} closeLabel={t.v4admin.close}>
          <form action={setMaterialStatusAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="to" value="refused" />
            <Field label={t.materials.refuseReason} hint={t.materials.refuseReasonHint} optional={proposer ? undefined : t.common.optional}>
              <input id="refuse-note" name="note" required={!!proposer} maxLength={300} className="ui-input" />
            </Field>
            <div>
              <button type="submit" className={btnDanger}>
                {t.materials.refuse}
              </button>
            </div>
          </form>
        </Sheet>
      )}
    </>
  )
}

function StatusButton({ locale, id, to, label, cls }: { locale: string; id: string; to: string; label: string; cls: string }) {
  return (
    <form action={setMaterialStatusAction}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="to" value={to} />
      <button type="submit" className={cls}>
        {label}
      </button>
    </form>
  )
}

/** the card's reads that need no session or rights (speed, 11/12/2026): started by the page with its session check */
function cardReads(id: string) {
  return Promise.all([
    getCategories(),
    getUnits(),
    getAllUnits(),
    getGovernorates(),
    getPriceSources(),
    getConversions(),
    sb().from('material_images').select('id, is_primary').eq('material_id', id).order('is_primary', { ascending: false }).order('sort').order('id'),
    sb().from('material_specifications').select('id, label_ar, label_fr, value').eq('material_id', id).order('sort').order('id'),
    sb()
      .from('material_documents')
      .select('id, title, mime, size_bytes, created_at, supplier_id, suppliers(company_name)')
      .eq('material_id', id)
      .order('created_at', { ascending: false }),
    sb()
      .from('unit_conversions')
      .select('id, material_id, from_unit, to_unit, factor, note, validated_at, validator:users!unit_conversions_validated_by_fkey(full_name)')
      .eq('material_id', id)
      .order('id'),
  ])
}
