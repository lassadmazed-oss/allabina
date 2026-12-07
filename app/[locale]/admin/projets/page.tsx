import Link from 'next/link'
import { Btn, Chips, Empty, Notice, PageHead, Pager, Search, Sheet, Tabs, withN, withParam, type Chip } from '@/components/admin/kit'
import { getProjectCovers, getProjectFormData, getProjectList, LIST_CAP, PROJECT_TABS, type ProjectCardRow, type ProjectTab } from '@/components/admin/projects/queries'
import { PHOTOS, photoFile, type PhotoName } from '@/components/ds/v4/photos'
import ProjectForm from '@/components/ProjectForm'
import { requireStaff } from '@/lib/auth'
import { PROJECT_STATUSES } from '@/lib/estimate-rules'
import { fileImage } from '@/lib/file-image'
import { formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale, type Dict, type Locale } from '@/lib/i18n'
import { FILE_STAGES, withContractPriced, type FileStage, type FileStep } from '@/lib/project-file'
import { getFileSteps } from '@/lib/project-file-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).projects.title }
}

/** 48 cards = full rows of 4 on a wide screen and of 2 on a phone */
const PER_PAGE = 48
/** the 7 stages a project goes through (archived is a tab, not a step) */
const PATH: readonly FileStage[] = FILE_STAGES.filter((s) => s !== 'archive')
const NEW_SHEET = 'ak-new-project'

/** a project with no worksite photo yet shows the photo of its kind of building (public/ds/images) */
const TYPE_PHOTO: Record<string, PhotoName> = {
  maison: 'proj-house',
  villa: 'proj-villa',
  duplex: 'proj-villa',
  immeuble: 'proj-immeuble',
  lotissement: 'proj-building',
  extension: 'proj-extension',
  renovation: 'proj-renovation',
  amenagement: 'tile-interior',
  installation: 'phase-equip',
  cloture: 'tile-garden',
}

/**
 * «المشاريع» (V4, 07/12/2026). One job: find a project and open its file. One main action: a new project (in the sheet).
 * - Three tabs: in progress · handed over · archive. In progress, the stage chips say where each one is.
 * - Cards with a photo, 2 per row on a phone and 4 on a wide screen: the last worksite photo (for those who may see it),
 *   or the photo of its kind of building. Under it: the name, the client and city, the 7-step bar and what is next.
 * - Deleting stays on the project file ("more"), not on the list.
 * - The technical lead: an initials avatar in the photo's corner (full name on hover), gold when it is me; the «مشاريعي»
 *   chip keeps only the projects I lead (manager 07/12, by rule: owner to confirm).
 * Speed: the session, then one wait (rows + total + tab counts), then one (steps + photos). 48 cards per page.
 */
