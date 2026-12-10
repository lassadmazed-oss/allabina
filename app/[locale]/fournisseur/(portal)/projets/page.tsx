import { notFound } from 'next/navigation'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { DoorHead, Empty, Flash } from '@/components/espaces/kit'
import { btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import {
  createPartnerProjectAction,
  deletePartnerProjectAction,
  removeProjectPhotoAction,
  uploadProjectPhotoAction,
} from '@/lib/actions/portfolio'
import { requireSupplier } from '@/lib/auth'
import { fileImage, gridSizes } from '@/lib/file-image'
import { formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getRunningPack } from '@/lib/partner-queries'
import { partnerSpaceOf, refProjectAllowance } from '@/lib/partners'
import { getPartnerProjects } from '@/lib/portfolio-queries'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import { limitText } from '@/lib/pack-limits'

const ADD = 'ref-project-add-sheet'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).nav.refProjectsTitle }
}

/**
 * المشاريع المرجعية للمزوّد: مشاريع ورّى فيها أو ركّب فيها سلعتو (3 / 10 / 25 حسب الباك).
 */
export default async function SupplierReferenceProjectsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const n = t.nav
  const session = await requireSupplier(locale)

  const [{ data: sup }, pack, projects, governorates] = await Promise.all([
    sb().from('suppliers').select('trade').eq('id', session.supplierId).maybeSingle(),
    getRunningPack(session.supplierId),
    getPartnerProjects(session.supplierId, 'reference'),
    getGovernorates(),
  ])
  if (partnerSpaceOf(sup?.trade as string | null) !== 'supplier') notFound()

  const maxProjects = refProjectAllowance(pack)
  const maxPhotos = Math.max(6, pack?.max_article_photos ?? 6)
  const govName = (code: string | null) =>
    code
      ? nameOf(
          locale,
          governorates.find((g) => g.code === code),
        )
      : null
  const opt = <small> · {t.common.optional}</small>
  const quota = `${n.refProjectsTitle}: ${ltr(`${formatQuantity(projects.length)}/${formatQuantity(maxProjects)}`)}`

  return (
    <>
      {/* compact (manager 09/12/2026): one head row with the one action; the projects first; the add form is a sheet */}
      <DoorHead title={n.refProjectsTitle} lead={quota}>
        {projects.length < maxProjects && (
          <SheetOpen target={ADD} id="ref-project-add-open" className="es-btn es-btn-yellow es-btn-sm">
            {n.refProjectAdd}
          </SheetOpen>
        )}
      </DoorHead>
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {projects.length === 0 ? (
        <Empty icon="crane" title={n.refProjectEmpty} text={n.refProjectsLede} id="ref-projects-empty" />
      ) : (
        <div className="grid gap-5">
          {projects.map((proj) => (
            <article key={proj.id} id={`project-${proj.id}`} className="scroll-mt-4 rounded-[18px] border-[1.5px] border-line bg-surface p-4 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="display text-base font-semibold text-ink">{locale === 'fr' && proj.title_fr ? proj.title_fr : proj.title}</h3>
                  <p className="mt-0.5 text-xs text-muted">{[proj.supply_mode ? n.rfqModes[proj.supply_mode] : null, govName(proj.governorate_code), proj.year ? String(proj.year) : null].filter(Boolean).join(' · ')}</p>
                </div>
                <form action={deletePartnerProjectAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="kind" value="reference" />
                  <input type="hidden" name="id" value={proj.id} />
                  <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                    {t.partners.remove}
                  </button>
                </form>
              </div>
              {proj.summary && <p className="mt-2 text-sm leading-6 text-ink-soft">{proj.summary}</p>}

              {proj.photos.length > 0 && (
                <ul className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {proj.photos.map((ph) => (
                    <li key={ph.id} className="overflow-hidden rounded-[14px] border border-line bg-surface-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img {...fileImage(`/api/files/partner/${ph.id}`, 'card', gridSizes({ base: 2, sm: 4 }))} alt={ph.caption ?? proj.title} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                      <div className="flex items-center justify-between gap-1 px-2 py-1 text-xs">
                        <span className="truncate text-muted">{ph.caption ?? ''}</span>
                        <form action={removeProjectPhotoAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="kind" value="reference" />
                          <input type="hidden" name="media_id" value={ph.id} />
                          <button type="submit" className="font-semibold text-bad hover:underline">
                            {t.partners.remove}
                          </button>
                        </form>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {proj.photos.length < maxPhotos && (
                <form action={uploadProjectPhotoAction} className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="kind" value="reference" />
                  <input type="hidden" name="project_id" value={proj.id} />
                  <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required className="text-xs text-muted" />
                  <input name="caption" maxLength={120} placeholder={t.partners.caption} className="ui-input max-w-xs" />
                  <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
                    {t.partners.addPhoto}{' '}
                    <span className="num" dir="ltr">
                      ({formatQuantity(proj.photos.length)}/{limitText(maxPhotos, '∞', formatQuantity)})
                    </span>
                  </button>
                </form>
              )}
            </article>
          ))}
        </div>
      )}

      {projects.length < maxProjects && (
        <Sheet id={ADD} title={n.refProjectAdd} kicker={quota} closeLabel={t.v4espaces.frame.close}>
          <form action={createPartnerProjectAction} className="es-form" id="ref-project-add">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="kind" value="reference" />
            <label className="es-field">
              <span>{n.projectTitle}</span>
              <input name="title" required minLength={2} maxLength={120} className="es-input" />
            </label>
            <label className="es-field">
              <span>
                {n.projectTitleFr}
                {opt}
              </span>
              <input name="title_fr" dir="ltr" lang="fr" maxLength={120} className="es-input" />
            </label>
            <div className="es-form-row">
              <label className="es-field">
                <span>{n.supplyModeLabel}</span>
                <select name="supply_mode" defaultValue="supply_only" className="es-input">
                  <option value="supply_only">{n.rfqModes.supply_only}</option>
                  <option value="supply_install">{n.rfqModes.supply_install}</option>
                </select>
              </label>
              <label className="es-field">
                <span>
                  {t.suppliers.governorate}
                  {opt}
                </span>
                <select name="governorate_code" defaultValue="" className="es-input">
                  <option value="">—</option>
                  {governorates.map((g) => (
                    <option key={g.code} value={g.code}>
                      {nameOf(locale, g)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="es-field">
              <span>
                {n.projectYear}
                {opt}
              </span>
              <input name="year" type="number" min={1980} max={2035} dir="ltr" className="es-input" />
            </label>
            <label className="es-field">
              <span>
                {n.projectSummary}
                {opt}
              </span>
              <textarea name="summary" rows={3} maxLength={1200} className="es-input" />
            </label>
            <button type="submit" className="es-btn es-btn-yellow es-btn-block">
              {n.refProjectAdd}
            </button>
          </form>
        </Sheet>
      )}
    </>
  )
}
