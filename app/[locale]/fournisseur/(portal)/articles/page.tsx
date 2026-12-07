import AmountWords from '@/components/AmountWords'
import Icon from '@/components/Icon'
import Link from 'next/link'
import { StayForm, StayToast } from '@/components/PartnerPageLive'
import PhotoPick from '@/components/partenaire/PhotoPick'
import { Banner, Card, Empty, Field, Flash, PageHeader, Pill, btnDanger, btnGhost, btnGold, btnPrimary, btnSmall, tdCls } from '@/components/ui'
import { setArticleArchivedAction } from '@/lib/actions/articles'
import { draftItemAction, itemPriceAction, publishItemAction, quickDraftItemAction, quickItemAction, stayEspaceAction } from '@/lib/actions/esp-partenaire'
import { createCatalogAction, deleteCatalogAction } from '@/lib/actions/portfolio'
import { requireSupplier } from '@/lib/auth'
import { coversOf, getChoiceCategories, getMyArticles } from '@/lib/choice-queries'
import { ITEM_TONE, itemNextState } from '@/lib/esp-partenaire'
import { getPartnerState } from '@/lib/esp-partenaire-queries'
import { fileImage } from '@/lib/file-image'
import { formatMoney, formatNumber, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ep, withEspMessages } from '@/lib/i18n/esp-partenaire'
import { fill } from '@/lib/lbina-text'
import { catalogAllowance, partnerSpaceOf } from '@/lib/partners'
import { getSupplierCatalogs } from '@/lib/portfolio-queries'
import { redirect } from 'next/navigation'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).choices.myTitle }
}

/**
 * P3 «قطعي ونماذجي» للمزوّد (07/12/2026، «استوديو التصميم»): «زيد قطعة جديدة في 30 ثانية» في الراس — تصويرة، اسم،
 * الصنف بوحدتو، السوم — «انشر في الكاتالوج» (تمشي للفريق) ولّا «خلّيها مسودّة» (عندو برك). تحتها القائمة بالصورة
 * والسوم والحالة (منشورة · مسودّة · قيد المراجعة · مردودة) مع تعديل فوري للسوم والحالة.
 *
 * حدّ الباك (articleAllowance) يتحسب على القطع موش المسحوبة — المسودّة تاخذ بلاصة. السوم الجديد يمرّ على الفريق.
 * الوحدة هي وحدة الصنف (quantity_mode): الحريف يحسب الكمّية × السوم في «مشروعي» بنفس الوحدة.
 */
