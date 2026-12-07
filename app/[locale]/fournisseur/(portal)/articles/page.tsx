import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { Banner, Card, Empty, Field, Flash, PageHeader, Pill, btnDanger, btnGhost, btnPrimary, btnSmall, tdCls } from '@/components/ui'
import FrenchFields from '@/components/FrenchFields'
import { saveArticleAction, setArticleArchivedAction } from '@/lib/actions/articles'
import { createCatalogAction, deleteCatalogAction } from '@/lib/actions/portfolio'
import { requireSupplier } from '@/lib/auth'
import { coversOf, getChoiceCategories, getMyArticles } from '@/lib/choice-queries'
import { articleAllowance } from '@/lib/choices'
import { formatMoney, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getPackSettings, getRunningPack } from '@/lib/partner-queries'
import { ARTICLE_AVAILABILITIES, BUILD_STAGES, SUPPLY_MODES, catalogAllowance } from '@/lib/partners'
import { getSupplierCatalogs } from '@/lib/portfolio-queries'
import { fileImage } from '@/lib/file-image'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).choices.myTitle }
}

/**
 * «قطعي في الكاتالوج» — ما يعرضه الشريك ليختاره الحريف (المرحلة 2).
 * العدد محدود بباكه. كلّ قطعة جديدة أو معدَّلة تنتظر مصادقة الفريق.
 */
