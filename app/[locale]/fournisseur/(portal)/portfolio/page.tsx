import { notFound } from 'next/navigation'
import { Card, Empty, Field, Flash, PageHeader, Pill, btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import {
  createCollectionAction,
  createPartnerProjectAction,
  deleteCollectionAction,
  deletePartnerProjectAction,
  removeProjectPhotoAction,
  uploadProjectPhotoAction,
} from '@/lib/actions/portfolio'
import { requireSupplier } from '@/lib/auth'
import { fileImage, gridSizes } from '@/lib/file-image'
import { formatQuantity } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getRunningPack } from '@/lib/partner-queries'
import {
  ARCHITECT_ROLES,
  PORTFOLIO_CATEGORIES,
  collectionAllowance,
  partnerSpaceOf,
  portfolioProjectAllowance,
  projectPhotoAllowance,
} from '@/lib/partners'
import { getArchitectCollections, getPartnerProjects } from '@/lib/portfolio-queries'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).nav.portfolioTitle }
}

/**
 * ملفّ أعمال المعماري والمعماري الداخلي:
 * مجموعات (ديار، محلاّت، تجديد…) ومشاريع بصور لكلّ مشروع، مع تحديد دور المعماري بالضبط في كلّ مشروع.
 */
export default async function ArchitectPortfolioPage({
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

  const [{ data: sup }, pack, collections, projects, governorates] = await Promise.all([
    sb().from('suppliers').select('trade').eq('id', session.supplierId).maybeSingle(),
    getRunningPack(session.supplierId),
    getArchitectCollections(session.supplierId),
    getPartnerProjects(session.supplierId, 'portfolio'),
    getGovernorates(),
  ])
  if (partnerSpaceOf(sup?.trade as string | null) !== 'architect') notFound()

  const maxCollections = collectionAllowance(pack)
  const maxProjects = portfolioProjectAllowance(pack)
  const maxPhotos = projectPhotoAllowance(pack)
  const govName = (code: string | null) => (code ? nameOf(locale, governorates.find((g) => g.code === code)) : null)

  return (
    <>
      <PageHeader title={n.portfolioTitle} lede={n.portfolioLede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="mb-5 flex flex-wrap gap-2">
        <Pill tone="blue">
          {n.collectionsTitle}: <span className="num font-bold">{formatQuantity(collections.length)}</span> / <span className="num">{formatQuantity(maxCollections)}</span>
        </Pill>
        <Pill tone="gold">
          {n.projectsTitle}: <span className="num font-bold">{formatQuantity(projects.length)}</span> / <span className="num">{formatQuantity(maxProjects)}</span>
        </Pill>
        <Pill tone="gray">
          {n.projectPhotos}: <span className="num font-bold">{formatQuantity(maxPhotos)}</span>
        </Pill>
      </div>

      <div className="grid gap-5">
        {/* ── المجموعات ── */}
        <Card title={n.collectionsTitle}>
          {collections.length > 0 && (
            <ul id="portfolio-collections" className="mb-4 flex flex-wrap gap-2">
              {collections.map((c) => (
                <li key={c.id} className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-line bg-white px-3.5 py-1.5 font-display text-sm">
                  <span className="font-medium text-ink">{locale === 'fr' && c.name_fr ? c.name_fr : c.name}</span>
                  <span className="text-xs text-muted">· {n.collectionCategories[c.category]}</span>
                  <form action={deleteCollectionAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={c.id} />
                    <button type="submit" className="text-xs font-semibold text-bad hover:underline">
                      ×
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}

          {collections.length < maxCollections && (
            <form action={createCollectionAction} className="grid gap-3 sm:grid-cols-3">
              <input type="hidden" name="locale" value={locale} />
              <Field label={n.collectionName}>
                <input name="name" required minLength={2} maxLength={80} className="ui-input" />
              </Field>
              <Field label={n.collectionNameFr} optional={t.common.optional}>
                <input name="name_fr" dir="ltr" lang="fr" maxLength={80} className="ui-input" />
              </Field>
              <Field label={n.collectionCategory}>
                <select name="category" defaultValue="maisons" className="ui-input">
                  {PORTFOLIO_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {n.collectionCategories[cat]}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="sm:col-span-3">
                <button type="submit" className={btnGhost}>
                  {n.collectionAdd}
                </button>
              </div>
            </form>
          )}
        </Card>

        {/* ── إضافة مشروع ── */}
        {projects.length < maxProjects && (
          <Card title={n.projectAdd}>
            <form action={createPartnerProjectAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="kind" value="portfolio" />
              <Field label={n.projectTitle}>
                <input name="title" required minLength={2} maxLength={120} className="ui-input" />
              </Field>
              <Field label={n.projectTitleFr} optional={t.common.optional}>
                <input name="title_fr" dir="ltr" lang="fr" maxLength={120} className="ui-input" />
              </Field>
              <Field label={n.collectionsTitle} optional={t.common.optional}>
                <select name="collection_id" defaultValue="" className="ui-input">
                  <option value="">{n.collectionNone}</option>
                  {collections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {locale === 'fr' && c.name_fr ? c.name_fr : c.name}
                    </option>
                  ))}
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
              <Field label={n.projectArea} optional={t.common.optional}>
                <input name="area_m2" type="number" min={10} max={100000} dir="ltr" className="ui-input" />
              </Field>
              <div className="sm:col-span-2">
                <p className="mb-1.5 font-display text-[0.8125rem] font-medium text-ink">{n.projectRolesLabel}</p>
                <div className="flex flex-wrap gap-3">
                  {ARCHITECT_ROLES.map((r) => (
                    <label key={r} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-line bg-white px-3.5 py-1.5 font-display text-sm text-ink transition hover:border-[#cfc8b6] has-[:checked]:border-ink has-[:checked]:bg-gold-soft">
                      <input type="checkbox" name="roles" value={r} className="accent-brand" />
                      {n.projectRoles[r]}
                    </label>
                  ))}
                </div>
              </div>
              <div className="sm:col-span-2">
                <Field label={n.projectSummary} optional={t.common.optional}>
                  <textarea name="summary" rows={3} maxLength={1200} className="ui-input" />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <button type="submit" className={btnPrimary}>
                  {n.projectAdd}
                </button>
              </div>
            </form>
          </Card>
        )}

        {/* ── قائمة المشاريع وصورها ── */}
        <Card title={n.projectsTitle}>
          {projects.length === 0 ? (
            <Empty>{n.projectEmpty}</Empty>
          ) : (
            <div className="grid gap-5">
              {projects.map((proj) => {
                const col = collections.find((c) => c.id === proj.collection_id)
                return (
                  <article key={proj.id} id={`project-${proj.id}`} className="scroll-mt-4 rounded-[18px] border-[1.5px] border-line bg-surface p-4 shadow-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="display text-base font-semibold text-ink">{locale === 'fr' && proj.title_fr ? proj.title_fr : proj.title}</h3>
                        <p className="mt-0.5 text-xs text-muted">
                          {[col ? (locale === 'fr' && col.name_fr ? col.name_fr : col.name) : null, govName(proj.governorate_code), proj.year ? String(proj.year) : null, proj.area_m2 ? `${formatQuantity(proj.area_m2)} m²` : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      <form action={deletePartnerProjectAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="kind" value="portfolio" />
                        <input type="hidden" name="id" value={proj.id} />
                        <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                          {t.partners.remove}
                        </button>
                      </form>
                    </div>
                    {proj.roles.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {proj.roles.map((r) => (
                          <Pill key={r} tone="gold">
                            {n.projectRoles[r]}
                          </Pill>
                        ))}
                      </div>
                    )}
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
                                <input type="hidden" name="kind" value="portfolio" />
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
                        <input type="hidden" name="kind" value="portfolio" />
                        <input type="hidden" name="project_id" value={proj.id} />
                        <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required className="text-xs text-muted" />
                        <input name="caption" maxLength={120} placeholder={t.partners.caption} className="ui-input max-w-xs" />
                        <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
                          {t.partners.addPhoto} ({formatQuantity(proj.photos.length)}/{formatQuantity(maxPhotos)})
                        </button>
                      </form>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
