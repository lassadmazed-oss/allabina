import Link from 'next/link'
import { redirect } from 'next/navigation'
import Icon from '@/components/Icon'
import { StayForm, StayToast } from '@/components/PartnerPageLive'
import PhotoPick from '@/components/partenaire/PhotoPick'
import PageTabs from '@/components/espaces/partner/PageTabs'
import { Card, Empty, Flash, PageHeader, Pill, btnGhost, btnPrimary, btnSmall, type Tone } from '@/components/ui'
import { quickModelAction, stayEspaceAction } from '@/lib/actions/esp-partenaire'
import { requireSupplier } from '@/lib/auth'
import { getPartnerState } from '@/lib/esp-partenaire-queries'
import { fileImage } from '@/lib/file-image'
import { formatNumber, formatQuantity, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { ep, withEspMessages } from '@/lib/i18n/esp-partenaire'
import { fill } from '@/lib/lbina-text'
import { getMyModels } from '@/lib/model-queries'
import { coverOf, designState } from '@/lib/models'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).archi.myTitle }
}

const TONE: Record<string, Tone> = { draft: 'gray', pending: 'amber', published: 'green', refused: 'red', archived: 'gray' }
const TYPES = ['maison', 'villa', 'duplex', 'appartement', 'autre'] as const

/**
 * P3 «قطعي ونماذجي» للمعماري (07/12/2026): نفس البساطة متاع القطع — «زيد نموذج دار في دقيقة» في الراس (العنوان،
 * النوع، المساحة، الطوابق، وتصويرة الواجهة)، والشاشة الجاية صفحة النموذج: التصاور والمخطّطات ثمّ «ابعثه للمصادقة».
 * تحتها نماذجو بالحالة (مسودّة · قيد المراجعة · منشورة · مردودة) — النموذج يبقى مسودّة حتّى ينشره الفريق.
 * المعماري الداخلي بابو «ملفّ أعمالي».
 */