export default async function MyArticlesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.choices
  const n = t.nav
  const e = ep(locale).items
  const session = await requireSupplier(locale)
  const portal = `/${locale}/fournisseur`
  const base = `${portal}/articles`

  const [st, articles, categories, catalogs] = await Promise.all([getPartnerState(session.supplierId, portal), getMyArticles(session.supplierId), getChoiceCategories(false), getSupplierCatalogs(session.supplierId)])
  // المعماري والبنك ما عندهمش كاتالوج قطع: بابهم يمشي للنماذج ولّا ملفّ الأعمال
  if (partnerSpaceOf(st.trade) !== 'supplier') redirect(portal)
  const covers = await coversOf(articles.map((a) => a.id))
  const maxCatalogs = catalogAllowance(st.pack)
  const category = (code: string) => categories.find((x) => x.code === code)
  const full = st.itemsMax !== null && st.items >= st.itemsMax
  const quota = st.itemsMax === null ? fill(e.quotaFree, { x: formatNumber(st.items) }) : fill(e.quota, { x: formatNumber(st.items), y: formatNumber(st.itemsMax) })
  // المسحوبة في الآخر
  const rows = [...articles].sort((a, b) => Number(a.status === 'archived') - Number(b.status === 'archived'))

  return (
    <>
      <PageHeader title={fill(e.title, { n: formatNumber(st.items) })} lede={e.reviewNote} />
      <Flash ok={sp.ok} err={sp.err} t={withEspMessages(t, locale)} />
      {!st.pack && (
        <div className="mb-4">
          <Banner tone="warn">{t.partners.notVisible}</Banner>
        </div>
      )}

      {/* + زيد قطعة جديدة في 30 ثانية */}
      <section id="quick" className="mb-5 scroll-mt-28 rounded-[20px] border-[1.5px] border-[#f2d77e] bg-gold-soft p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="display text-base font-bold text-ink">{e.quickTitle}</h2>
            <p className="text-xs leading-6 text-ink-soft">{e.quickLede}</p>
          </div>
          <p id="items-quota" className={`num rounded-full px-3 py-1 text-xs font-bold ${full ? 'bg-bad-soft text-bad' : 'bg-white text-ink'}`}>
            {ltr(quota)}
          </p>
        </div>
        {full ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] bg-white px-4 py-3">
            <p className="text-sm text-ink-soft">{e.full}</p>
            <Link id="items-upgrade" href={`${portal}/abonnement/packs`} className={`${btnGold} ${btnSmall}`}>
              {e.upgrade}
            </Link>
          </div>
        ) : (
          <StayForm id="quick-item" name="item" stay={stayEspaceAction} action={quickItemAction} className="grid gap-2.5">
            <input type="hidden" name="locale" value={locale} />
            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2.5 lg:grid-cols-[auto_minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_auto]">
              <PhotoPick id="q-photo" name="photo" label={e.photoAdd} icon={<Icon name="camera" className="size-5" />} />
              <input id="q-name" name="name" required minLength={2} maxLength={120} aria-label={e.name} placeholder={e.nameExample} className="ui-input min-h-12" />
              <select id="q-category" name="category_code" required defaultValue="" aria-label={e.unit} className="ui-input col-span-2 min-h-12 lg:col-span-1">
                <option value="" disabled>
                  {e.unit}
                </option>
                {categories
                  .filter((x) => x.is_active)
                  .map((x) => (
                    <option key={x.code} value={x.code}>
                      {`${nameOf(locale, x)} — ${c.unit[x.quantity_mode]}`}
                    </option>
                  ))}
              </select>
              <input id="q-price" name="price" required inputMode="decimal" dir="ltr" aria-label={e.price} placeholder={e.price} className="ui-input col-span-2 min-h-12 lg:col-span-1" />
              <button type="submit" id="q-publish" className={`${btnPrimary} col-span-2 min-h-12 lg:col-span-1`}>
                {e.publish}
              </button>
            </div>
            <p className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-soft">
              <span>{e.reviewNote}</span>
              <button type="submit" id="q-draft" data-do="item_draft" formAction={quickDraftItemAction} className="font-semibold text-ink underline underline-offset-4">
                {e.draft}
              </button>
            </p>
          </StayForm>
        )}
      </section>

      {/* القائمة: الصورة، الصنف، السوم، الحالة — وتعديل فوري */}
      <Card className="scroll-mt-28">
        <div id="list" className="scroll-mt-28" />
        {rows.length === 0 ? (
          <Empty>{e.empty}</Empty>
        ) : (
          <div className="table-wrap">
            <table id="my-articles">
              <thead>
                <tr>
                  <th className="ui-th">{e.colItem}</th>
                  <th className="ui-th">{e.colCategory}</th>
                  <th className="ui-th">{e.colPrice}</th>
                  <th className="ui-th">{e.colState}</th>
                  <th className="ui-th">{e.colEdit}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const cat = category(a.category_code)
                  const toPublish = itemNextState(a.status, 'publish')
                  const toDraft = itemNextState(a.status, 'draft')
                  const archived = a.status === 'archived'
                  return (
                    <tr key={a.id} id={`row-${a.id}`} className={`scroll-mt-28 ${archived ? 'text-muted' : ''}`}>
                      <td className="ui-td">
                        <span className="flex items-center gap-3">
                          <span className="block size-12 shrink-0 overflow-hidden rounded-[12px] bg-surface-2">
                            {covers.get(a.id) && (
                              // eslint-disable-next-line @next/next/no-img-element -- صورة صاحبها، تُقرأ من /api/files بعد فحص الجلسة
                              <img {...fileImage(`/api/files/partner/${covers.get(a.id)}`, 'thumb')} alt="" loading="lazy" className="size-full object-cover" />
                            )}
                          </span>
                          <span className="min-w-0">
                            <Link href={`${base}/${a.id}`} className="font-semibold text-ink underline-offset-4 hover:underline">
                              <bdi>{a.name}</bdi>
                            </Link>
                            <span className="num block text-xs text-muted">{ltr(a.ref)}</span>
                          </span>
                        </span>
                      </td>
                      <td className="ui-td">{nameOf(locale, cat)}</td>
                      <td className={`${tdCls} num`}>
                        <strong>{formatMoney(a.price, locale)}</strong> <span className="text-xs text-muted">{cat ? c.unit[cat.quantity_mode] : ''}</span>
                        <AmountWords amount={a.price} locale={locale} />
                      </td>
                      <td className="ui-td">
                        <Pill tone={ITEM_TONE[a.status]}>{e.states[a.status]}</Pill>
                        {a.status === 'refused' && a.refuse_reason && (
                          <span className="mt-1 block text-xs text-bad">
                            {e.refusedBecause}: {a.refuse_reason}
                          </span>
                        )}
                      </td>
                      <td className="ui-td">
                        {archived ? (
                          <StayForm name="item_archive" stay={stayEspaceAction} action={setArticleArchivedAction}>
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="id" value={a.id} />
                            <input type="hidden" name="to" value="pending" />
                            <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                              {c.restore}
                            </button>
                          </StayForm>
                        ) : (
                          <div className="grid min-w-56 gap-2">
                            {/* السوم: سطر واحد، يمرّ على الفريق */}
                            <StayForm name="item_price" stay={stayEspaceAction} action={itemPriceAction} className="flex items-center gap-1.5">
                              <input type="hidden" name="locale" value={locale} />
                              <input type="hidden" name="id" value={a.id} />
                              <input name="price" required inputMode="decimal" dir="ltr" aria-label={e.newPrice} defaultValue={String(a.price)} className="ui-input num min-h-9 w-28 py-1 text-sm" />
                              <button type="submit" className={`${btnGhost} ${btnSmall}`} title={e.priceNote}>
                                {e.savePrice}
                              </button>
                            </StayForm>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {toPublish && (
                                <StayForm name="item_publish" stay={stayEspaceAction} action={publishItemAction}>
                                  <input type="hidden" name="locale" value={locale} />
                                  <input type="hidden" name="id" value={a.id} />
                                  <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
                                    {e.toPublish}
                                  </button>
                                </StayForm>
                              )}
                              {toDraft && (
                                <StayForm name="item_to_draft" stay={stayEspaceAction} action={draftItemAction}>
                                  <input type="hidden" name="locale" value={locale} />
                                  <input type="hidden" name="id" value={a.id} />
                                  <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                                    {e.toDraft}
                                  </button>
                                </StayForm>
                              )}
                              <Link href={`${base}/${a.id}`} className={`${btnGhost} ${btnSmall}`}>
                                {e.details}
                              </Link>
                              <StayForm name="item_archive" stay={stayEspaceAction} action={setArticleArchivedAction}>
                                <input type="hidden" name="locale" value={locale} />
                                <input type="hidden" name="id" value={a.id} />
                                <input type="hidden" name="to" value="archived" />
                                <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                                  {c.archive}
                                </button>
                              </StayForm>
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* أكثر: قطعة بكلّ التفاصيل، أسعاري لمكتبة الفريق، مشاريعي المرجعية */}
      <nav aria-label={e.more} className="mt-5 flex flex-wrap gap-2">
        {!full && (
          <Link id="to-detailed" href={`${base}/nouvelle`} className={btnGhost}>
            {e.detailed}
          </Link>
        )}
        <Link href={`${portal}/produits`} className={btnGhost}>
          {e.prices}
        </Link>
        <Link href={`${portal}/projets`} className={btnGhost}>
          {e.refProjects}
        </Link>
      </nav>

      {/* كاتالوغاتي: تجميع القطع (الباك يحدّد العدد) */}
      <Card title={e.catalogsTitle} hint={`${n.catalogsHint} (${formatQuantity(catalogs.length)} / ${formatQuantity(maxCatalogs)})`} className="mt-5">
        {catalogs.length > 0 && (
          <ul id="supplier-catalogs" className="mb-4 flex flex-wrap gap-2">
            {catalogs.map((cat) => (
              <li key={cat.id} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-sm">
                <span className="font-semibold text-ink">{locale === 'fr' && cat.name_fr ? cat.name_fr : cat.name}</span>
                <StayForm name="catalog_remove" stay={stayEspaceAction} action={deleteCatalogAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={cat.id} />
                  <button type="submit" aria-label={t.common.remove} className="text-xs font-semibold text-bad hover:underline">
                    ×
                  </button>
                </StayForm>
              </li>
            ))}
          </ul>
        )}
        {catalogs.length < maxCatalogs && (
          <StayForm name="catalog" stay={stayEspaceAction} action={createCatalogAction} className="grid gap-3 sm:grid-cols-3">
            <input type="hidden" name="locale" value={locale} />
            <Field label={n.catalogName}>
              <input name="name" required minLength={2} maxLength={80} className="ui-input" />
            </Field>
            <Field label={n.catalogNameFr} optional={t.common.optional}>
              <input name="name_fr" dir="ltr" lang="fr" maxLength={80} className="ui-input" />
            </Field>
            <Field label={n.catalogDesc} optional={t.common.optional}>
              <input name="description" maxLength={400} className="ui-input" />
            </Field>
            <div className="sm:col-span-3">
              <button type="submit" className={btnGhost}>
                {n.catalogAdd}
              </button>
            </div>
          </StayForm>
        )}
      </Card>
      <StayToast close={t.safhati.packs.close} />
    </>
  )
}
