import { Btn, Chips, Empty, Notice, Pager, Search, Sheet, withN, withParam, type Chip } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { ProjectCard, RequestCard } from '@/components/admin/projects/FileCards'
import { FILE_CHIPS, chipHref, newestFirst, type FileChip } from '@/components/admin/projects/files'
import { getOpenRequests, getProjectCovers, getProjectFormData, getProjectList, LIST_CAP, type ProjectCardRow, type ProjectTab, type RequestCardRow } from '@/components/admin/projects/queries'
import ProjectForm from '@/components/ProjectForm'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { PROJECT_STATUSES } from '@/lib/estimate-rules'
import { formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { FILE_STAGES, withContractPriced, type FileStage, type FileStep } from '@/lib/project-file'
import { getFileStepsOf } from '@/lib/project-file-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).v4admin.nav.files }
}

/** 48 cards = full rows of 4 on a wide screen and of 2 on a phone */
const PER_PAGE = 48
const NEW_SHEET = 'ak-new-project'

type Card = { at: string; p?: ProjectCardRow; r?: RequestCardRow }

/**
 * «الملفّات» (order F, owner 07/12/2026: "10 or 100 times easier"; rule F6.7). One job: find a file and open it.
 * - One search (name, ref or client) and 4 chips: open files · mine · handed over · archive.
 * - A file is a project, or a request that has no project yet (stage «المطلب», for those who may read requests): one
 *   list, the newest first.
 * - Photo cards, 2 per row on a phone and 4 on a wide screen: the photo with the stage on it, the name, the client and
 *   city, the 7 bars. No next step on the cards («توّا» says it), no numbers.
 * - A new project stays one tap away (a quiet button next to the search), in the sheet.
 * Speed: the session, then one wait (projects with counts and their files' facts + requests), then one (steps + photos):
 * the steps only ask the quote-step files' unconfirmed lines (09/12/2026, report #4: was 7 reads + one per worksite). 48 cards per page.
 */
