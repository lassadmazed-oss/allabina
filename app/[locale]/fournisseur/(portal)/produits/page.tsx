import DocumentLink from '@/components/DocumentLink'
import { PriceFields, PriceStatusPill, PriceTag } from '@/components/price'
import { Banner, Card, Empty, Field, Flash, PageHeader, Pill, btnDanger, btnGhost, btnPrimary, btnSmall, tdCls } from '@/components/ui'
import {
  addProductAction,
  deleteProductDocumentAction,
  proposeMaterialAction,
  proposePriceAction,
  removeProductAction,
  uploadProductDocumentAction,
} from '@/lib/actions/portal'
import { requireSupplier } from '@/lib/auth'
import { formatDate, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { asTree, getCategories, getConversions, getGovernorates, getUnits, unitsFor } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import { fileImage } from '@/lib/file-image'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).portal.productsTitle }
}

type Product = {
  id: string
  material_id: string
  availability: string
  lead_time_days: number | null
  materials: { ref: string; name_ar: string; name_fr: string; unit_code: string; status: string; status_note: string | null } | null
}

type Price = {
  id: string
  material_id: string
  governorate_code: string | null
  unit_code: string
  amount: number
  tax_mode: string
  status: string
  proposed_at: string
  decision_note: string | null
  materials: { name_ar: string; name_fr: string } | null
}

type CatalogueItem = { id: string; ref: string; name_ar: string; name_fr: string; category_id: string }
type DocRow = { id: string; material_id: string; title: string; mime: string; size_bytes: number }

const fileCls =
  'block w-full text-sm text-muted file:me-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand'

/**
 * منتجات المزوّد وأسعاره (§4.2).
 * يرى الكاتالوج (الأسماء والوحدات والصور ووثائق الكاتالوج) وعروضه هو وردّ
 * الإدارة عليها — ولا يرى السعر المرجعي ولا عروض غيره ولا وثائق غيره: لا
 * تُقرأ هنا أصلاً.
 */
