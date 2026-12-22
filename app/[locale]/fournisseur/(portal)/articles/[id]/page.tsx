import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { DoorHead, Empty, Flash, Pill } from '@/components/espaces/kit'
import { removeArticlePhotoAction, saveArticleAction, setArticleArchivedAction, uploadArticlePhotoAction } from '@/lib/actions/articles'
import { draftItemAction, publishItemAction } from '@/lib/actions/esp-partenaire'
import { requireSupplier } from '@/lib/auth'
import { getArticleMedia, getChoiceCategories, getMyArticle } from '@/lib/choice-queries'
import { MAX_ARTICLE_PHOTOS, articleSlug } from '@/lib/choices'
import { fileImage } from '@/lib/file-image'
import { fillText, formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { itemNextState } from '@/lib/esp-partenaire'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ep, withEspMessages } from '@/lib/i18n/esp-partenaire'
import { getRunningPack } from '@/lib/partner-queries'
import { ARTICLE_AVAILABILITIES, BUILD_STAGES, SUPPLY_MODES, articlePhotoAllowance } from '@/lib/partners'
import { getSupplierCatalogs } from '@/lib/portfolio-queries'
import { limitText } from '@/lib/pack-limits'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).choices.editTitle }
}

const TONE = { draft: undefined, pending: 'hot', published: 'ok', refused: 'bad', archived: undefined } as const
/** a stored photo in the item's grid: 2 per row on a phone, 4 in the wide column on a computer */
const ADD_PHOTO = 'add-photo-sheet'
const PHOTO_SIZES = '(min-width: 1100px) 12vw, (min-width: 900px) 22vw, 46vw'

