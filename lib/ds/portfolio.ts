import 'server-only'
import { formatNumber } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import type { PartnerCard } from '@/lib/partner-queries'
import { getArchitectCollections, getPartnerProjects, type PartnerProject } from '@/lib/portfolio-queries'

/**
 * Packs v2 (main afcd229) في صفحات التصميم (07/12/2026): الخدمات وملفّ الأعمال للمعماري والمعماري الداخلي، والمشاريع
 * المرجعية للمزوّد والشركات (موش البنك). نفس القراءات ونفس الحدود متاع الصفحة القديمة (حدود الباك على الشريك، وإلّا
 * 2 مجموعات · 6 مشاريع · 8 تصاور، و3 مشاريع مرجعية · 4 تصاور)، والنصوص باللغة (title_fr · summary_fr · name_fr).
 * الشكل اللي يرجع (DsWork) هو نفسو DsProject متاع ArchitectPortfolio وPvProject متاع PartnerSlots.
 */

export type DsWork = { id: string; title: string; photo: string | null; line: string[]; roles: string[]; summary: string | null }

type Limits = Pick<PartnerCard, 'supplier_id' | 'mission_types' | 'max_collections' | 'max_projects' | 'max_project_photos' | 'max_ref_projects' | 'max_article_photos'>

const lang = (fr: boolean, ar: string | null, frText: string | null): string | null => (fr && frText ? frText : ar)
const photoOf = (p: PartnerProject): string | null => (p.photos[0] ? `/api/files/partner/${p.photos[0].id}` : null)

/** المعماري (والمعماري الداخلي): «الخدمات اللي يقدّمها» (mission_types)، المجموعات، ومشاريع ملفّ الأعمال بدورو في كلّ واحد */
export async function architectWorks(partner: Limits, locale: Locale, t: Dict, zoneOf: (code: string | null) => string): Promise<{ services: string[]; collections: string[]; projects: DsWork[] }> {
  const fr = locale === 'fr'
  const missions = t.archi.missions as Record<string, string>
  const services = [...new Set(partner.mission_types ?? [])].map((m) => missions[m] ?? m)
  const [cols, rows] = await Promise.all([
    getArchitectCollections(partner.supplier_id, partner.max_collections ?? 2),
    getPartnerProjects(partner.supplier_id, 'portfolio', { maxProjects: partner.max_projects ?? 6, maxPhotosPerProject: partner.max_project_photos ?? 8 }),
  ])
  const colName = new Map(cols.map((c) => [c.id, lang(fr, c.name, c.name_fr) ?? c.name]))
  const projects = rows.map((p) => ({
    id: p.id,
    title: lang(fr, p.title, p.title_fr) ?? p.title,
    photo: photoOf(p),
    line: [p.collection_id ? (colName.get(p.collection_id) ?? '') : '', zoneOf(p.governorate_code), p.year ? String(p.year) : '', p.area_m2 ? `${formatNumber(p.area_m2)} m²` : ''].filter(Boolean),
    roles: p.roles.map((r) => t.nav.projectRoles[r] ?? r),
    summary: lang(fr, p.summary, p.summary_fr),
  }))
  return { services, collections: cols.map((c) => colName.get(c.id) ?? c.name), projects }
}

/** المزوّد والشركات: المشاريع المرجعية (توريد وحدو ولّا مع تركيب · الولاية · العام) */
export async function referenceWorks(partner: Limits, locale: Locale, t: Dict, zoneOf: (code: string | null) => string): Promise<DsWork[]> {
  const fr = locale === 'fr'
  const rows = await getPartnerProjects(partner.supplier_id, 'reference', { maxProjects: partner.max_ref_projects ?? 3, maxPhotosPerProject: partner.max_article_photos ?? 4 })
  return rows.map((p) => ({
    id: p.id,
    title: lang(fr, p.title, p.title_fr) ?? p.title,
    photo: photoOf(p),
    line: [p.supply_mode ? t.nav.rfqModes[p.supply_mode] : '', zoneOf(p.governorate_code), p.year ? String(p.year) : ''].filter(Boolean),
    roles: [],
    summary: lang(fr, p.summary, p.summary_fr),
  }))
}