export default async function SupplierProductsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireSupplier(locale)
  const active = session.supplierStatus === 'active'

  const [{ data: productData }, { data: priceData }, { data: catalogueData }, categories, units, governorates, conversions] =
    await Promise.all([
      sb()
        .from('supplier_products')
        .select('id, material_id, availability, lead_time_days, materials(ref, name_ar, name_fr, unit_code, status, status_note)')
        .eq('supplier_id', session.supplierId)
        .order('created_at', { ascending: false }),
      sb()
        .from('material_prices')
        .select('id, material_id, governorate_code, unit_code, amount, tax_mode, status, proposed_at, decision_note, materials(name_ar, name_fr)')
        .eq('supplier_id', session.supplierId)
        .order('proposed_at', { ascending: false })
        .limit(300),
      sb().from('materials').select('id, ref, name_ar, name_fr, category_id').eq('status', 'validated').order('name_fr').limit(1000),
      getCategories(),
      getUnits(),
      getGovernorates(),
      getConversions(),
    ])

  const products = (productData ?? []) as unknown as Product[]
  const prices = (priceData ?? []) as unknown as Price[]
  const mine = new Set(products.map((p) => p.material_id))
  const myMaterialIds = [...mine]

  // الصور الرئيسية، وثائق الكاتالوج، ووثائقي — لموادّ قائمتي وحدها
  const none = { data: [] as unknown[] }
  const [{ data: photoData }, { data: catalogueDocData }, { data: myDocData }] = myMaterialIds.length
    ? await Promise.all([
        sb().from('material_images').select('id, material_id').eq('is_primary', true).in('material_id', myMaterialIds),
        sb()
          .from('material_documents')
          .select('id, material_id, title, mime, size_bytes')
          .is('supplier_id', null)
          .in('material_id', myMaterialIds),
        sb()
          .from('material_documents')
          .select('id, material_id, title, mime, size_bytes')
          .eq('supplier_id', session.supplierId)
          .in('material_id', myMaterialIds),
      ])
    : [none, none, none]
  const photoOf = new Map(((photoData ?? []) as { id: number; material_id: string }[]).map((p) => [p.material_id, p.id]))
  const catalogueDocs = (catalogueDocData ?? []) as DocRow[]
  const myDocs = (myDocData ?? []) as DocRow[]

  const available = ((catalogueData ?? []) as CatalogueItem[]).filter((m) => !mine.has(m.id))
  const tree = asTree(categories.filter((c) => c.is_active))
  const parentOf = (categoryId: string) => categories.find((c) => c.id === categoryId)?.parent_id ?? categoryId

  // حالة كلّ مادّة: المعلَّق إن وُجد، وإلّا المصادَق عليه، وإلّا آخر مرفوض —
  // المزوّد الذي رُفض عرضه يرى «مرفوض» لا «لم تقترح سعراً».
  const currentPrice = (materialId: string) =>
    prices.find((p) => p.material_id === materialId && p.status === 'pending') ??
    prices.find((p) => p.material_id === materialId && p.status === 'validated') ??
    prices.find((p) => p.material_id === materialId && p.status === 'refused') ??
    null
  const govName = (code: string | null) =>
    code ? nameOf(locale, governorates.find((g) => g.code === code)) : t.common.national

  return (
    <>
      <PageHeader title={t.portal.productsTitle} lede={t.portal.productsLede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {!active && (
        <div className="mb-4">
          <Banner tone="info">{t.portal.needActive}</Banner>
        </div>
      )}

      <Card title={t.portal.myProducts}>
        {products.length === 0 ? (
          <Empty>{t.portal.emptyProducts}</Empty>
        ) : (
          <ul className="grid gap-3">
            {products.map((p) => {
              const price = currentPrice(p.material_id)
              const status = p.materials?.status ?? 'validated'
              const inCatalogue = status === 'validated'
              const photo = photoOf.get(p.material_id)
              const docs = catalogueDocs.filter((d) => d.material_id === p.material_id)
              const own = myDocs.filter((d) => d.material_id === p.material_id)
              return (
                <li key={p.id} className="rounded-lg border border-line p-3 sm:p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      {photo !== undefined && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          {...fileImage(`/api/files/photo/${photo}`, 'thumb')}
                          alt={t.materials.photoAlt}
                          loading="lazy"
                          className="size-14 shrink-0 rounded-md border border-line object-cover"
                        />
                      )}
                      <div className="min-w-0">
                        <span className="font-bold text-brand">{nameOf(locale, p.materials)}</span>
                        <span className="ms-2 text-xs text-faint">{p.materials ? ltr(p.materials.ref) : ''}</span>
                        <span className="block text-xs text-muted">
                          {(t.prices.availability as Record<string, string>)[p.availability] ?? p.availability}
                        </span>
                        {!inCatalogue && (
                          <span className="mt-1 block">
                            <Pill tone={status === 'refused' ? 'red' : 'amber'}>
                              {status === 'refused' ? t.portal.materialRefused : t.portal.materialPending}
                            </Pill>
                            {p.materials?.status_note && (
                              <span className="mt-1 block text-xs text-muted">
                                {t.portal.decisionNote}: {p.materials.status_note}
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-end">
                      {price ? (
                        <>
                          <PriceTag amount={price.amount} unit={price.unit_code} tax={price.tax_mode} locale={locale} units={units} strong />
                          <span className="mt-1 block">
                            <PriceStatusPill status={price.status} t={t} />
                          </span>
                        </>
                      ) : (
                        inCatalogue && <span className="text-sm text-faint">{t.portal.noPrice}</span>
                      )}
                    </div>
                  </div>

                  {active && inCatalogue && (
                    <details className="mt-3 border-t border-line pt-3">
                      <summary className="cursor-pointer text-sm font-semibold text-brand">{t.portal.proposePrice}</summary>
                      <p className="mt-1 mb-3 text-xs text-muted">{t.portal.proposeHint}</p>
                      <form action={proposePriceAction} className="grid gap-3">
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="material_id" value={p.material_id} />
                        <PriceFields
                          locale={locale}
                          t={t}
                          units={unitsFor(units, p.materials?.unit_code ?? 'U', conversions, p.material_id)}
                          governorates={governorates}
                          defaultUnit={p.materials?.unit_code ?? 'U'}
                          idPrefix={`pp-${p.id}`}
                          withTransport
                          withValidTo
                          // بطاقة السوم (26/11/2026): المزوّد يكتب العبوة والكمّية الدنيا والتركيب
                          withCard
                          allUnits={units}
                        />
                        <div>
                          <button type="submit" className={btnPrimary}>
                            {t.portal.proposePrice}
                          </button>
                        </div>
                      </form>
                    </details>
                  )}

                  <details className="mt-3 border-t border-line pt-3">
                    <summary className="cursor-pointer text-sm font-semibold text-brand">
                      {t.materials.documents}
                      <span className="num ms-2 text-xs font-normal text-faint">{ltr(String(docs.length + own.length))}</span>
                    </summary>
                    <div className="mt-3 grid gap-2">
                      {docs.map((d) => (
                        <div key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                          <DocumentLink doc={d} />
                          <span className="text-xs text-muted">{t.materials.fromCatalogue}</span>
                        </div>
                      ))}
                      {own.map((d) => (
                        <div key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                          <DocumentLink doc={d} />
                          <form action={deleteProductDocumentAction}>
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="document_id" value={d.id} />
                            <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                              {t.common.remove}
                            </button>
                          </form>
                        </div>
                      ))}
                      {docs.length + own.length === 0 && <p className="text-sm text-faint">{t.materials.noDocuments}</p>}
                      <form action={uploadProductDocumentAction} className="mt-1 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="material_id" value={p.material_id} />
                        <Field label={t.materials.documentTitle} optional={t.common.optional}>
                          <input id={`pd-${p.id}-title`} name="title" maxLength={120} className="ui-input" />
                        </Field>
                        <Field label={t.common.file} hint={t.materials.documentsHint}>
                          <input id={`pd-${p.id}-file`} type="file" name="file" required accept="application/pdf,image/jpeg,image/png" className={fileCls} />
                        </Field>
                        <button type="submit" className={`${btnGhost} sm:mb-6`}>
                          {t.materials.addDocument}
                        </button>
                      </form>
                    </div>
                  </details>

                  <form action={removeProductAction} className="mt-3 text-end">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="product_id" value={p.id} />
                    <button type="submit" className="cursor-pointer text-xs text-muted underline-offset-4 hover:text-bad hover:underline">
                      {t.portal.removeProduct}
                    </button>
                  </form>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <Card title={t.portal.addProduct} className="mt-5">
        <form action={addProductAction} className="grid gap-3 sm:grid-cols-[1fr_12rem_10rem_auto] sm:items-end">
          <input type="hidden" name="locale" value={locale} />
          <Field label={t.prices.material}>
            <select id="ap-material" name="material_id" required defaultValue="" className="ui-input">
              <option value="" disabled>
                {t.portal.chooseMaterial}
              </option>
              {tree.map(({ parent }) => {
                const items = available.filter((m) => parentOf(m.category_id) === parent.id)
                if (items.length === 0) return null
                return (
                  <optgroup key={parent.id} label={nameOf(locale, parent)}>
                    {items.map((m) => (
                      <option key={m.id} value={m.id}>
                        {nameOf(locale, m)}
                      </option>
                    ))}
                  </optgroup>
                )
              })}
            </select>
          </Field>
          <Field label={t.portal.availability}>
            <select id="ap-availability" name="availability" defaultValue="in_stock" className="ui-input">
              {(['in_stock', 'on_order', 'unavailable'] as const).map((a) => (
                <option key={a} value={a}>
                  {t.prices.availability[a]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.prices.leadTime} optional={t.common.optional}>
            <input id="ap-lead" name="lead_time_days" type="number" min={0} max={365} dir="ltr" className="ui-input" />
          </Field>
          <button type="submit" className={btnPrimary}>
            {t.common.add}
          </button>
        </form>

        {active && (
          <details className="mt-4 border-t border-line pt-4">
            <summary className="cursor-pointer text-sm font-semibold text-brand">{t.portal.proposeMaterial}</summary>
            <p className="mt-1 mb-3 text-xs leading-6 text-muted">{t.portal.proposeMaterialHint}</p>
            <form action={proposeMaterialAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="locale" value={locale} />
              <Field label={t.materials.nameAr}>
                <input id="pm-name-ar" name="name_ar" dir="rtl" required minLength={2} maxLength={160} className="ui-input" />
              </Field>
              <Field label={t.materials.nameFr}>
                <input id="pm-name-fr" name="name_fr" dir="ltr" required minLength={2} maxLength={160} className="ui-input" />
              </Field>
              <Field label={t.materials.category}>
                <select id="pm-category" name="category_id" required defaultValue="" className="ui-input">
                  <option value="" disabled>
                    —
                  </option>
                  {tree.map(({ parent, children }) => (
                    <optgroup key={parent.id} label={nameOf(locale, parent)}>
                      <option value={parent.id}>{nameOf(locale, parent)}</option>
                      {children.map((c) => (
                        <option key={c.id} value={c.id}>
                          {nameOf(locale, c)}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </Field>
              <Field label={t.materials.unit}>
                <select id="pm-unit" name="unit_code" required defaultValue="" className="ui-input">
                  <option value="" disabled>
                    —
                  </option>
                  {units.map((u) => (
                    <option key={u.code} value={u.code}>
                      {nameOf(locale, u)} ({u.symbol})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.materials.brand} optional={t.common.optional}>
                <input id="pm-brand" name="brand" maxLength={80} className="ui-input" />
              </Field>
              <Field label={t.materials.manufacturer} optional={t.common.optional}>
                <input id="pm-manufacturer" name="manufacturer" maxLength={80} className="ui-input" />
              </Field>
              <div className="sm:col-span-2">
                <Field label={locale === 'fr' ? t.materials.descriptionFr : t.materials.descriptionAr} optional={t.common.optional}>
                  <textarea
                    id="pm-description"
                    name={locale === 'fr' ? 'description_fr' : 'description_ar'}
                    rows={2}
                    maxLength={600}
                    className="ui-input"
                  />
                </Field>
              </div>
              <div>
                <button type="submit" className={btnPrimary}>
                  {t.portal.proposeSubmit}
                </button>
              </div>
            </form>
          </details>
        )}
      </Card>

      <Card title={t.portal.historyTitle} hint={t.prices.historyNote} className="mt-5">
        {prices.length === 0 ? (
          <Empty>{t.portal.historyEmpty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="ui-th">{t.common.date}</th>
                  <th className="ui-th">{t.prices.material}</th>
                  <th className="ui-th">{t.portal.myPrice}</th>
                  <th className="ui-th">{t.prices.zone}</th>
                  <th className="ui-th">{t.common.status}</th>
                  <th className="ui-th">{t.portal.decisionNote}</th>
                </tr>
              </thead>
              <tbody>
                {prices.map((p) => (
                  <tr key={p.id} className={p.status === 'superseded' || p.status === 'refused' ? 'text-muted' : ''}>
                    <td className={`${tdCls} text-xs`}>{formatDate(p.proposed_at)}</td>
                    <td className="ui-td">{nameOf(locale, p.materials)}</td>
                    <td className="ui-td">
                      <PriceTag amount={p.amount} unit={p.unit_code} tax={p.tax_mode} locale={locale} units={units} />
                    </td>
                    <td className={`${tdCls} text-muted`}>{govName(p.governorate_code)}</td>
                    <td className="ui-td">
                      <PriceStatusPill status={p.status} t={t} />
                    </td>
                    <td className={`${tdCls} text-xs text-muted`}>{p.decision_note ?? ''}</td>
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