/**
 * Partner space, door 3 «Catalogue», one item (V4). One job: keep this item right. Photos first (what the client
 * sees), then the three things that matter (name, kind with its unit, price) and one save. Everything rare (named
 * catalogue, supply, stock, stage, delivery, family, description, the French text) waits under «more details».
 * Taking the item out of the catalogue (or back in) is at the bottom. Another partner's item = not found.
 */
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
  const n = t.nav
  const v = t.v4espaces
  const k = v.catalogue
  const session = await requireSupplier(locale, { house: true })
  if (!isUuid(id)) notFound()

  const [article, categories, media, pack, catalogs] = await Promise.all([
    getMyArticle(session.supplierId, id),
    getChoiceCategories(false),
    getArticleMedia(id),
    getRunningPack(session.supplierId),
    getSupplierCatalogs(session.supplierId),
  ])
  if (!article) notFound()
  // the same ceiling the upload action checks
  const maxPhotos = Math.max(MAX_ARTICLE_PHOTOS, articlePhotoAllowance(pack))
  const cat = categories.find((x) => x.code === article.category_code)
  const archived = article.status === 'archived'
  const french = !!(article.name_fr || article.description_fr)
  const e = ep(locale).items
  // live P3 (07/12): «publish» a draft (or a refused item once fixed), or take it back to a draft — the list's moves
  const toPublish = itemNextState(article.status, 'publish')
  const toDraft = itemNextState(article.status, 'draft')

  return (
    <>
      <DoorHead title={locale === 'fr' && article.name_fr ? article.name_fr : article.name} lead={`${ltr(article.ref)}${cat ? ` · ${nameOf(locale, cat)} · ${c.unit[cat.quantity_mode]}` : ''}`}>
        <span id="article-state">
          <Pill tone={TONE[article.status]}>{e.states[article.status]}</Pill>
        </span>
        {(toPublish || toDraft) && (
          <form action={toPublish ? publishItemAction : draftItemAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={article.id} />
            <button type="submit" id="item-state" className={`es-btn ${toPublish ? 'es-btn-yellow' : 'es-btn-line'} es-btn-sm`}>
              {toPublish ? e.toPublish : e.toDraft}
            </button>
          </form>
        )}
      </DoorHead>
      <Flash ok={sp.ok} err={sp.err} t={withEspMessages(t, locale)} />
      {article.status === 'refused' && article.refuse_reason && (
        <p className="es-note is-bad">
          {c.refusedBecause}: {article.refuse_reason}
        </p>
      )}

      <div className="es-split">
        {/* the photos: what the client sees first */}
        <section aria-labelledby="article-photos-title">
          <div className="es-sec-h">
            <h2 id="article-photos-title">
              {c.photos} <span className="es-words">{fillText(k.photosOf, { n: formatNumber(media.length), max: limitText(maxPhotos, '∞', formatNumber) })}</span>
            </h2>
            {media.length < maxPhotos && (
              <SheetOpen target={ADD_PHOTO} className="es-btn es-btn-yellow es-btn-sm">
                {k.addPhoto}
              </SheetOpen>
            )}
          </div>
          {media.length > 0 ? (
            <ul id="article-photos" className="es-grid">
              {media.map((m, i) => (
                <li key={m.id} className="es-photo is-bare">
                  <span className="es-photo-img">
                    {/* eslint-disable-next-line @next/next/no-img-element -- the owner's photo, read from /api/files after the session check */}
                    <img {...fileImage(`/api/files/partner/${m.id}`, 'card', PHOTO_SIZES)} alt="" loading={i < 2 ? 'eager' : 'lazy'} decoding="async" />
                  </span>
                  <form action={removeArticlePhotoAction} className="es-photo-x">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="media_id" value={m.id} />
                    <button type="submit">{t.partners.remove}</button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon="upload" title={t.materials.photosHint} />
          )}
          {media.length >= maxPhotos && <p className="es-note mt-2">{t.err.photo_limit}</p>}
        </section>

        {/* the item itself: three fields and one save; the rest is folded */}
        <section className="es-card" aria-labelledby="article-edit-title">
          {/* the page title already names the item: the card needs no heading of its own */}
          <h2 id="article-edit-title" className="sr-only">
            {c.editTitle}
          </h2>
          <form action={saveArticleAction} className="es-form" id="article-form">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={article.id} />
            <label className="es-field">
              <span>{c.name}</span>
              <input id="a-name" name="name" required minLength={2} maxLength={120} defaultValue={article.name} className="es-input" />
            </label>
            <label className="es-field">
              <span>{k.kind}</span>
              <select id="a-category" name="category_code" required defaultValue={article.category_code} className="es-input">
                {categories
                  .filter((x) => x.is_active || x.code === article.category_code)
                  .map((x) => (
                    <option key={x.code} value={x.code}>
                      {`${nameOf(locale, x)} · ${c.unit[x.quantity_mode]}`}
                    </option>
                  ))}
              </select>
            </label>
            <label className="es-field">
              <span>{c.price}</span>
              <input id="a-price" name="price" inputMode="decimal" dir="ltr" required defaultValue={String(article.price).replace('.', ',')} className="es-input" />
              <small className="es-words">{c.priceHint}</small>
            </label>

            <details className="es-more" id="article-more" open={french && locale === 'fr'}>
              <summary className="es-btn es-btn-line es-btn-sm">{k.moreDetails}</summary>
              <div className="es-form">
                <label className="es-field">
                  <span>{n.catalogSelect}</span>
                  <select id="a-catalog" name="catalog_id" defaultValue={article.catalog_id ?? ''} className="es-input">
                    <option value="">{n.catalogNone}</option>
                    {catalogs.map((x) => (
                      <option key={x.id} value={x.id}>
                        {locale === 'fr' && x.name_fr ? x.name_fr : x.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="es-form-row">
                  <label className="es-field">
                    <span>{n.supplyModeLabel}</span>
                    <select id="a-supply-mode" name="supply_mode" defaultValue={article.supply_mode ?? 'supply_only'} className="es-input">
                      {SUPPLY_MODES.map((m) => (
                        <option key={m} value={m}>
                          {n.rfqModes[m]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="es-field">
                    <span>{n.availabilityLabel}</span>
                    <select id="a-availability" name="availability" defaultValue={article.availability ?? 'in_stock'} className="es-input">
                      {ARTICLE_AVAILABILITIES.map((av) => (
                        <option key={av} value={av}>
                          {n.availabilities[av]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="es-form-row">
                  <label className="es-field">
                    <span>{n.stageLabel}</span>
                    <select id="a-stage" name="stage_code" defaultValue={article.stage_code ?? ''} className="es-input">
                      <option value="">—</option>
                      {BUILD_STAGES.map((st) => (
                        <option key={st} value={st}>
                          {n.stages[st]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="es-field">
                    <span>{n.deliveryNoteLabel}</span>
                    <input id="a-delivery" name="delivery_note" maxLength={160} defaultValue={article.delivery_note ?? ''} className="es-input" />
                  </label>
                </div>
                <label className="es-field">
                  <span>{c.family}</span>
                  <input id="a-family" name="family" maxLength={60} defaultValue={article.family ?? ''} className="es-input" />
                  <small className="es-words">{c.familyHint}</small>
                </label>
                <label className="es-field">
                  <span>{c.description}</span>
                  <textarea id="a-description" name="description" rows={4} maxLength={1200} defaultValue={article.description ?? ''} className="es-input" />
                </label>
                <label className="es-field">
                  <span>{t.common.frenchVersion.name}</span>
                  <input id="a-name-fr" name="name_fr" dir="ltr" lang="fr" minLength={2} maxLength={120} defaultValue={article.name_fr ?? ''} className="es-input" />
                </label>
                <label className="es-field">
                  <span>{t.common.frenchVersion.description}</span>
                  <textarea id="a-description-fr" name="description_fr" dir="ltr" lang="fr" rows={3} maxLength={1200} defaultValue={article.description_fr ?? ''} className="es-input" />
                </label>
              </div>
            </details>

            <p className="es-words">{k.saveNote}</p>
            <button type="submit" className="es-btn es-btn-yellow es-btn-block">
              {t.common.save}
            </button>
          </form>

          {/* the rarer moves, at the bottom: see it as the client does; out of the catalogue, or back in (it goes
              through the team again) */}
          <div className="es-foot-acts">
            {article.status === 'published' && (
              <Link href={`/${locale}/choix/${articleSlug(article.ref)}`} className="es-btn es-btn-line es-btn-sm" id="article-live">
                {k.seeLive}
              </Link>
            )}
            <form action={setArticleArchivedAction} id="article-archive">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={article.id} />
              <input type="hidden" name="to" value={archived ? 'pending' : 'archived'} />
              <button type="submit" className="es-btn es-btn-ghost es-btn-sm">
                {archived ? k.restore : k.archive}
              </button>
            </form>
          </div>
        </section>
      </div>

      {media.length < maxPhotos && (
        <Sheet id={ADD_PHOTO} title={k.addPhoto} kicker={fillText(k.photosOf, { n: formatNumber(media.length), max: limitText(maxPhotos, '∞', formatNumber) })} closeLabel={v.frame.close}>
          <form action={uploadArticlePhotoAction} className="es-form" id="article-add-photo">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="article_id" value={article.id} />
            <label className="es-field">
              <span>{k.addPhoto}</span>
              <input name="photo" type="file" required accept="image/jpeg,image/png,image/webp" className="es-input" />
              <small className="es-words">{t.materials.photosHint}</small>
            </label>
            <button type="submit" className="es-btn es-btn-yellow es-btn-block">
              {k.addPhoto}
            </button>
          </form>
        </Sheet>
      )}
    </>
  )
}