export default async function MyDesignsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const a = t.archi
  const e = ep(locale).items
  const session = await requireSupplier(locale)
  const portal = `/${locale}/fournisseur`
  const base = `${portal}/modeles`
  const [st, models] = await Promise.all([getPartnerState(session.supplierId, portal), getMyModels(session.supplierId)])
  if (st.trade === 'architecteinterieur') redirect(`${portal}/portfolio`)
  const isArchitect = st.trade === 'architecte'
  const shown = models.filter((m) => m.status !== 'archived')

  return (
    <>
      <PageHeader title={fill(e.titleModels, { n: formatNumber(shown.length) })} lede={e.modelSubmitNote} />
      {/* order F: designs and page share the architect's second door */}
      {isArchitect && <PageTabs locale={locale} t={t} kind="architect" on="designs" counts={{ designs: models.length || undefined }} />}
      <Flash ok={sp.ok} err={sp.err} t={withEspMessages(t, locale)} />

      {!isArchitect ? (
        <Empty>
          {t.err.not_architect}{' '}
          <Link href={`${portal}/vitrine`} className="font-semibold text-ink underline underline-offset-4">
            {t.partners.vitrineTitle}
          </Link>
        </Empty>
      ) : (
        <>
          {/* + زيد نموذج دار في دقيقة */}
          <section id="quick" className="mb-5 scroll-mt-28 rounded-[20px] border-[1.5px] border-[#f2d77e] bg-gold-soft p-4 sm:p-5">
            <h2 className="display text-base font-bold text-ink">{e.modelQuick}</h2>
            <p className="mb-3 text-xs leading-6 text-ink-soft">{e.modelQuickLede}</p>
            <StayForm id="quick-model" name="model" stay={stayEspaceAction} action={quickModelAction} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2.5 lg:grid-cols-[auto_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.7fr)_minmax(0,0.6fr)_auto]">
              <input type="hidden" name="locale" value={locale} />
              <PhotoPick id="m-photo" name="file" label={e.photo} icon={<Icon name="camera" className="size-5" />} />
              <input id="m-title" name="title" required minLength={2} maxLength={160} aria-label={t.offers.titleAr} placeholder={t.offers.titleAr} className="ui-input min-h-12" />
              <select id="m-type" name="housing_type" required defaultValue="maison" aria-label={t.sim.step1} className="ui-input col-span-2 min-h-12 lg:col-span-1">
                {TYPES.map((x) => (
                  <option key={x} value={x}>
                    {(t.requests.types as Record<string, string>)[x] ?? x}
                  </option>
                ))}
              </select>
              {/* في التليفون: المساحة والطوابق في سطر وحدهم (عمود «auto» ما يتّسعش)؛ في الكمبيوتر: خانات في نفس السطر */}
              <div className="col-span-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2.5 lg:contents">
                <input id="m-area" name="area_m2" required inputMode="decimal" dir="ltr" aria-label={t.models.area} placeholder={`${t.models.area} (${t.projects.squareMeters})`} className="ui-input min-h-12 min-w-0" />
                <select id="m-floors" name="floors" defaultValue="1" aria-label={t.sim.floors} className="ui-input min-h-12 min-w-0">
                  {[1, 2, 3, 4, 5].map((x) => (
                    <option key={x} value={x}>
                      {`${t.sim.floors}: ${formatNumber(x)}`}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit" id="m-save" className={`${btnPrimary} col-span-2 min-h-12 lg:col-span-1`}>
                {e.modelSave}
              </button>
            </StayForm>
          </section>

          <Card>
            {models.length === 0 ? (
              <Empty>{e.modelsEmpty}</Empty>
            ) : (
              <div className="table-wrap">
                <table id="my-designs">
                  <thead>
                    <tr>
                      <th className="ui-th">{e.models}</th>
                      <th className="ui-th">{t.models.area}</th>
                      <th className="ui-th">{e.colState}</th>
                      <th className="ui-th">{e.colEdit}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {models.map((m) => {
                      const cover = coverOf(m.images)
                      const state = designState(m)
                      return (
                        <tr key={m.id} id={`row-${m.id}`} className={state === 'archived' ? 'text-muted' : ''}>
                          <td className="ui-td">
                            <span className="flex items-center gap-3">
                              <span className="block h-12 w-16 shrink-0 overflow-hidden rounded-[12px] bg-surface-2">
                                {cover && (
                                  // eslint-disable-next-line @next/next/no-img-element -- صورة صاحبها، تُقرأ من /api/files بعد فحص الجلسة
                                  <img {...fileImage(`/api/files/model/${cover.id}`, 'thumb')} alt="" loading="lazy" className="size-full object-cover" />
                                )}
                              </span>
                              <span className="min-w-0">
                                <Link href={`${base}/${m.id}`} className="font-semibold text-ink underline-offset-4 hover:underline">
                                  {locale === 'fr' ? m.title_fr : m.title_ar}
                                </Link>
                                <span className="num block text-xs text-muted">{ltr(m.ref)}</span>
                              </span>
                            </span>
                          </td>
                          <td className="ui-td num">
                            {formatQuantity(m.area_m2)} {t.projects.squareMeters}
                          </td>
                          <td className="ui-td">
                            <Pill tone={TONE[state]}>{a.status[state]}</Pill>
                          </td>
                          <td className="ui-td">
                            <Link href={`${base}/${m.id}`} className={`${btnGhost} ${btnSmall}`}>
                              {e.details}
                            </Link>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* ملفّ الأعمال: المشاريع المرجعية تحت نفس الباب */}
          <Link id="to-portfolio" href={`${portal}/portfolio`} className="mt-5 flex items-center justify-between gap-3 rounded-[18px] border border-line bg-surface p-4 shadow-xs transition hover:border-ink">
            <span className="min-w-0">
              <span className="block text-sm font-bold text-ink">{e.portfolio}</span>
              <span className="block text-xs leading-6 text-muted">{e.portfolioLede}</span>
            </span>
            <Icon name="chevron" className="size-4 shrink-0 rtl:-scale-x-100" />
          </Link>
        </>
      )}
      <StayToast close={t.safhati.packs.close} />
    </>
  )
}