export default async function MyArticlesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.choices
  const session = await requireSupplier(locale)
  const base = `/${locale}/fournisseur/articles`

  const [articles, categories, pack, settings, catalogs] = await Promise.all([
    getMyArticles(session.supplierId),
    getChoiceCategories(false),
    getRunningPack(session.supplierId),
    getPackSettings(),
    getSupplierCatalogs(session.supplierId),
  ])
  const covers = await coversOf(articles.map((a) => a.id))
  const allowed = articleAllowance(pack, settings.free_articles)
  const maxCatalogs = catalogAllowance(pack)
  const shown = articles.filter((a) => a.status !== 'archived').length
  const n = t.nav
  const category = (code: string) => categories.find((x) => x.code === code)
  const tone = { pending: 'amber', published: 'green', refused: 'red', archived: 'gray' } as const

  return (
    <>
      <PageHeader title={c.myTitle} lede={c.myLede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {!pack && (
        <div className="mb-4">
          <Banner tone="warn">{t.partners.notVisible}</Banner>
        </div>
      )}

      <Card title={n.catalogsTitle} hint={`${n.catalogsHint} (${formatQuantity(catalogs.length)} / ${formatQuantity(maxCatalogs)})`} className="mb-5">
        {catalogs.length > 0 && (
          <ul id="supplier-catalogs" className="mb-4 flex flex-wrap gap-2">
            {catalogs.map((cat) => (
              <li key={cat.id} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-sm">
                <span className="font-semibold text-ink">{locale === 'fr' && cat.name_fr ? cat.name_fr : cat.name}</span>
                <form action={deleteCatalogAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={cat.id} />
                  <button type="submit" className="text-xs font-semibold text-bad hover:underline">
                    ×
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        {catalogs.length < maxCatalogs && (
          <form action={createCatalogAction} className="grid gap-3 sm:grid-cols-3">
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
          </form>
        )}
      </Card>

      <Card
        hint={`${c.count}: ${formatQuantity(shown)} · ${c.allowed}: ${formatQuantity(allowed)}`}
      >
        {articles.length === 0 ? (
          <Empty>{c.noArticles}</Empty>
        ) : (
          <div className="table-wrap">
            <table id="my-articles">
              <thead>
                <tr>
                  <th className="ui-th">{c.name}</th>
                  <th className="ui-th">{c.category}</th>
                  <th className="ui-th">{c.price}</th>
                  <th className="ui-th">{t.common.status}</th>
                  <th className="ui-th"></th>
                </tr>
              </thead>
              <tbody>
                {articles.map((a) => {
                  const cat = category(a.category_code)
                  return (
                    <tr key={a.id} className={a.status === 'archived' ? 'text-muted' : ''}>
                      <td className="ui-td">
                        <span className="flex items-center gap-3">
                          <span className="block h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-surface-2">
                            {covers.get(a.id) && (
                              // eslint-disable-next-line @next/next/no-img-element -- صورة صاحبها، تُقرأ من /api/files بعد فحص الجلسة
                              <img {...fileImage(`/api/files/partner/${covers.get(a.id)}`, 'thumb')} alt="" loading="lazy" className="h-full w-full object-cover" />
                            )}
                          </span>
                          <span>
                            <Link href={`${base}/${a.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                              {a.name}
                            </Link>
                            <span className="num block text-xs text-muted">{ltr(a.ref)}</span>
                          </span>
                        </span>
                      </td>
                      <td className="ui-td">{nameOf(locale, cat)}</td>
                      <td className={`${tdCls} num`}>
                        {formatMoney(a.price, locale)} <span className="text-xs text-muted">{cat ? c.unit[cat.quantity_mode] : ''}</span>
                        <AmountWords amount={a.price} locale={locale} />
                      </td>
                      <td className="ui-td">
                        <Pill tone={tone[a.status]}>{c.statuses[a.status]}</Pill>
                        {a.status === 'refused' && a.refuse_reason && (
                          <span className="mt-1 block text-xs text-bad">
                            {c.refusedBecause}: {a.refuse_reason}
                          </span>
                        )}
                      </td>
                      <td className="ui-td">
                        <form action={setArticleArchivedAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="to" value={a.status === 'archived' ? 'pending' : 'archived'} />
                          <button type="submit" className={`${a.status === 'archived' ? btnGhost : btnDanger} ${btnSmall}`}>
                            {a.status === 'archived' ? c.restore : c.archive}
                          </button>
                        </form>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title={c.add} className="mt-5">
        {shown >= allowed ? (
          <Banner tone="info">{t.err.article_limit}</Banner>
        ) : (
          <form action={saveArticleAction} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <Field label={c.name}>
              <input id="a-name" name="name" required minLength={2} maxLength={120} className="ui-input" />
            </Field>
            <Field label={c.category}>
              <select id="a-category" name="category_code" required defaultValue="" className="ui-input">
                <option value="" disabled>
                  —
                </option>
                {categories
                  .filter((x) => x.is_active)
                  .map((x) => (
                    <option key={x.code} value={x.code}>
                      {`${nameOf(locale, x)} — ${c.unit[x.quantity_mode]}`}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label={c.price} hint={c.priceHint}>
              <input id="a-price" name="price" inputMode="decimal" dir="ltr" required placeholder="0,000" className="ui-input" />
            </Field>
            <Field label={n.catalogSelect} optional={t.common.optional}>
              <select id="a-catalog" name="catalog_id" defaultValue="" className="ui-input">
                <option value="">{n.catalogNone}</option>
                {catalogs.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {locale === 'fr' && cat.name_fr ? cat.name_fr : cat.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={n.supplyModeLabel}>
              <select id="a-supply-mode" name="supply_mode" defaultValue="supply_only" className="ui-input">
                {SUPPLY_MODES.map((m) => (
                  <option key={m} value={m}>
                    {n.rfqModes[m]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={n.availabilityLabel}>
              <select id="a-availability" name="availability" defaultValue="in_stock" className="ui-input">
                {ARTICLE_AVAILABILITIES.map((av) => (
                  <option key={av} value={av}>
                    {n.availabilities[av]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={n.stageLabel} optional={t.common.optional}>
              <select id="a-stage" name="stage_code" defaultValue="" className="ui-input">
                <option value="">—</option>
                {BUILD_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {n.stages[st]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={n.deliveryNoteLabel} optional={t.common.optional}>
              <input id="a-delivery" name="delivery_note" maxLength={160} className="ui-input" />
            </Field>
            <div className="sm:col-span-2">
              <Field label={c.family} optional={t.common.optional} hint={c.familyHint}>
                <input id="a-family" name="family" maxLength={60} className="ui-input" />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label={c.description} optional={t.common.optional} hint={c.descriptionHint}>
                <textarea id="a-description" name="description" rows={3} maxLength={1200} className="ui-input" />
              </Field>
            </div>
            <FrenchFields t={t} className="sm:col-span-2">
              <Field label={t.common.frenchVersion.name}>
                <input id="a-name-fr" name="name_fr" minLength={2} maxLength={120} dir="ltr" lang="fr" className="ui-input" />
              </Field>
              <Field label={t.common.frenchVersion.description}>
                <textarea id="a-description-fr" name="description_fr" rows={3} maxLength={1200} dir="ltr" lang="fr" className="ui-input" />
              </Field>
            </FrenchFields>
            <div className="sm:col-span-2">
              <button type="submit" className={btnPrimary}>
                {c.add}
              </button>
            </div>
          </form>
        )}
      </Card>
    </>
  )
}
