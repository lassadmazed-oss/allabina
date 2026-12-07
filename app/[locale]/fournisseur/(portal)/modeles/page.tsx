import Link from 'next/link'
import ModelForm from '@/components/ModelForm'
import PageTabs from '@/components/espaces/partner/PageTabs'
import { Card, Empty, Flash, PageHeader, Pill, type Tone } from '@/components/ui'
import { saveMyModelAction } from '@/lib/actions/architect-models'
import { requireSupplier } from '@/lib/auth'
import { formatQuantity, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getMyModels, type HouseModel } from '@/lib/model-queries'
import { coverOf, designState } from '@/lib/models'
import { sb } from '@/lib/supabase'
import { fileImage } from '@/lib/file-image'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).archi.myTitle }
}

const TONE: Record<string, Tone> = { draft: 'gray', pending: 'amber', published: 'green', refused: 'red', archived: 'gray' }

/**
 * «تصاميمي» — المعماري يعرض تصاميمه باسمه وشعاره (طلب 19/11/2026).
 * كلّ تصميم نموذج مسكن يحمل اسم صاحبه؛ يبقى مسودّة عند الفريق إلى أن يُنشر.
 */
export default async function MyDesignsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const a = t.archi
  const session = await requireSupplier(locale)
  const [{ data: supplier }, models] = await Promise.all([sb().from('suppliers').select('trade').eq('id', session.supplierId).maybeSingle(), getMyModels(session.supplierId)])
  const isArchitect = supplier?.trade === 'architecte'
  const base = `/${locale}/fournisseur/modeles`

  return (
    <>
      <PageHeader title={a.myTitle} lede={a.myLede} />
      {/* order F: designs and page share the architect's second door */}
      {isArchitect && <PageTabs locale={locale} t={t} kind="architect" on="designs" counts={{ designs: models.length || undefined }} />}
      <Flash ok={sp.ok} err={sp.err} t={t} />

      {!isArchitect ? (
        <Empty>
          {t.err.not_architect}{' '}
          <Link href={`/${locale}/fournisseur/vitrine`} className="font-semibold text-brand underline underline-offset-4">
            {t.partners.vitrineTitle}
          </Link>
        </Empty>
      ) : (
        <>
          <Card>
            {models.length === 0 ? (
              <Empty>{a.noMine}</Empty>
            ) : (
              <ul id="my-designs" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {models.map((m: HouseModel) => {
                  const cover = coverOf(m.images)
                  const state = designState(m)
                  return (
                    <li key={m.id} className="overflow-hidden rounded-xl border border-line bg-surface">
                      <Link href={`${base}/${m.id}`} className="block">
                        <span className="block aspect-[3/2] bg-surface-2">
                          {cover && (
                            // eslint-disable-next-line @next/next/no-img-element -- صورة صاحبها، تُقرأ من /api/files بعد فحص الجلسة
                            <img {...fileImage(`/api/files/model/${cover.id}`, 'card')} alt="" loading="lazy" className="size-full object-cover" />
                          )}
                        </span>
                        <span className="block p-3">
                          <span className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-bold text-brand">{locale === 'fr' ? m.title_fr : m.title_ar}</span>
                            <Pill tone={TONE[state]}>{a.status[state]}</Pill>
                          </span>
                          <span className="mt-1 block text-xs text-muted">
                            {ltr(m.ref)} · <span className="num">{formatQuantity(m.area_m2)}</span> {t.projects.squareMeters}
                          </span>
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>

          <Card title={a.newDesign} hint={a.submitHint} className="mt-5">
            <ModelForm locale={locale} t={t} action={saveMyModelAction} simple />
          </Card>
        </>
      )}
    </>
  )
}
