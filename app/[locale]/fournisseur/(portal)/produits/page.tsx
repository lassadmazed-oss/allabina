import Link from 'next/link'
import DocumentLink from '@/components/DocumentLink'
import { PriceFields, PriceTag } from '@/components/price'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { DoorHead, Empty, Flash, PhotoCard, Pill, TabLinks } from '@/components/espaces/kit'
import {
  addProductAction,
  deleteProductDocumentAction,
  proposeMaterialAction,
  proposePriceAction,
  removeProductAction,
  uploadProductDocumentAction,
} from '@/lib/actions/portal'
import { requireSupplier } from '@/lib/auth'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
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

const PRICE_TONE = { pending: 'hot', validated: 'ok', refused: 'bad' } as const
const NEW_MATERIAL = 'new-material-sheet'
const ADD_MATERIAL = 'add-material-sheet'
/** price lines on one screen before «show more» (the DOM budget) */
const HISTORY_STEP = 20

/**
 * Partner space, door 3 «Catalogue», tab «reference prices» (supplier, V4). One job: give the team my prices for the
 * platform's reference materials (they feed the estimates; clients never see them, nor other suppliers' prices).
 * One main action: add a material to my list, in one line. My materials are photo cards (2 per row on a phone,
 * 4 on a computer); a card opens that material's sheet (`?prix=<id>`: the price form, its documents, take it off) so
 * only the one asked for is rendered. A material missing from the list is proposed in a sheet. The price history is
 * a short list with «show more».
 */
