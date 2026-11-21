import Link from 'next/link'
import { notFound } from 'next/navigation'
import ModelForm from '@/components/ModelForm'
import { OfferStatusPill } from '@/components/status'
import { Banner, Card, Empty, Field, Flash, PageHeader, btnDanger, btnGhost, btnGold, btnSmall, inputCls } from '@/components/ui'
import { deleteModelImageAction, refuseModelProposalAction, setModelStatusAction, uploadModelImageAction } from '@/lib/actions/models'
import { requireStaff } from '@/lib/auth'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getModelById } from '@/lib/model-queries'
import { MODEL_IMAGE_KINDS, designState } from '@/lib/models'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).models.adminTitle }
}

const fileCls =
  'block w-full text-sm text-muted file:me-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand'

/** نموذج مسكن في الإدارة: نصّه، صوره حسب نوعها، ونشره */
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
  const canManage = session.permissions.has('citizens.manage')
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
      <PageHeader
        title={locale === 'fr' ? model.title_fr : model.title_ar}
        lede={ltr(model.ref)}
        action={
          <Link href={`/${locale}/admin/modeles`} className={btnGhost}>
            {t.common.back}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="mb-5 flex flex-wrap items-center gap-3">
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
        <p className="mb-4 text-sm text-ink-soft">
          {t.archi.author}: <strong className="text-brand">{model.architect_name}</strong>
        </p>
      )}
      {proposal && (
        <div className="mb-5 grid gap-3 rounded-xl border border-warn/30 bg-warn-soft p-4">
          <Banner tone="warn">{t.archi.proposals}</Banner>
          {canManage && (
            <form action={refuseModelProposalAction} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={id} />
              <Field label={t.archi.refuseReason}>
                <input id="refuse-reason" name="reason" required minLength={3} maxLength={400} className={inputCls} />
              </Field>
              <button type="submit" className={btnDanger}>
                {t.archi.refuse}
              </button>
            </form>
          )}
        </div>
      )}

      <Card title={t.models.images} hint={t.models.imagesHint}>
        <div id="images" className="scroll-mt-4">
          {model.images.length === 0 ? (
            <Empty>{t.models.noImages}</Empty>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {model.images.map((image) => (
                <li key={image.id} className="overflow-hidden rounded-xl border border-line bg-white">
                  <a href={`/api/files/model/${image.id}`} target="_blank" rel="noopener">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/files/model/${image.id}`} alt={kinds[image.kind] ?? image.kind} loading="lazy" className="aspect-[3/2] w-full object-contain" />
                  </a>
                  <div className="flex items-center justify-between gap-2 border-t border-line bg-surface px-3 py-2">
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
            <form action={uploadModelImageAction} className="mt-4 grid gap-3 border-t border-line pt-4 @lg:grid-cols-[14rem_1fr_auto] sm:items-end">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="model_id" value={id} />
              <Field label={t.models.imageKind}>
                <select id="mi-kind" name="kind" required defaultValue="exterior" className={inputCls}>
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
      </Card>

      <Card title={t.common.edit} className="mt-5">
        <fieldset disabled={!canManage} className="min-w-0">
          <ModelForm locale={locale} t={t} model={model} architects={architects} />
        </fieldset>
      </Card>
    </>
  )
}
