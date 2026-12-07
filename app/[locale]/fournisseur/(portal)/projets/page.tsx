import { notFound } from 'next/navigation'
import { Card, Empty, Field, Flash, PageHeader, Pill, btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import {
  createPartnerProjectAction,
  deletePartnerProjectAction,
  removeProjectPhotoAction,
  uploadProjectPhotoAction,
} from '@/lib/actions/portfolio'
import { requireSupplier } from '@/lib/auth'
import { fileImage, gridSizes } from '@/lib/file-image'
import { formatQuantity } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getRunningPack } from '@/lib/partner-queries'
import { partnerSpaceOf, refProjectAllowance } from '@/lib/partners'
import { getPartnerProjects } from '@/lib/portfolio-queries'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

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
  const govName = (code: string | null) => (code ? nameOf(locale, governorates.find((g) => g.code === code)) : null)

  return (
    <>
      <PageHeader title={n.refProjectsTitle} lede={n.refProjectsLede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="mb-5 flex flex-wrap gap-2">
        <Pill tone="gold">
          {n.refProjectsTitle}: <span className="num font-bold">{formatQuantity(projects.length)}</span> / <span className="num">{formatQuantity(maxProjects)}</span>
        </Pill>
      </div>

      <div className="grid gap-5">
        {projects.length < maxProjects && (
          <Card title={n.refProjectAdd}>
            <form action={createPartnerProjectAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="kind" value="reference" />
              <Field label={n.projectTitle}>
                <input name="title" required minLength={2} maxLength={120} className="ui-input" />
              </Field>
              <Field label={n.projectTitleFr} optional={t.common.optional}>
                <input name="title_fr" dir="ltr" lang="fr" maxLength={120} className="ui-input" />
              </Field>
              <Field label={n.supplyModeLabel}>
                <select name="supply_mode" defaultValue="supply_only" className="ui-input">
                  <option value="supply_only">{n.rfqModes.supply_only}</option>
                  <option value="supply_install">{n.rfqModes.supply_install}</option>
                </select>
              </Field>
              <Field label={t.suppliers.governorate} optional={t.common.optional}>
                <select name="governorate_code" defaultValue="" className="ui-input">
                  <option value="">—</option>
                  {governorates.map((g) => (
                    <option key={g.code} value={g.code}>
                      {nameOf(locale, g)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={n.projectYear} optional={t.common.optional}>
                <input name="year" type="number" min={1980} max={2035} dir="ltr" className="ui-input" />
              </Field>
              <div className="sm:col-span-2">
                <Field label={n.projectSummary} optional={t.common.optional}>
                  <textarea name="summary" rows={3} maxLength={1200} className="ui-input" />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <button type="submit" className={btnPrimary}>
                  {n.refProjectAdd}
                </button>
              </div>
            </form>
          </Card>
        )}

        <Card title={n.refProjectsTitle}>
          {projects.length === 0 ? (
            <Empty>{n.refProjectEmpty}</Empty>
          ) : (
            <div className="grid gap-5">
              {projects.map((proj) => (
                <article key={proj.id} id={`project-${proj.id}`} className="scroll-mt-4 rounded-[18px] border-[1.5px] border-line bg-surface p-4 shadow-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="display text-base font-semibold text-ink">{locale === 'fr' && proj.title_fr ? proj.title_fr : proj.title}</h3>
                      <p className="mt-0.5 text-xs text-muted">
                        {[proj.supply_mode ? n.rfqModes[proj.supply_mode] : null, govName(proj.governorate_code), proj.year ? String(proj.year) : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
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
                        {t.partners.addPhoto} ({formatQuantity(proj.photos.length)}/{formatQuantity(maxPhotos)})
                      </button>
                    </form>
                  )}
                </article>
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
