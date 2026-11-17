import { PriceFields, PriceStatusPill, PriceTag } from '@/components/price'
import { Banner, Card, Empty, Field, Flash, PageHeader, btnPrimary, inputCls, tdCls, thCls } from '@/components/ui'
import { addProductAction, proposePriceAction } from '@/lib/actions/portal'
import { requireSupplier } from '@/lib/auth'
import { formatDate, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { asTree, getCategories, getConversions, getGovernorates, getUnits, unitsFor } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).portal.productsTitle }
}

type Product = {
  id: string
  material_id: string
  availability: string
  lead_time_days: number | null
  materials: { ref: string; name_ar: string; name_fr: string; unit_code: string } | null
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
}

type CatalogueItem = { id: string; ref: string; name_ar: string; name_fr: string; category_id: string }

/**
 * منتجات المزوّد وأسعاره (§4.2).
 * يرى الكاتالوج (الأسماء والوحدات) وعروضه هو وردّ الإدارة عليها — ولا يرى
 * السعر المرجعي ولا عروض غيره: لا تُقرأ هنا أصلاً.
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
        .select('id, material_id, availability, lead_time_days, materials(ref, name_ar, name_fr, unit_code)')
        .eq('supplier_id', session.supplierId)
        .order('created_at', { ascending: false }),
      sb()
        .from('material_prices')
        .select('id, material_id, governorate_code, unit_code, amount, tax_mode, status, proposed_at, decision_note')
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
  const prices = (priceData ?? []) as Price[]
  const mine = new Set(products.map((p) => p.material_id))
  const available = ((catalogueData ?? []) as CatalogueItem[]).filter((m) => !mine.has(m.id))
  const tree = asTree(categories)
  const parentOf = (categoryId: string) => categories.find((c) => c.id === categoryId)?.parent_id ?? categoryId

  // حالة كلّ مادّة: المعلَّق إن وُجد، وإلّا المصادَق عليه، وإلّا آخر مرفوض —
  // المزوّد الذي رُفض عرضه يرى «مرفوض» لا «لم تقترح سعراً».
  const currentPrice = (materialId: string) =>
    prices.find((p) => p.material_id === materialId && p.status === 'pending') ??
    prices.find((p) => p.material_id === materialId && p.status === 'validated') ??
    prices.find((p) => p.material_id === materialId && p.status === 'refused') ??
    null
  const materialName = (materialId: string) => nameOf(locale, products.find((p) => p.material_id === materialId)?.materials)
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
              return (
                <li key={p.id} className="rounded-lg border border-line p-3 sm:p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-bold text-brand">{nameOf(locale, p.materials)}</span>
                      <span className="ms-2 text-xs text-faint">{p.materials ? ltr(p.materials.ref) : ''}</span>
                      <span className="block text-xs text-muted">
                        {(t.prices.availability as Record<string, string>)[p.availability] ?? p.availability}
                      </span>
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
                        <span className="text-sm text-faint">{t.portal.noPrice}</span>
                      )}
                    </div>
                  </div>

                  {active && (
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
                        />
                        <div>
                          <button type="submit" className={btnPrimary}>
                            {t.portal.proposePrice}
                          </button>
                        </div>
                      </form>
                    </details>
                  )}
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
            <select id="ap-material" name="material_id" required defaultValue="" className={inputCls}>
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
            <select id="ap-availability" name="availability" defaultValue="in_stock" className={inputCls}>
              {(['in_stock', 'on_order', 'unavailable'] as const).map((a) => (
                <option key={a} value={a}>
                  {t.prices.availability[a]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.prices.leadTime} optional={t.common.optional}>
            <input id="ap-lead" name="lead_time_days" type="number" min={0} max={365} dir="ltr" className={inputCls} />
          </Field>
          <button type="submit" className={btnPrimary}>
            {t.common.add}
          </button>
        </form>
      </Card>

      <Card title={t.portal.historyTitle} hint={t.prices.historyNote} className="mt-5">
        {prices.length === 0 ? (
          <Empty>{t.portal.historyEmpty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className={thCls}>{t.common.date}</th>
                  <th className={thCls}>{t.prices.material}</th>
                  <th className={thCls}>{t.portal.myPrice}</th>
                  <th className={thCls}>{t.prices.zone}</th>
                  <th className={thCls}>{t.common.status}</th>
                  <th className={thCls}>{t.portal.decisionNote}</th>
                </tr>
              </thead>
              <tbody>
                {prices.map((p) => (
                  <tr key={p.id} className={p.status === 'superseded' || p.status === 'refused' ? 'text-muted' : ''}>
                    <td className={`${tdCls} text-xs`}>{formatDate(p.proposed_at)}</td>
                    <td className={tdCls}>{materialName(p.material_id)}</td>
                    <td className={tdCls}>
                      <PriceTag amount={p.amount} unit={p.unit_code} tax={p.tax_mode} locale={locale} units={units} />
                    </td>
                    <td className={`${tdCls} text-muted`}>{govName(p.governorate_code)}</td>
                    <td className={tdCls}>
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
