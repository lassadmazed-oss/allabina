import Link from 'next/link'
import { notFound } from 'next/navigation'
import ModelForm from '@/components/ModelForm'
import { OfferStatusPill } from '@/components/status'
import { Notice, PageHead } from '@/components/admin/kit'
import { Banner, Field, btnDanger, btnGhost, btnGold, btnSmall } from '@/components/ui'
import { deleteModelImageAction, refuseModelProposalAction, setModelStatusAction, uploadModelImageAction } from '@/lib/actions/models'
import { requireStaff } from '@/lib/auth'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getModelById } from '@/lib/model-queries'
import { MODEL_IMAGE_KINDS, designState } from '@/lib/models'
import { sb } from '@/lib/supabase'
import PhotoViewer from '@/components/PhotoViewer'
import { fileImage } from '@/lib/file-image'
import { photoLink } from '@/lib/photo-view'
import KeepFold from '@/components/admin/kit/KeepFold'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).models.adminTitle }
}

const fileCls =
  'block w-full text-sm text-muted file:me-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand'

/**
 * نموذج مسكن في الإدارة: نصّه، صوره حسب نوعها، ونشره.
 * Admin compact (owner 08/12/2026, part B): back to the models; its state and the buttons that change it first; the
 * photos in small tiles (2 in a row on a phone, 4 on a computer); the text form folded behind one line.
 */
export default async function ModelAdminPage({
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
  const session = await requireStaff(locale, 'citizens.read')
  const canManage = session.permissions.has('citizens.models')
  if (!isUuid(id)) notFound()
  const model = await getModelById(id)
  if (!model) notFound()
  const kinds = t.models.kinds as Record<string, string>
  // من يُنسب إليه التصميم: شركاء مهنتهم «معماري»
  const { data: architectRows } = await sb().from('suppliers').select('id, company_name').eq('trade', 'architecte').neq('status', 'suspended').order('company_name')
  const architects = (architectRows ?? []) as { id: string; company_name: string }[]
  // تصميمٌ بعثه معماري وينتظر: يُنشر من هنا، أو يُردّ له بسبب
  const proposal = !!model.architect_id && designState(model) === 'pending'

  const Move = ({ to, label, cls }: { to: string; label: string; cls: string }) => (
    <form action={setModelStatusAction}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="to" value={to} />
      <button type="submit" className={cls}>
        {label}
      </button>
    </form>
  )

  return (
    <>
      <PageHead title={locale === 'fr' ? model.title_fr : model.title_ar} sub={ltr(model.ref)} back={{ href: `/${locale}/admin/modeles`, label: t.models.adminTitle }} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      <div className="mb-2.5 flex flex-wrap items-center gap-2">
        <OfferStatusPill status={model.status} t={t} />
        {canManage && model.status !== 'published' && <Move to="published" label={t.models.publish} cls={btnGold} />}
        {canManage && model.status === 'published' && <Move to="draft" label={t.models.unpublish} cls={btnGhost} />}
        {canManage && model.status === 'archived' && <Move to="draft" label={t.models.restore} cls={btnGhost} />}
        {canManage && model.status !== 'archived' && <Move to="archived" label={t.models.archive} cls={btnDanger} />}
        {model.status === 'published' && (
          <Link href={`/${locale}/modeles/${model.slug}`} className="text-sm font-semibold text-brand underline underline-offset-4">
            {t.models.see}
          </Link>
        )}
      </div>

      {model.architect_name && (
        <p className="mb-2.5 text-sm text-ink-soft">
          {t.archi.author}: <strong className="text-brand">{model.architect_name}</strong>
        </p>
      )}
      {proposal && (
        <div className="mb-2.5 grid gap-2 rounded-xl border border-warn/30 bg-warn-soft p-3">
          <Banner tone="warn">{t.archi.proposals}</Banner>
          {canManage && (
            <form action={refuseModelProposalAction} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={id} />
              <Field label={t.archi.refuseReason}>
                <input id="refuse-reason" name="reason" required minLength={3} maxLength={400} className="ui-input" />
              </Field>
              <button type="submit" className={btnDanger}>
                {t.archi.refuse}
              </button>
            </form>
          )}
        </div>
      )}

      <section aria-label={t.models.images} className="mb-2.5 rounded-2xl border border-line bg-surface p-3">
        <h2 className="mb-2 text-sm font-bold text-ink">
          {t.models.images} <span className="num font-normal text-muted">· {model.images.length}</span>
        </h2>
        <div id="images" className="scroll-mt-4">
          {model.images.length === 0 ? (
            <p className="text-sm text-muted">{t.models.noImages}</p>
          ) : (
            <ul className="grid grid-cols-2 gap-2 @3xl:grid-cols-3 @5xl:grid-cols-4">
              {model.images.map((image) => (
                <li key={image.id} className="overflow-hidden rounded-xl border border-line bg-white">
                  {/* manager 10/12/2026: the shared viewer over the page, not the file in a new tab */}
                  <a {...photoLink(image.id, { kind: 'model', caption: kinds[image.kind] ?? image.kind, meta: model.ref })} target="_blank" rel="noopener" className="block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img {...fileImage(`/api/files/model/${image.id}`, 'half')} alt={kinds[image.kind] ?? image.kind} loading="lazy" className="aspect-[16/9] w-full object-contain" />
                  </a>
                  <div className="flex items-center justify-between gap-2 border-t border-line bg-surface px-2 py-1.5">
                    <span className="text-xs font-semibold text-muted">{kinds[image.kind] ?? image.kind}</span>
                    {canManage && (
                      <form action={deleteModelImageAction}>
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

          {canManage && (
            <form action={uploadModelImageAction} className="mt-2.5 grid gap-2 border-t border-line pt-2.5 @lg:grid-cols-[14rem_1fr_auto] sm:items-end">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="model_id" value={id} />
              <Field label={t.models.imageKind}>
                <select id="mi-kind" name="kind" required defaultValue="exterior" className="ui-input">
                  {MODEL_IMAGE_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {kinds[k]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.file}>
                <input id="mi-file" name="file" type="file" required accept="image/jpeg,image/png,image/webp" className={fileCls} />
              </Field>
              <button type="submit" className={btnGhost}>
                {t.models.addImage}
              </button>
            </form>
          )}
        </div>
      </section>

      <details className="ak-fold" style={{ marginBottom: 0 }}>
        <summary>{t.common.edit}</summary>
        <div>
          <fieldset disabled={!canManage} className="min-w-0">
            <ModelForm locale={locale} t={t} model={model} architects={architects} />
          </fieldset>
        </div>
      </details>
      {model.images.length > 0 && <PhotoViewer />}
    </>
  )
}
