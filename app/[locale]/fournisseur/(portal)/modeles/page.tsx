import Link from 'next/link'
import { redirect } from 'next/navigation'
import Icon from '@/components/Icon'
import { StayForm, StayToast } from '@/components/PartnerPageLive'
import PhotoPick from '@/components/partenaire/PhotoPick'
import PageTabs from '@/components/espaces/partner/PageTabs'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { DoorHead, Row } from '@/components/espaces/kit'
import { Card, Empty, Flash, Pill, btnPrimary, type Tone } from '@/components/ui'
import { quickModelAction, stayEspaceAction } from '@/lib/actions/esp-partenaire'
import { requireSupplier } from '@/lib/auth'
import { getPartnerState } from '@/lib/esp-partenaire-queries'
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
const QUICK = 'model-quick-sheet'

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
      {/* compact (manager 09/12/2026): one head row with the one action; «a design in a minute» is a sheet, as the items' */}
      <DoorHead title={fill(e.titleModels, { n: formatNumber(shown.length) })} lead={e.modelSubmitNote}>
        {isArchitect && (
          <SheetOpen target={QUICK} id="model-quick-open" className="es-btn es-btn-yellow es-btn-sm">
            {ep(locale).dash.addModel}
          </SheetOpen>
        )}
      </DoorHead>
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
          {models.length === 0 ? (
            <Card>
              <Empty>{e.modelsEmpty}</Empty>
            </Card>
          ) : (
            // compact (manager 09/12/2026): the kit's rows (photo, name, reference · area, state) instead of a table that
            // scrolled sideways on a phone
            <div className="es-rows" id="my-designs">
              {models.map((m) => {
                const cover = coverOf(m.images)
                const state = designState(m)
                return (
                  <Row
                    key={m.id}
                    id={`row-${m.id}`}
                    href={`${base}/${m.id}`}
                    img={cover ? `/api/files/model/${cover.id}` : null}
                    icon="blueprint"
                    title={locale === 'fr' ? m.title_fr : m.title_ar}
                    sub={`${ltr(m.ref)} · ${ltr(`${formatQuantity(m.area_m2)} ${t.projects.squareMeters}`)}`}
                    end={<Pill tone={TONE[state]}>{a.status[state]}</Pill>}
                  />
                )
              })}
            </div>
          )}

          {/* ملفّ الأعمال: المشاريع المرجعية تحت نفس الباب */}
          <Link id="to-portfolio" href={`${portal}/portfolio`} className="mt-5 flex items-center justify-between gap-3 rounded-[18px] border border-line bg-surface p-4 shadow-xs transition hover:border-ink">
            <span className="min-w-0">
              <span className="block text-sm font-bold text-ink">{e.portfolio}</span>
              <span className="block text-xs leading-6 text-muted">{e.portfolioLede}</span>
            </span>
            <Icon name="chevron" className="size-4 shrink-0 rtl:-scale-x-100" />
          </Link>

          {/* + زيد نموذج دار في دقيقة: العنوان، النوع، المساحة، الطوابق، وتصويرة الواجهة؛ الشاشة الجاية صفحة النموذج */}
          <Sheet id={QUICK} title={e.modelQuick} kicker={e.modelQuickLede} closeLabel={t.v4espaces.frame.close}>
            <StayForm id="quick-model" name="model" stay={stayEspaceAction} action={quickModelAction} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2.5">
              <input type="hidden" name="locale" value={locale} />
              <PhotoPick id="m-photo" name="file" label={e.photo} icon={<Icon name="camera" className="size-5" />} />
              <input id="m-title" name="title" required minLength={2} maxLength={160} aria-label={t.offers.titleAr} placeholder={t.offers.titleAr} className="ui-input min-h-12" />
              <select id="m-type" name="housing_type" required defaultValue="maison" aria-label={t.sim.step1} className="ui-input col-span-2 min-h-12">
                {TYPES.map((x) => (
                  <option key={x} value={x}>
                    {(t.requests.types as Record<string, string>)[x] ?? x}
                  </option>
                ))}
              </select>
              {/* المساحة والطوابق في سطر وحدهم (عمود «auto» ما يتّسعش) */}
              <div className="col-span-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2.5">
                <input id="m-area" name="area_m2" required inputMode="decimal" dir="ltr" aria-label={t.models.area} placeholder={`${t.models.area} (${t.projects.squareMeters})`} className="ui-input min-h-12 min-w-0" />
                <select id="m-floors" name="floors" defaultValue="1" aria-label={t.sim.floors} className="ui-input min-h-12 min-w-0">
                  {[1, 2, 3, 4, 5].map((x) => (
                    <option key={x} value={x}>
                      {`${t.sim.floors}: ${formatNumber(x)}`}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit" id="m-save" className={`${btnPrimary} col-span-2 min-h-12`}>
                {e.modelSave}
              </button>
            </StayForm>
          </Sheet>
        </>
      )}
      <StayToast close={t.safhati.packs.close} />
    </>
  )
}