export default async function SupplierProductsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; prix?: string; h?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const v = t.v4espaces
  const k = v.catalogue
  const session = await requireSupplier(locale)
  const active = session.supplierStatus === 'active'
  const base = `/${locale}/fournisseur/produits`

  const [{ data: productData }, { data: priceData }, { data: catalogueData }, categories, units, governorates, conversions] = await Promise.all([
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
  // the one material whose sheet is open (only that one's forms are rendered)
  const open = sp.prix && isUuid(sp.prix) ? (products.find((p) => p.id === sp.prix) ?? null) : null

  // main photos of my materials; documents only for the open one (the catalogue's and mine)
  const none = { data: [] as unknown[] }
  const [{ data: photoData }, { data: catalogueDocData }, { data: myDocData }] = await Promise.all([
    myMaterialIds.length ? sb().from('material_images').select('id, material_id').eq('is_primary', true).in('material_id', myMaterialIds) : none,
    open ? sb().from('material_documents').select('id, material_id, title, mime, size_bytes').is('supplier_id', null).eq('material_id', open.material_id) : none,
    open
      ? sb().from('material_documents').select('id, material_id, title, mime, size_bytes').eq('supplier_id', session.supplierId).eq('material_id', open.material_id)
      : none,
  ])
  const photoOf = new Map(((photoData ?? []) as { id: number; material_id: string }[]).map((p) => [p.material_id, p.id]))
  const catalogueDocs = (catalogueDocData ?? []) as DocRow[]
  const myDocs = (myDocData ?? []) as DocRow[]

  const available = ((catalogueData ?? []) as CatalogueItem[]).filter((m) => !mine.has(m.id))
  const tree = asTree(categories.filter((c) => c.is_active))
  const parentOf = (categoryId: string) => categories.find((c) => c.id === categoryId)?.parent_id ?? categoryId

  // a material's state: the pending offer if any, else the validated one, else the last refused one (a supplier whose
  // offer was refused sees «refused», not «no price yet»)
  const currentPrice = (materialId: string) =>
    prices.find((p) => p.material_id === materialId && p.status === 'pending') ??
    prices.find((p) => p.material_id === materialId && p.status === 'validated') ??
    prices.find((p) => p.material_id === materialId && p.status === 'refused') ??
    null
  const govName = (code: string | null) => (code ? nameOf(locale, governorates.find((g) => g.code === code)) : t.common.national)
  const priceLabel = (status: string) => (t.prices.status as Record<string, string>)[status] ?? status
  const historyMax = Math.min(prices.length, Math.max(HISTORY_STEP, Number.parseInt(sp.h ?? '', 10) || HISTORY_STEP))

  return (
    <>
      <DoorHead title={k.refPrices} lead={t.v4espaces.catalogue.refLead}>
        <SheetOpen target={ADD_MATERIAL} className="es-btn es-btn-yellow es-btn-sm">
          {t.common.add}
        </SheetOpen>
      </DoorHead>
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <TabLinks
        label={v.partner.doors.catalogue}
        tabs={[
          { href: `/${locale}/fournisseur/articles`, label: k.title, on: false },
          { href: base, label: k.refPrices, on: true },
          { href: `/${locale}/fournisseur/vitrine`, label: v.home.doors.page, on: false },
        ]}
      />
      {!active && <p className="es-note is-warn">{t.portal.needActive}</p>}

      {/* my materials: a card opens its sheet */}
      {products.length === 0 ? (
        <Empty icon="bricks" title={t.portal.emptyProducts} />
      ) : (
        <div className="es-grid" id="my-products">
          {products.map((p) => {
            const price = currentPrice(p.material_id)
            const status = p.materials?.status ?? 'validated'
            const inCatalogue = status === 'validated'
            const photo = photoOf.get(p.material_id)
            return (
              <PhotoCard
                key={p.id}
                href={`${base}?prix=${p.id}`}
                keepScroll
                src={photo !== undefined ? `/api/files/photo/${photo}` : null}
                fallback="bricks"
                title={nameOf(locale, p.materials)}
                sub={`${p.materials ? ltr(p.materials.ref) : ''} · ${(t.prices.availability as Record<string, string>)[p.availability] ?? p.availability}`}
                badge={
                  !inCatalogue ? (
                    <Pill tone={status === 'refused' ? 'bad' : 'hot'}>{status === 'refused' ? t.portal.materialRefused : t.portal.materialPending}</Pill>
                  ) : price ? (
                    <Pill tone={PRICE_TONE[price.status as keyof typeof PRICE_TONE]}>{priceLabel(price.status)}</Pill>
                  ) : undefined
                }
              >
                {price ? (
                  <PriceTag amount={price.amount} unit={price.unit_code} tax={price.tax_mode} locale={locale} units={units} strong />
                ) : (
                  inCatalogue && <small>{t.portal.noPrice}</small>
                )}
              </PhotoCard>
            )
          })}
        </div>
      )}

      {/* what I offered, and the team's answer */}
      <section className="mt-4" aria-labelledby="price-history-title" id="price-history">
        <div className="es-sec-h">
          <h2 id="price-history-title">{t.portal.historyTitle}</h2>
        </div>
        {prices.length === 0 ? (
          <p className="text-sm text-muted">{t.portal.historyEmpty}</p>
        ) : (
          <ul className="es-rows">
            {prices.slice(0, historyMax).map((p) => (
              <li key={p.id} className="es-row" style={{ gridTemplateColumns: '1fr auto', opacity: p.status === 'superseded' || p.status === 'refused' ? 0.7 : 1 }}>
                <span className="es-row-txt">
                  <b>{nameOf(locale, p.materials)}</b>
                  <small>
                    {formatDate(p.proposed_at)} · {govName(p.governorate_code)}
                    {p.decision_note ? ` · ${p.decision_note}` : ''}
                  </small>
                  <PriceTag amount={p.amount} unit={p.unit_code} tax={p.tax_mode} locale={locale} units={units} />
                </span>
                <Pill tone={PRICE_TONE[p.status as keyof typeof PRICE_TONE]}>{priceLabel(p.status)}</Pill>
              </li>
            ))}
          </ul>
        )}
        {prices.length > historyMax && (
          <div className="mt-3 grid justify-items-center">
            <Link href={`${base}?h=${historyMax + HISTORY_STEP}#price-history`} scroll={false} className="es-btn es-btn-line es-btn-sm">
              {k.more}
            </Link>
          </div>
        )}
      </section>

      {/* one material's sheet: its price, its documents, take it off */}
      {open && (
        <Sheet key={open.id} id="material-sheet" param="prix" title={nameOf(locale, open.materials)} kicker={open.materials ? ltr(open.materials.ref) : undefined} closeLabel={v.frame.close} wide>
          {(() => {
            const status = open.materials?.status ?? 'validated'
            const inCatalogue = status === 'validated'
            const price = currentPrice(open.material_id)
            return (
              <div className="es-stack">
                {!inCatalogue && (
                  <p className={`es-note ${status === 'refused' ? 'is-bad' : 'is-warn'}`}>
                    {status === 'refused' ? t.portal.materialRefused : t.portal.materialPending}
                    {open.materials?.status_note ? ` · ${t.portal.decisionNote}: ${open.materials.status_note}` : ''}
                  </p>
                )}
                {price && (
                  <div className="es-reply" id="material-price-now">
                    <PriceTag amount={price.amount} unit={price.unit_code} tax={price.tax_mode} locale={locale} units={units} strong />
                    <Pill tone={PRICE_TONE[price.status as keyof typeof PRICE_TONE]}>{priceLabel(price.status)}</Pill>
                    {price.decision_note && <p className="es-words">{price.decision_note}</p>}
                  </div>
                )}

                {active && inCatalogue && (
                  <form action={proposePriceAction} className="es-form" id="material-price-form" aria-label={t.portal.proposePrice}>
                    <h3 className="es-kicker">
                      <span className="es-brick" aria-hidden="true" />
                      {t.portal.proposePrice}
                    </h3>
                    <p className="es-words">{t.portal.proposeHint}</p>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="material_id" value={open.material_id} />
                    <PriceFields
                      locale={locale}
                      t={t}
                      units={unitsFor(units, open.materials?.unit_code ?? 'U', conversions, open.material_id)}
                      governorates={governorates}
                      defaultUnit={open.materials?.unit_code ?? 'U'}
                      idPrefix={`pp-${open.id}`}
                      withTransport
                      withValidTo
                      // the price card (26/11/2026): the supplier writes the pack, the minimum quantity and the fitting
                      withCard
                      allUnits={units}
                    />
                    <button type="submit" className="es-btn es-btn-yellow es-btn-block">
                      {t.portal.proposePrice}
                    </button>
                  </form>
                )}

                <details className="es-more" id="material-documents">
                  <summary className="es-btn es-btn-line es-btn-sm">
                    {t.materials.documents} <span className="num">{ltr(formatNumber(catalogueDocs.length + myDocs.length))}</span>
                  </summary>
                  <div className="es-stack">
                    {catalogueDocs.map((d) => (
                      <div key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                        <DocumentLink doc={d} />
                        <small className="es-words">{t.materials.fromCatalogue}</small>
                      </div>
                    ))}
                    {myDocs.map((d) => (
                      <div key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                        <DocumentLink doc={d} />
                        <form action={deleteProductDocumentAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="document_id" value={d.id} />
                          <button type="submit" className="es-btn es-btn-ghost es-btn-sm">
                            {t.common.remove}
                          </button>
                        </form>
                      </div>
                    ))}
                    {catalogueDocs.length + myDocs.length === 0 && <p className="es-words">{t.materials.noDocuments}</p>}
                    <form action={uploadProductDocumentAction} className="es-form" encType="multipart/form-data">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="material_id" value={open.material_id} />
                      <div className="es-form-row">
                        <label className="es-field">
                          <span>{t.materials.documentTitle}</span>
                          <input id={`pd-${open.id}-title`} name="title" maxLength={120} className="es-input" />
                        </label>
                        <label className="es-field">
                          <span>{t.common.file}</span>
                          <input id={`pd-${open.id}-file`} type="file" name="file" required accept="application/pdf,image/jpeg,image/png" className="es-input" />
                        </label>
                      </div>
                      <small className="es-words">{t.materials.documentsHint}</small>
                      <button type="submit" className="es-btn es-btn-ink es-btn-sm">
                        {t.materials.addDocument}
                      </button>
                    </form>
                  </div>
                </details>

                <form action={removeProductAction} id="material-remove">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="product_id" value={open.id} />
                  <button type="submit" className="es-btn es-btn-ghost es-btn-sm">
                    {t.portal.removeProduct}
                  </button>
                </form>
              </div>
            )
          })()}
        </Sheet>
      )}

      {active && (
        <div className="mt-3 flex justify-center">
          <SheetOpen target={NEW_MATERIAL} className="es-btn es-btn-ghost es-btn-sm">
            {t.portal.proposeMaterial}
          </SheetOpen>
        </div>
      )}

      {/* the one main action: a material in one short form */}
      <Sheet id={ADD_MATERIAL} title={t.portal.addProduct} kicker={t.prices.historyNote} closeLabel={v.frame.close}>
        <form action={addProductAction} className="es-form" id="add-material">
          <input type="hidden" name="locale" value={locale} />
          <label className="es-field">
            <span>{t.prices.material}</span>
            <select id="ap-material" name="material_id" required defaultValue="" className="es-input">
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
          </label>
          <div className="es-form-row">
            <label className="es-field">
              <span>{t.portal.availability}</span>
              <select id="ap-availability" name="availability" defaultValue="in_stock" className="es-input">
                {(['in_stock', 'on_order', 'unavailable'] as const).map((a) => (
                  <option key={a} value={a}>
                    {t.prices.availability[a]}
                  </option>
                ))}
              </select>
            </label>
            <label className="es-field">
              <span>{t.prices.leadTime}</span>
              <input id="ap-lead" name="lead_time_days" type="number" min={0} max={365} inputMode="numeric" dir="ltr" className="es-input" />
            </label>
          </div>
          <button type="submit" className="es-btn es-btn-yellow es-btn-block">
            {t.common.add}
          </button>
        </form>
      </Sheet>

      {/* a material that is not in the list yet: proposed to the team */}
      {active && (
        <Sheet id={NEW_MATERIAL} title={t.portal.proposeMaterial} kicker={t.portal.proposeMaterialHint} closeLabel={v.frame.close}>
          <form action={proposeMaterialAction} className="es-form">
            <input type="hidden" name="locale" value={locale} />
            <label className="es-field">
              <span>{t.materials.nameAr}</span>
              <input id="pm-name-ar" name="name_ar" dir="rtl" lang="ar" required minLength={2} maxLength={160} className="es-input" />
            </label>
            <label className="es-field">
              <span>{t.materials.nameFr}</span>
              <input id="pm-name-fr" name="name_fr" dir="ltr" lang="fr" required minLength={2} maxLength={160} className="es-input" />
            </label>
            <div className="es-form-row">
              <label className="es-field">
                <span>{t.materials.category}</span>
                <select id="pm-category" name="category_id" required defaultValue="" className="es-input">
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
              </label>
              <label className="es-field">
                <span>{t.materials.unit}</span>
                <select id="pm-unit" name="unit_code" required defaultValue="" className="es-input">
                  <option value="" disabled>
                    —
                  </option>
                  {units.map((u) => (
                    <option key={u.code} value={u.code}>
                      {nameOf(locale, u)} ({u.symbol})
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="es-form-row">
              <label className="es-field">
                <span>{t.materials.brand}</span>
                <input id="pm-brand" name="brand" maxLength={80} className="es-input" />
              </label>
              <label className="es-field">
                <span>{t.materials.manufacturer}</span>
                <input id="pm-manufacturer" name="manufacturer" maxLength={80} className="es-input" />
              </label>
            </div>
            <label className="es-field">
              <span>{locale === 'fr' ? t.materials.descriptionFr : t.materials.descriptionAr}</span>
              <textarea id="pm-description" name={locale === 'fr' ? 'description_fr' : 'description_ar'} dir={locale === 'fr' ? 'ltr' : 'rtl'} lang={locale} rows={2} maxLength={600} className="es-input" />
            </label>
            <button type="submit" className="es-btn es-btn-ink">
              {t.portal.proposeSubmit}
            </button>
          </form>
        </Sheet>
      )}
    </>
  )
}
