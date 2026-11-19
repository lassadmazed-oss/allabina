import Link from 'next/link'
import { notFound } from 'next/navigation'
import ModelForm from '@/components/ModelForm'
import { Banner, Card, Empty, Field, Flash, PageHeader, Pill, btnDanger, btnGhost, btnGold, btnSmall, inputCls, type Tone } from '@/components/ui'
import { deleteMyModelImageAction, saveMyModelAction, submitMyModelAction, uploadMyModelImageAction } from '@/lib/actions/architect-models'
import { requireSupplier } from '@/lib/auth'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getMyModel } from '@/lib/model-queries'
import { MODEL_IMAGE_KINDS, designState } from '@/lib/models'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).archi.myTitle }
}

const TONE: Record<string, Tone> = { draft: 'gray', pending: 'amber', published: 'green', refused: 'red', archived: 'gray' }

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
      <PageHeader
        title={locale === 'fr' ? model.title_fr : model.title_ar}
        lede={ltr(model.ref)}
        action={
          <Link href={`/${locale}/fournisseur/modeles`} className={btnGhost}>
            {t.common.back}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Pill tone={TONE[state]}>{a.status[state]}</Pill>
        {state === 'published' && (
          <Link href={`/${locale}/modeles/${model.slug}`} className="text-sm font-semibold text-brand underline underline-offset-4">
            {t.models.see}
          </Link>
        )}
        {editable && (
          <form action={submitMyModelAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={id} />
            <button type="submit" disabled={model.images.length === 0} className={btnGold}>
              {a.submit}
            </button>
          </form>
        )}
      </div>
      {state === 'refused' && model.refuse_reason && (
        <div className="mb-5">
          <Banner tone="warn">
            {a.refusedBecause} {model.refuse_reason}
          </Banner>
        </div>
      )}
      {!editable && state !== 'published' && (
        <div className="mb-5">
          <Banner tone="info">{t.err.design_locked}</Banner>
        </div>
      )}

      <Card title={t.models.images} hint={a.submitHint}>
        <div id="images" className="scroll-mt-4">
          {model.images.length === 0 ? (
            <Empty>{t.models.noImages}</Empty>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {model.images.map((image) => (
                <li key={image.id} className="overflow-hidden rounded-xl border border-line bg-white">
                  <a href={`/api/files/model/${image.id}`} target="_blank" rel="noopener">
                    {/* eslint-disable-next-line @next/next/no-img-element -- صورة صاحبها، تُقرأ من /api/files بعد فحص الجلسة */}
                    <img src={`/api/files/model/${image.id}`} alt={kinds[image.kind] ?? image.kind} loading="lazy" className="aspect-[3/2] w-full object-contain" />
                  </a>
                  <div className="flex items-center justify-between gap-2 border-t border-line bg-surface px-3 py-2">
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

          {editable && (
            <form action={uploadMyModelImageAction} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-[14rem_1fr_auto] sm:items-end">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="model_id" value={id} />
              <Field label={a.imageKind}>
                <select id="mi-kind" name="kind" required defaultValue="exterior" className={inputCls}>
                  {MODEL_IMAGE_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {kinds[k]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.file} hint={t.materials.photosHint}>
                <input id="mi-file" name="file" type="file" required accept="image/jpeg,image/png,image/webp" className={inputCls} />
              </Field>
              <button type="submit" className={btnGhost}>
                {t.models.addImage}
              </button>
            </form>
          )}
        </div>
      </Card>

      <Card title={t.common.edit} className="mt-5">
        <ModelForm locale={locale} t={t} model={model} action={saveMyModelAction} simple disabled={!editable} />
      </Card>
    </>
  )
}
