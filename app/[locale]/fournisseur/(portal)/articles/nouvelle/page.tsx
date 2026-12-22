import FrenchFields from '@/components/FrenchFields'
import { StayForm, StayToast } from '@/components/PartnerPageLive'
import { DoorHead } from '@/components/espaces/kit'
import { Banner, Card, Field, btnPrimary } from '@/components/ui'
import { saveArticleAction } from '@/lib/actions/articles'
import { stayEspaceAction } from '@/lib/actions/esp-partenaire'
import { requireSupplier } from '@/lib/auth'
import { getChoiceCategories } from '@/lib/choice-queries'
import { getPartnerState } from '@/lib/esp-partenaire-queries'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ep } from '@/lib/i18n/esp-partenaire'
import { ARTICLE_AVAILABILITIES, BUILD_STAGES, SUPPLY_MODES, partnerSpaceOf } from '@/lib/partners'
import { getSupplierCatalogs } from '@/lib/portfolio-queries'
import { redirect } from 'next/navigation'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: ep(toLocale((await params).locale)).items.detailedTitle }
}

/**
 * P3 — «زيد قطعة بكلّ التفاصيل»: نفس الاستمارة الكاملة متاع قبل (نمط التوريد، التوفّر، التوصيل، مرحلة البناء،
 * العائلة، الوصف، النسخة الفرنسية) في شاشتها. القطعة تمشي للفريق، والشاشة الجاية صفحتها (التصاور).
 */
export default async function NewDetailedArticlePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const c = t.choices
  const n = t.nav
  const e = ep(locale).items
  const session = await requireSupplier(locale, { house: true })
  const portal = `/${locale}/fournisseur`
  const [st, categories, catalogs] = await Promise.all([getPartnerState(session.supplierId, portal), getChoiceCategories(false), getSupplierCatalogs(session.supplierId)])
  if (partnerSpaceOf(st.trade) !== 'supplier') redirect(portal)
  const full = st.itemsMax !== null && st.items >= st.itemsMax
  // the optional fields, named on the one line that folds them
  const extra = [n.catalogSelect, n.stageLabel, n.deliveryNoteLabel, c.family, c.description].join(locale === 'fr' ? ', ' : '، ')

  return (
    <>
      {/* compact (manager 09/12/2026): one head row; what an item needs stays open, the optional fields fold under one line */}
      <DoorHead title={e.detailedTitle} />
      <Card>
        {full ? (
          <Banner tone="info">{t.err.article_limit}</Banner>
        ) : (
          <StayForm id="detailed-item" name="item_full" stay={stayEspaceAction} action={saveArticleAction} className="grid gap-3 sm:grid-cols-2">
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
            <details id="a-more" className="rounded-xl border border-line bg-canvas px-3 sm:col-span-2">
              <summary className="min-h-11 cursor-pointer truncate py-2.5 text-sm font-semibold text-ink">
                {extra} <span className="text-xs font-normal text-muted">({t.common.optional})</span>
              </summary>
              <div className="grid gap-3 pb-3 sm:grid-cols-2">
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
                <Field label={n.stageLabel} optional={t.common.optional}>
                  <select id="a-stage" name="stage_code" defaultValue="" className="ui-input">
                    <option value="">—</option>
                    {BUILD_STAGES.map((s) => (
                      <option key={s} value={s}>
                        {n.stages[s]}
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
                <FrenchFields t={t} className="bg-white sm:col-span-2">
                  <Field label={t.common.frenchVersion.name}>
                    <input id="a-name-fr" name="name_fr" minLength={2} maxLength={120} dir="ltr" lang="fr" className="ui-input" />
                  </Field>
                  <Field label={t.common.frenchVersion.description}>
                    <textarea id="a-description-fr" name="description_fr" rows={3} maxLength={1200} dir="ltr" lang="fr" className="ui-input" />
                  </Field>
                </FrenchFields>
              </div>
            </details>
            <div className="sm:col-span-2">
              <button type="submit" className={btnPrimary}>
                {c.add}
              </button>
            </div>
          </StayForm>
        )}
      </Card>
      <StayToast close={t.safhati.packs.close} />
    </>
  )
}
