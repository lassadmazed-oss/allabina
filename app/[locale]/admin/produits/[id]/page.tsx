import { notFound } from 'next/navigation'
import ProductFields from '@/components/admin/ProductFields'
import { Card, FormActions, Input, Notice, PageHead, Submit } from '@/components/admin/kit'
import { pick } from '@/components/ds/parts'
import { addTeamProductPhotoAction, archiveTeamProductAction, removeTeamProductPhotoAction, saveTeamProductAction } from '@/lib/actions/team-products'
import { getArticleMedia, getChoiceCategories, getMyArticle } from '@/lib/choice-queries'
import { MAX_ARTICLE_PHOTOS } from '@/lib/choices'
import { fileImage } from '@/lib/file-image'
import { isUuid } from '@/lib/form'
import { ltr } from '@/lib/format'
import { requireHouseTeam } from '@/lib/house-team'
import { getDict, toLocale } from '@/lib/i18n'
import { ep, withEspMessages } from '@/lib/i18n/esp-partenaire'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).choices.editTitle }
}

/** منتوج واحد من منتوجات «اللَّبنة» (22/12/2026): التصاور، الخانات، ويتسحب من الكاتالوج */
export default async function TeamProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: raw, id } = await params
  const locale = toLocale(raw)
  const sp = await searchParams
  const { houseId } = await requireHouseTeam(locale)
  if (!isUuid(id)) notFound()
  const [item, categories, media] = await Promise.all([getMyArticle(houseId, id), getChoiceCategories(false), getArticleMedia(id)])
  if (!item) notFound()
  const t = withEspMessages(getDict(locale), locale)
  const c = t.choices
  const L = pick(locale)
  const list = `/${locale}/admin/produits`
  const archived = item.status === 'archived'

  return (
    <>
      <PageHead title={item.name} sub={`${ltr(item.ref)} · ${ep(locale).items.states[item.status]}`} back={{ href: list, label: L('منتوجات اللَّبنة', 'Produits Al Labina') }} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      {item.status === 'refused' && item.refuse_reason && (
        <p className="mb-3 text-sm font-semibold text-bad">
          {c.refusedBecause}: {item.refuse_reason}
        </p>
      )}
      <div className="grid gap-3">
        <Card title={c.photos}>
          {media.length > 0 && (
            <ul className="mb-3 flex flex-wrap gap-2.5">
              {media.map((m) => (
                <li key={m.id} className="grid gap-1.5">
                  {/* eslint-disable-next-line @next/next/no-img-element -- /api/files checks who may see it */}
                  <img {...fileImage(`/api/files/partner/${m.id}`, 'small')} alt="" className="size-28 rounded-lg object-cover" />
                  <form action={removeTeamProductPhotoAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="media_id" value={m.id} />
                    <Submit kind="line" size="sm">
                      {t.partners.remove}
                    </Submit>
                  </form>
                </li>
              ))}
            </ul>
          )}
          {media.length < MAX_ARTICLE_PHOTOS ? (
            <form action={addTeamProductPhotoAction} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={item.id} />
              <Input name="photo" type="file" accept="image/*" required aria-label={c.photos} className="max-w-72" />
              <Submit size="sm">{L('زيد التصويرة', 'Ajouter la photo')}</Submit>
            </form>
          ) : (
            <p className="text-sm text-muted">{t.err.photo_limit}</p>
          )}
        </Card>
        <Card title={c.editTitle}>
          <form action={saveTeamProductAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={item.id} />
            <ProductFields locale={locale} categories={categories.filter((x) => x.is_active || x.code === item.category_code)} value={item} />
            <p className="mt-2 text-xs text-muted">{L('كلّ تبديل يستنّى المصادقة من جديد.', 'Toute modification attend une nouvelle validation.')}</p>
            <FormActions>
              <Submit>{t.common.save}</Submit>
            </FormActions>
          </form>
        </Card>
        <form action={archiveTeamProductAction}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="to" value={archived ? 'pending' : 'archived'} />
          <Submit kind="line" size="sm">
            {archived ? L('رجّعو للكاتالوج', 'Remettre au catalogue') : L('اسحبو من الكاتالوج', 'Retirer du catalogue')}
          </Submit>
        </form>
      </div>
    </>
  )
}