export default async function ProjectsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ q?: string; status?: string; etape?: string; moi?: string; page?: string; nouveau?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const v = t.v4admin
  const w = v.projects
  const session = await requireStaff(locale, 'projects.read')
  const canManage = session.permissions.has('projects.file')
  const base = `/${locale}/admin/projets`

  // the tab from `?status=`: done / archived, or one exact status from an old link (counted in "in progress")
  const exact = sp.status && (PROJECT_STATUSES as readonly string[]).includes(sp.status) ? sp.status : null
  const tab: ProjectTab = exact === 'done' || exact === 'archived' ? exact : 'open'
  const status = exact && exact !== 'done' && exact !== 'archived' ? exact : null
  const q = (sp.q ?? '').trim().slice(0, 80)
  const stage = sp.etape && (FILE_STAGES as readonly string[]).includes(sp.etape) ? (sp.etape as FileStage) : null
  const page = Math.max(1, Math.min(50, Number.parseInt(sp.page ?? '1', 10) || 1))
  const creating = canManage && sp.nouveau === '1'
  const mine = sp.moi === '1'
  const me = session.userId

  const [{ rows: all, total, tabs }, form] = await Promise.all([getProjectList({ q, tab, status }), creating ? getProjectFormData() : Promise.resolve(null)])
  const ids = all.map((p) => p.id)
  const seesPhotos = session.permissions.has('sites.all') || session.permissions.has('media.publish')
  const [steps, covers] = await Promise.all([all.length ? getFileSteps(all.map(withContractPriced)) : Promise.resolve(new Map<string, FileStep>()), seesPhotos ? getProjectCovers(ids) : Promise.resolve(new Map<string, string>())])

  // «مشاريعي»: the projects I lead, out of this tab's rows; the stage chips count inside that scope
  const mineCount = all.filter((p) => p.technical_lead_id === me).length
  const scoped = mine ? all.filter((p) => p.technical_lead_id === me) : all
  const byStage = new Map<FileStage, number>()
  for (const p of scoped) {
    const s = steps.get(p.id)?.stage
    if (s) byStage.set(s, (byStage.get(s) ?? 0) + 1)
  }
  const rows = stage ? scoped.filter((p) => steps.get(p.id)?.stage === stage) : scoped
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE)
  // the list as it is (without the sheet), and the same list with one param changed: always built from the bare path,
  // never from a URL that already has its `?` (that made `?status=done?status=done&etape=…`)
  const query = { ...sp, nouveau: undefined }
  const here = withParam(base, query, 'nouveau', null)
  const linkWith = (key: string, value: string | null) => withParam(base, query, key, value)
  const chips: Chip[] = []
  if (mineCount > 0 || mine) chips.push({ href: linkWith('moi', mine ? null : '1'), label: w.mine, count: mineCount, on: mine })
  if (tab === 'open' && byStage.size > 1) {
    chips.push({ href: linkWith('etape', null), label: v.kit.all, count: scoped.length, on: !stage })
    for (const s of PATH) if (byStage.has(s)) chips.push({ href: linkWith('etape', s), label: t.projectFile.stages[s], count: byStage.get(s), on: stage === s })
  }

  const tabHref = (x: ProjectTab) => {
    const s = new URLSearchParams()
    if (q) s.set('q', q)
    if (x !== 'open') s.set('status', x)
    return s.toString() ? `${base}?${s}` : base
  }

  return (
    <>
      <PageHead
        title={t.projects.title}
        sub={withN(w.count, formatNumber(total))}
        action={
          canManage ? (
            <Btn href={linkWith('nouveau', '1')} kind="gold" ai="factory">
              {t.projects.new}
            </Btn>
          ) : undefined
        }
      >
        <Search action={base} q={q} placeholder={w.search} label={v.kit.search} keep={{ status: exact ?? undefined, etape: stage ?? undefined, moi: mine ? '1' : undefined }} />
        <Tabs label={w.statusLabel} items={PROJECT_TABS.map((x) => ({ href: tabHref(x), label: w[x], count: tabs[x], on: x === tab }))} />
        {chips.length ? <Chips label={w.stagesLabel} items={chips} /> : null}
      </PageHead>
      {creating ? null : <Notice ok={sp.ok} err={sp.err} t={t} />}

      {shown.length === 0 ? (
        <Empty ai="factory" title={q || stage || status || mine ? w.noneHere : t.projects.empty} />
      ) : (
        <ul id="projects-list" className="ak-pcards">
          {shown.map((p) => (
            <li key={p.id} data-project={p.ref}>
              <ProjectCard p={p} step={steps.get(p.id) ?? null} cover={covers.get(p.id) ?? null} href={`${base}/${p.id}`} me={me} locale={locale} t={t} />
            </li>
          ))}
        </ul>
      )}
      {rows.length > PER_PAGE ? <Pager page={page} hasNext={page * PER_PAGE < rows.length} hrefOf={(n) => linkWith('page', n > 1 ? String(n) : null)} words={v.kit} /> : null}
      {total > LIST_CAP && !stage ? <p className="ak-sub">{withN(v.kit.rows, formatNumber(LIST_CAP))}</p> : null}

      {form ? (
        <Sheet id={NEW_SHEET} title={t.projects.new} kicker={t.projects.newLede} size="wide" defaultOpen closeHref={here} closeLabel={v.close}>
          <Notice err={sp.err} t={t} />
          <ProjectForm locale={locale} t={t} {...form} values={{ technical_lead_id: session.userId }} contract={session.permissions.has('projects.contract')} />
        </Sheet>
      ) : null}
    </>
  )
}

