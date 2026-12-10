import Link from 'next/link'
import { notFound } from 'next/navigation'
import ModelForm from '@/components/ModelForm'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { DoorHead } from '@/components/espaces/kit'
import { Banner, Empty, Field, Flash, Pill, btnDanger, btnPrimary, btnSmall, type Tone } from '@/components/ui'
import { deleteMyModelImageAction, saveMyModelAction, submitMyModelAction, uploadMyModelImageAction } from '@/lib/actions/architect-models'
import { requireSupplier } from '@/lib/auth'
import { formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getMyModel } from '@/lib/model-queries'
import { MODEL_IMAGE_KINDS, designState } from '@/lib/models'
import PhotoViewer from '@/components/PhotoViewer'
import { fileImage } from '@/lib/file-image'
import { photoLink } from '@/lib/photo-view'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).archi.myTitle }
}

const TONE: Record<string, Tone> = { draft: 'gray', pending: 'amber', published: 'green', refused: 'red', archived: 'gray' }
const ADD = 'model-image-sheet'

/**
 * تصميمٌ من تصاميم المعماري: معطياته، صوره، ثمّ «ابعثه للمصادقة».
 * تصميم غيره «غير موجود». ما بُعث أو نُشر يُقرأ ولا يُعدَّل من هنا.
 */
export default async function MyDesignPage({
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
  const a = t.archi
  const session = await requireSupplier(locale)
  if (!isUuid(id)) notFound()
  const model = await getMyModel(session.supplierId, id)
  if (!model) notFound()

  const state = designState(model)
  const editable = state === 'draft' || state === 'refused'
  const kinds = t.models.kinds as Record<string, string>

  return (
    <>
      {/* compact (manager 09/12/2026): the one-row head (the ref and the state under the title, «send for approval» or
          «see it» in the row); the images in a tighter grid, «add an image» → sheet; the design's data fold under one
          line (styles/v4/company-space.css, .cs-fold) */}
      <DoorHead
        title={locale === 'fr' ? model.title_fr : model.title_ar}
        lead={
          <>
            {ltr(model.ref)}{' '}
            <span id="model-state">
              <Pill tone={TONE[state]}>{a.status[state]}</Pill>
            </span>
          </>
        }
      >
        {state === 'published' && (
          <Link id="model-see" href={`/${locale}/modeles/${model.slug}`} className="es-btn es-btn-line es-btn-sm">
            {t.models.see}
          </Link>
        )}
        {editable && (
          <form action={submitMyModelAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={id} />
            <button id="model-submit" type="submit" disabled={model.images.length === 0} className="es-btn es-btn-yellow es-btn-sm">
              {a.submit}
            </button>
          </form>
        )}
      </DoorHead>
      <Flash ok={sp.ok} err={sp.err} t={t} />

      {state === 'refused' && model.refuse_reason && (
        <div className="mb-3">
          <Banner tone="warn">
            {a.refusedBecause} {model.refuse_reason}
          </Banner>
        </div>
      )}
      {!editable && state !== 'published' && (
        <div className="mb-3">
          <Banner tone="info">{t.err.design_locked}</Banner>
        </div>
      )}

      <section className="card rounded-[22px] border border-line bg-surface p-3 shadow-xs sm:p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="display text-[1.05rem] font-semibold text-ink">
              {t.models.images} <small className="num font-normal text-muted">({formatNumber(model.images.length)})</small>
            </h2>
            {editable && <p className="text-xs leading-5 text-muted">{a.submitHint}</p>}
          </div>
          {editable && (
            <SheetOpen target={ADD} id="model-image-open" className="es-btn es-btn-ink es-btn-sm shrink-0">
              {t.models.addImage}
            </SheetOpen>
          )}
        </div>
        <div id="images" className="scroll-mt-4">
          {model.images.length === 0 ? (
            <Empty>{t.models.noImages}</Empty>
          ) : (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {model.images.map((image) => (
                <li key={image.id} className="overflow-hidden rounded-xl border border-line bg-white">
                  {/* manager 10/12/2026: the shared viewer over the page, not the file in a new tab */}
                  <a {...photoLink(image.id, { kind: 'model', caption: kinds[image.kind] ?? image.kind, meta: model.ref })} target="_blank" rel="noopener" className="block">
                    {/* eslint-disable-next-line @next/next/no-img-element -- صورة صاحبها، تُقرأ من /api/files بعد فحص الجلسة */}
                    <img {...fileImage(`/api/files/model/${image.id}`, 'half')} alt={kinds[image.kind] ?? image.kind} loading="lazy" className="aspect-[3/2] w-full object-contain" />
                  </a>
                  <div className="flex min-h-10 flex-wrap items-center justify-between gap-1 border-t border-line bg-surface px-2 py-1">
                    <span className="text-xs font-semibold text-muted">{kinds[image.kind] ?? image.kind}</span>
                    {editable && (
                      <form action={deleteMyModelImageAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="image_id" value={image.id} />
                        <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                          {t.common.remove}
                        </button>
                      </form>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <details id="model-data" className="cs-fold mt-3">
        <summary>
          <span>{t.common.edit}</span>
        </summary>
        <div className="cs-fold-body">
          <ModelForm locale={locale} t={t} model={model} action={saveMyModelAction} simple disabled={!editable} />
        </div>
      </details>

      {editable && (
        <Sheet id={ADD} title={t.models.addImage} kicker={a.submitHint} closeLabel={t.v4espaces.frame.close}>
          <form action={uploadMyModelImageAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="model_id" value={id} />
            <Field label={a.imageKind}>
              <select id="mi-kind" name="kind" required defaultValue="exterior" className="ui-input">
                {MODEL_IMAGE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {kinds[k]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.common.file} hint={t.materials.photosHint}>
              <input id="mi-file" name="file" type="file" required accept="image/jpeg,image/png,image/webp" className="ui-input" />
            </Field>
            <div>
              <button type="submit" className={btnPrimary}>
                {t.models.addImage}
              </button>
            </div>
          </form>
        </Sheet>
      )}
      {model.images.length > 0 && <PhotoViewer />}
    </>
  )
}