export default async function FilesPage({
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
  // the chip from `?status=`: done / archived, or one exact status from an old link (counted in the open files)
  const exact = sp.status && (PROJECT_STATUSES as readonly string[]).includes(sp.status) ? sp.status : null
  const tab: ProjectTab = exact === 'done' || exact === 'archived' ? exact : 'open'
  const status = exact && exact !== 'done' && exact !== 'archived' ? exact : null
  const q = (sp.q ?? '').trim().slice(0, 80)
  // speed (Agent 1, 11/12/2026): the list needs only the address — it starts with the session, and each file's step as
  // soon as the list is here (they waited for the session and the requests). Nothing is used before `requireStaff`
  const listRead = started(getProjectList({ q, tab, status }))
  const stepsRead = started(listRead.then(({ rows }) => (rows.length ? getFileStepsOf(rows.map(withContractPriced)) : new Map<string, FileStep>())))
  const session = await requireStaff(locale, 'projects.read')
  const canManage = session.permissions.has('projects.file')
  const seesRequests = session.permissions.has('citizens.read')
  const base = `/${locale}/admin/projets`
  // `?etape=` from old links still filters (no chips for it any more)
  const stage = sp.etape && (FILE_STAGES as readonly string[]).includes(sp.etape) ? (sp.etape as FileStage) : null
  const page = Math.max(1, Math.min(50, Number.parseInt(sp.page ?? '1', 10) || 1))
  const creating = canManage && sp.nouveau === '1'
  const mine = sp.moi === '1'
  const me = session.userId
  const withRequests = seesRequests && !status

  const seesPhotos = session.permissions.has('sites.all') || session.permissions.has('media.publish')
  const coversRead = started(seesPhotos ? listRead.then(({ rows }) => getProjectCovers(rows.map((p) => p.id))) : Promise.resolve(new Map<string, string>()))
  const [{ rows: all, tabs }, form, requests] = await Promise.all([
    listRead,
    creating ? getProjectFormData() : Promise.resolve(null),
    withRequests ? getOpenRequests(q) : Promise.resolve([] as RequestCardRow[]),
  ])
  const [steps, covers] = await Promise.all([stepsRead, coversRead])

  // «مشاريعي»: the projects I lead and the requests given to me (out of the rows already read, no extra query)
  const myProjects = all.filter((p) => p.technical_lead_id === me)
  const myRequests = requests.filter((r) => r.assigned_to === me)
  const projects = (mine ? myProjects : all).filter((p) => !stage || steps.get(p.id)?.stage === stage)
  const openRequests = tab === 'open' && (!stage || stage === 'demande') ? (mine ? myRequests : requests) : []
  const cards: Card[] = newestFirst<Card>(
    projects.map((p) => ({ at: p.created_at, p })),
    openRequests.map((r) => ({ at: r.created_at, r })),
  )
  const shown = cards.slice((page - 1) * PER_PAGE, page * PER_PAGE)

  // the list as it is (without the sheet), and the same list with one param changed: always built from the bare path,
  // never from a URL that already has its `?` (that made `?status=done?status=done&etape=…`)
  const query = { ...sp, nouveau: undefined }
  const here = withParam(base, query, 'nouveau', null)
  const linkWith = (key: string, value: string | null) => withParam(base, query, key, value)
  const chip: FileChip = tab === 'done' ? 'done' : tab === 'archived' ? 'archived' : mine ? 'mine' : 'all'
  const counts: Record<FileChip, number | undefined> = {
    all: tabs.open + requests.length,
    mine: tab === 'open' ? myProjects.length + myRequests.length : undefined,
    done: tabs.done,
    archived: tabs.archived,
  }
  const labels: Record<FileChip, string> = { all: v.kit.all, mine: w.mine, done: w.done, archived: w.archived }
  const chips: Chip[] = FILE_CHIPS.map((c) => ({ href: chipHref(base, c, q), label: labels[c], count: counts[c], on: c === chip }))

  return (
    <>
      <h1 className="sr-only">{v.nav.files}</h1>
      <div className="ak-files-top">
        <Search action={base} q={q} placeholder={w.search} label={v.kit.search} keep={{ status: tab !== 'open' ? tab : (exact ?? undefined), moi: mine ? '1' : undefined }} />
        {canManage ? (
          <Btn href={linkWith('nouveau', '1')} kind="line" ai="factory">
            {t.projects.new}
          </Btn>
        ) : null}
      </div>
      <Chips label={w.statusLabel} items={chips} />
      {creating ? null : <Notice ok={sp.ok} err={sp.err} t={t} />}

      {shown.length === 0 ? (
        <Empty ai="factory" title={q || stage || status || mine || tab !== 'open' ? w.noneHere : t.projects.empty} />
      ) : (
        // admin compact (09/12/2026): many files scroll inside their own box
        <Fit min={260} label={v.nav.files}>
          <ul id="projects-list" className="ak-pcards">
            {shown.map((c) =>
              c.p ? (
                <li key={c.p.id} data-project={c.p.ref}>
                  <ProjectCard p={c.p} step={steps.get(c.p.id) ?? null} cover={covers.get(c.p.id) ?? null} href={`${base}/${c.p.id}`} locale={locale} t={t} />
                </li>
              ) : c.r ? (
                <li key={c.r.id} data-request={c.r.ref}>
                  <RequestCard r={c.r} href={`/${locale}/admin/demandes/${c.r.id}`} locale={locale} t={t} />
                </li>
              ) : null,
            )}
          </ul>
        </Fit>
      )}
      {cards.length > PER_PAGE ? <Pager page={page} hasNext={page * PER_PAGE < cards.length} hrefOf={(n) => linkWith('page', n > 1 ? String(n) : null)} words={v.kit} /> : null}
      {all.length >= LIST_CAP && !stage ? <p className="ak-sub">{withN(v.kit.rows, formatNumber(LIST_CAP))}</p> : null}

      {form ? (
        <Sheet id={NEW_SHEET} title={t.projects.new} kicker={t.projects.newLede} size="wide" defaultOpen closeHref={here} closeLabel={v.close}>
          <Notice err={sp.err} t={t} />
          <ProjectForm locale={locale} t={t} {...form} values={{ technical_lead_id: session.userId }} contract={session.permissions.has('projects.contract')} />
        </Sheet>
      ) : null}
    </>
  )
}