/** one project: its photo (with the lead's initial in the corner), its name, client and city, the 7-step bar and what is next */
function ProjectCard({ p, step, cover, href, me, locale, t }: { p: ProjectCardRow; step: FileStep | null; cover: string | null; href: string; me: string; locale: Locale; t: Dict }) {
  const w = t.v4admin.projects
  const f = t.projectFile
  const at = step ? PATH.indexOf(step.stage) : -1
  const city = nameOf(locale, p.governorates)
  const who = [p.client_name && !p.name.includes(p.client_name) ? p.client_name : null, city && city !== '—' ? city : null].filter(Boolean).join(' · ')
  const area = p.built_area_m2 === null ? null : Number(p.built_area_m2)
  const typeName = nameOf(locale, p.project_types)
  const typePhoto = TYPE_PHOTO[p.project_type_code ?? ''] ?? 'chantier-3'
  const photo = cover
    ? { ...fileImage(`/api/files/site/${cover}`, 'small'), alt: w.sitePhoto.replace('{name}', p.name), type: false }
    : { src: photoFile(typePhoto, PHOTOS[typePhoto].widths[0], 'webp'), alt: w.typePhoto.replace('{type}', typeName), type: true }
  const counted = step?.next === 'prices_confirm' || step?.next === 'report_validate' ? step.count : 0
  return (
    <Link href={href} className="ak-pc">
      <span className={`ak-pc-photo${photo.type ? ' ak-pc-photo--type' : ''}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- storage photo sized by /api/files, or a design photo */}
        <img src={photo.src} srcSet={'srcSet' in photo ? photo.srcSet : undefined} alt={photo.alt} loading="lazy" decoding="async" width={320} height={240} />
        {step ? <span className={`ak-pc-stage${step.next ? ' ak-pc-stage--now' : ''}`}>{f.stages[step.stage]}</span> : null}
        {p.lead?.full_name ? (
          <span className={`ak-pc-lead${p.technical_lead_id === me ? ' ak-pc-lead--me' : ''}`} title={p.lead.full_name}>
            <span aria-hidden="true">{[...p.lead.full_name.trim()][0]?.toLocaleUpperCase(locale) ?? '·'}</span>
            <span className="sr-only">{`${t.admin3.file.lead}: ${p.lead.full_name}`}</span>
          </span>
        ) : null}
      </span>
      <span className="ak-pc-body">
        <b className="ak-pc-name">{p.name}</b>
        {who ? <span className="ak-pc-who">{who}</span> : null}
        {at >= 0 ? (
          <span className="ak-pc-dots" role="img" aria-label={withN(w.progress, at + 1)}>
            {PATH.map((s, i) => (
              <i key={s} className={i < at ? 'on' : i === at ? 'now' : undefined} />
            ))}
          </span>
        ) : null}
        <span className="ak-pc-next">
          {step?.next ? f.actions[step.next] : f.none}
          {counted ? <> ({formatNumber(counted)})</> : null}
          {step?.who ? (
            <small>
              {' · '}
              {f.at} {f.who[step.who]}
            </small>
          ) : null}
        </span>
        <span className="ak-pc-meta">
          <bdi className="num">{ltr(p.ref)}</bdi>
          {area !== null ? ` · ${formatNumber(area, Number.isInteger(area) ? 0 : 2)} ${t.projects.squareMeters}` : ''}
          {p.status !== 'active' && p.status !== 'study' ? ` · ${t.projects.status[p.status as keyof typeof t.projects.status] ?? p.status}` : ''}
        </span>
      </span>
    </Link>
  )
}
