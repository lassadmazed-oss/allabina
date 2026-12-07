import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Banner, Card, Field, Flash, PageHeader, Pill, btnDanger, btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import FrenchFields from '@/components/FrenchFields'
import { removeArticlePhotoAction, saveArticleAction, uploadArticlePhotoAction } from '@/lib/actions/articles'
import { requireSupplier } from '@/lib/auth'
import { getArticleMedia, getChoiceCategories, getMyArticle } from '@/lib/choice-queries'
import { articleSlug } from '@/lib/choices'
import { getRunningPack } from '@/lib/partner-queries'
import { ARTICLE_AVAILABILITIES, BUILD_STAGES, SUPPLY_MODES, articlePhotoAllowance } from '@/lib/partners'
import { getSupplierCatalogs } from '@/lib/portfolio-queries'
import { formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ep, withEspMessages } from '@/lib/i18n/esp-partenaire'
import { ITEM_TONE, itemNextState } from '@/lib/esp-partenaire'
import { draftItemAction, publishItemAction, stayEspaceAction } from '@/lib/actions/esp-partenaire'
import { StayForm, StayToast } from '@/components/PartnerPageLive'
import { fileImage, gridSizes } from '@/lib/file-image'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).choices.editTitle }
}

/** قطعة من كاتالوج الشريك: نصّها، ثمنها وصورها. قطعة شريكٍ آخر = غير موجودة. */
export default async function MyArticlePage({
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
  const c = t.choices
  const session = await requireSupplier(locale)
  if (!isUuid(id)) notFound()

  const [article, categories, media, pack, catalogs] = await Promise.all([
    getMyArticle(session.supplierId, id),
    getChoiceCategories(false),
    getArticleMedia(id),
    getRunningPack(session.supplierId),
    getSupplierCatalogs(session.supplierId),
  ])
  if (!article) notFound()
  const maxPhotos = articlePhotoAllowance(pack)
  const n = t.nav
  const e = ep(locale).items
  // «انشر» ولّا «رجّعها مسودّة» (P3): نفس الأفعال متاع القائمة
  const toPublish = itemNextState(article.status, 'publish')
  const toDraft = itemNextState(article.status, 'draft')

  return (
    <>
      <PageHeader
        title={article.name}
        lede={ltr(article.ref)}
        action={
          <span className="flex flex-wrap gap-2">
            {article.status === 'published' && (
              <Link href={`/${locale}/choix/${articleSlug(article.ref)}`} className={btnGhost}>
                {c.see}
              </Link>
            )}
          </span>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={withEspMessages(t, locale)} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Pill tone={ITEM_TONE[article.status]}>{e.states[article.status]}</Pill>
        {(toPublish || toDraft) && (
          <StayForm name={toPublish ? 'item_publish' : 'item_to_draft'} stay={stayEspaceAction} action={toPublish ? publishItemAction : draftItemAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={article.id} />
            <button type="submit" id="item-state" className={`${toPublish ? btnPrimary : btnGhost} ${btnSmall}`}>
              {toPublish ? e.toPublish : e.toDraft}
            </button>
          </StayForm>
        )}
        {article.status === 'refused' && article.refuse_reason && (
          <span className="text-sm text-bad">
            {c.refusedBecause}: {article.refuse_reason}
          </span>
        )}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2 lg:items-start">
        <Card title={c.editTitle} hint={c.editNote}>
          <form action={saveArticleAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={article.id} />
            <Field label={c.name}>
              <input id="a-name" name="name" required minLength={2} maxLength={120} defaultValue={article.name} className="ui-input" />
            </Field>
            <Field label={c.category}>
              <select id="a-category" name="category_code" required defaultValue={article.category_code} className="ui-input">
                {categories
                  .filter((x) => x.is_active || x.code === article.category_code)
                  .map((x) => (
                    <option key={x.code} value={x.code}>
                      {`${nameOf(locale, x)} — ${c.unit[x.quantity_mode]}`}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label={c.price} hint={c.priceHint}>
              <input id="a-price" name="price" inputMode="decimal" dir="ltr" required defaultValue={String(article.price).replace('.', ',')} className="ui-input" />
            </Field>
            <Field label={n.catalogSelect} optional={t.common.optional}>
              <select id="a-catalog" name="catalog_id" defaultValue={article.catalog_id ?? ''} className="ui-input">
                <option value="">{n.catalogNone}</option>
                {catalogs.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {locale === 'fr' && cat.name_fr ? cat.name_fr : cat.name}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={n.supplyModeLabel}>
                <select id="a-supply-mode" name="supply_mode" defaultValue={article.supply_mode ?? 'supply_only'} className="ui-input">
                  {SUPPLY_MODES.map((m) => (
                    <option key={m} value={m}>
                      {n.rfqModes[m]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={n.availabilityLabel}>
                <select id="a-availability" name="availability" defaultValue={article.availability ?? 'in_stock'} className="ui-input">
                  {ARTICLE_AVAILABILITIES.map((av) => (
                    <option key={av} value={av}>
                      {n.availabilities[av]}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={n.stageLabel} optional={t.common.optional}>
                <select id="a-stage" name="stage_code" defaultValue={article.stage_code ?? ''} className="ui-input">
                  <option value="">—</option>
                  {BUILD_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {n.stages[st]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={n.deliveryNoteLabel} optional={t.common.optional}>
                <input id="a-delivery" name="delivery_note" maxLength={160} defaultValue={article.delivery_note ?? ''} className="ui-input" />
              </Field>
            </div>
            <Field label={c.family} optional={t.common.optional} hint={c.familyHint}>
              <input id="a-family" name="family" maxLength={60} defaultValue={article.family ?? ''} className="ui-input" />
            </Field>
            <Field label={c.description} optional={t.common.optional} hint={c.descriptionHint}>
              <textarea id="a-description" name="description" rows={5} maxLength={1200} defaultValue={article.description ?? ''} className="ui-input" />
            </Field>
            <FrenchFields t={t} filled={!!(article.name_fr || article.description_fr)}>
              <Field label={t.common.frenchVersion.name}>
                <input id="a-name-fr" name="name_fr" minLength={2} maxLength={120} dir="ltr" lang="fr" defaultValue={article.name_fr ?? ''} className="ui-input" />
              </Field>
              <Field label={t.common.frenchVersion.description}>
                <textarea id="a-description-fr" name="description_fr" rows={4} maxLength={1200} dir="ltr" lang="fr" defaultValue={article.description_fr ?? ''} className="ui-input" />
              </Field>
            </FrenchFields>
            <div>
              <button type="submit" className={btnPrimary}>
                {t.common.save}
              </button>
            </div>
          </form>
        </Card>

        <Card title={c.photos} hint={`${formatQuantity(media.length)} / ${formatQuantity(maxPhotos)}`}>
          {media.length > 0 && (
            <ul id="article-photos" className="mb-4 grid grid-cols-2 gap-3">
              {media.map((m) => (
                <li key={m.id} className="overflow-hidden rounded-xl border border-line bg-surface">
                  {/* eslint-disable-next-line @next/next/no-img-element -- صورة صاحبها، تُقرأ من /api/files بعد فحص الجلسة */}
                  <img {...fileImage(`/api/files/partner/${m.id}`, 'card', gridSizes({ base: 2, lg: 4 }))} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                  <form action={removeArticlePhotoAction} className="p-2">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="media_id" value={m.id} />
                    <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                      {t.partners.remove}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          {media.length < maxPhotos ? (
            <form action={uploadArticlePhotoAction} className="grid gap-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="article_id" value={article.id} />
              <Field label={t.partners.addPhoto} hint={t.materials.photosHint}>
                <input id="a-photo" name="photo" type="file" required accept="image/jpeg,image/png,image/webp" className="ui-input" />
              </Field>
              <div>
                <button type="submit" className={btnPrimary}>
                  {t.partners.addPhoto}
                </button>
              </div>
            </form>
          ) : (
            <Banner tone="info">{t.err.photo_limit}</Banner>
          )}
        </Card>
      </div>
      <StayToast close={t.safhati.packs.close} />
    </>
  )
}
