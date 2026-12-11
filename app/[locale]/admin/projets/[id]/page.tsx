import ClientOffersList from '@/components/ClientOffersList'
import Link from 'next/link'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { Btn, btn, Card, Empty, Field, FileSkeleton, FormActions, Input, MoreItem, Money, Notice, Select, Sheet, SheetButton, Skel, Stat, Stats, Submit, Table, Tabs, withN } from '@/components/admin/kit'
import { FileFacts, FileNext, FileStages } from '@/components/admin/projects/FileParts'
import { FileHero, FileStory, FileWho } from '@/components/admin/projects/FileTop'
import { TYPE_PHOTO } from '@/components/admin/projects/files'
import { getProjectCovers, getProjectFormData } from '@/components/admin/projects/queries'
import { fileStory } from '@/components/admin/projects/story'
import { PHOTOS, photoFile } from '@/components/ds/v4/photos'
import { fileImage } from '@/lib/file-image'
import { tunisToday } from '@/lib/sites'
import { TrashProjectSheet } from '@/components/admin/projects/TrashProject'
import { BudgetAlert, BudgetBar, ProjectDocuments } from '@/components/gestion'
import MetresCard from '@/components/MetresCard'
import { ContractCard, InstallmentsCard } from '@/components/ProjectCard'
import ProjectForm from '@/components/ProjectForm'
import ClientPaymentsCard from '@/components/client/ClientPaymentsCard'
import type { PaymentIn } from '@/lib/client-space-calc'
import { FileStagePill } from '@/components/ProjectFile'
import { ProjectPhases, ProjectPurchases, type Phase, type PhaseProgress, type RequestLine } from '@/components/ProjectTracking'
import { EstimateStatusPill, HousingStatusPill, ProjectStatusPill } from '@/components/status'
import TrashBar from '@/components/TrashBar'
import Icon from '@/components/Icon'
import { Pill, type Tone } from '@/components/ui'
import { createEstimateAction } from '@/lib/actions/estimates'
import { setProjectStatusAction } from '@/lib/actions/projects'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { getOffersByVersions } from '@/lib/client-offer-queries'
import { PROJECT_STATUSES } from '@/lib/estimate-rules'
import { getLots } from '@/lib/estimates'
import { formatDate, formatMoney, formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { budgetTotals } from '@/lib/budget'
import { getBudgetRows, getProjectDocuments } from '@/lib/gestion'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { PROJECT_CARD_DOCUMENTS, contractAmounts } from '@/lib/project-card'
import { currentVersion, fileStep, fileTabsFor, nextHrefOf, projectsOfClient, tabOf, type FileTab } from '@/lib/project-file'
import { getFileFacts } from '@/lib/project-file-queries'
import { getActiveStaff, getInstallments, getProjectClient } from '@/lib/project-queries'
import { getProjectFootprint } from '@/lib/project-trash'
import { getMissions } from '@/lib/mission-queries'
import { MISSION_TONE, isMissionStatus } from '@/lib/missions'
import { partnerSlug } from '@/lib/partners'
import { getSiteAccess } from '@/lib/site-queries'
import { sb } from '@/lib/supabase'
import { fileSummary } from '@/lib/esp-admin-queries'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { fill } from '@/lib/lbina-text'
import KeepFold from '@/components/admin/kit/KeepFold'

// the section's title, not the project's name: the title is computed before the permission check
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).projects.title }
}

type Named = { name_ar: string; name_fr: string }

type VersionLine = {
  id: string
  estimate_id: string
  ref: string
  title: string
  version_no: number
  status: string
  total: number | null
  tax_mode: string
  created_at: string
}

type LinkedRequest = { id: string; ref: string; status: string; created_at: string; citizen_id: string; citizens: { full_name: string } | null }
type OtherProject = { id: string; ref: string; name: string; status: string; created_at: string }
type ReportLine = { ref: string; report_date: string; status: string }

const REPORT_TONE: Record<string, Tone> = { draft: 'gray', submitted: 'amber', validated: 'green' }
const EDIT_SHEET = 'ak-edit-project'
const MORE_SHEET = 'ak-file-more'
const ESTIMATE_SHEET = 'ak-new-estimate'

/**
 * ONE project's file (V4, 07/12/2026, the admin kit). "Open one project number and find the quote, the contract and the
 * report on the same page" (26/11), now compact (owner 07/12: "a lot more compact, less bullshit, simpler"):
 * - head: back to the list, the name, ref · city · m², the 7 stages as a strip; rare actions (delete) behind "more".
 * - ONE dark band: the next step, who has it, since when, and its one button (lib/project-file.ts says where it goes).
 * - four tabs, each one screen (`?tab=`), each part behind its own permission (permissions are never merged).
 * - editing the card opens in the sheet (`?modifier=1`, its form read only then); a new quote too.
 * Speed: the worksite access starts with the project; the head paints with the project; the step and the open tab stream in
 * parallel behind Suspense (session → project → facts → tab, never one after the other on the main path).
 * The shared cards (metres, phases, purchases, contract, instalments, payments, documents, offers) keep their own look
 * until their owners move them to the kit.
 */
export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string; tab?: string; modifier?: string; supprimer?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const f = t.projectFile
  const v = t.v4admin
  // speed (Agent 1, 11/12/2026): the project row needs only the id — it starts with the session. Same gates, same order;
  // a bad id reads nothing. The file's facts and its client then start as soon as the row is here, beside the access
  // check and the photo (they waited for both before)
  const valid = isUuid(id)
  const projectRead = started(
    valid
      ? Promise.resolve(
          sb()
            .from('projects')
            .select('*, project_types(name_ar, name_fr), governorates(name_ar, name_fr), finishing_levels(name_ar, name_fr), construction_methods(name_ar, name_fr), lead:users!projects_technical_lead_id_fkey(full_name), contract_offer:client_offers!projects_contract_offer_id_fkey(ref, amount_ht), bringer:staff_files!projects_brought_by_staff_fkey(id, full_name)')
            .eq('id', id)
            .maybeSingle(),
        )
      : Promise.resolve(null),
  )
  const session = await requireStaff(locale, 'projects.read')
  const has = (p: string) => session.permissions.has(p)
  if (!valid) notFound()

  const base = `/${locale}/admin/projets`
  const here = `${base}/${id}`
  // the project card in detail (25/11/2026): the card, the contract, the status and the phases, each by its own permission
  const canManage = has('projects.file')
  // quotes and their amounts (and with them the contract amount and its instalments): only for who may read them
  const canSeeEstimates = has('estimates.read')
  // the project's documents open with the purchases or the budget permission (app/api/files)
  const canSeeDocuments = has('purchases.read') || has('budgets.read')
  // requests, offers and clients: the same permission as the request page
  const seesClients = has('citizens.read')

  // the parts this account sees under «كلّ التفاصيل»: overview and worksite for all (projects.read), the rest by permission
  const tabs = fileTabsFor(has)
  // order F (07/12): no ?tab= = the file alone, every part folded (nothing more is read); ?tab=x opens that part (old links
  // ?tab=devis… and the next-step button open the part their content moved to)
  const wanted = tabOf(sp.tab)
  const open: FileTab | null = wanted && tabs.includes(wanted) ? wanted : null
  const tab: FileTab = open ?? tabs[0]
  // the page as it is without a sheet: where the edit sheet closes to (the open part stays open)
  const page = open ? `${here}?tab=${open}` : here
  const sheetHref = (key: 'modifier' | 'supprimer') => `${page}${page.includes('?') ? '&' : '?'}${key}=1`
  const editHref = sheetHref('modifier')
  const editing = canManage && sp.modifier === '1'
  // the bin (30/11/2026), in the sheet since V4: `projects.delete` only; the sheet itself says when the project may not go
  const trashing = !editing && has('projects.delete') && sp.supprimer === '1'
  // «استوديو التصميم» (A3, origin/v1): the next step's gold button says the step in its own words
  const e = espAdmin(locale)

  // speed (V4, 07/12): the worksite access starts with the project, and the head paints as soon as the project is read.
  // The step (facts) and the open tab are read together after it and come in Suspense.
  const accessRead = getSiteAccess(session, id)
  // the file's photo: the last worksite photo for those the file route lets see it, else the photo of its kind of building
  const seesPhotos = has('sites.all') || has('media.publish')
  const extrasRead = started(
    Promise.all([
      editing ? getProjectFormData() : Promise.resolve(null),
      trashing ? getProjectFootprint(id) : Promise.resolve(null),
      seesPhotos ? getProjectCovers([id]) : Promise.resolve(new Map<string, string>()),
    ]),
  )
  const { data: project } = (await projectRead)!
  if (!project) notFound()
  const status = project.status as string
  const deletedAt = (project.deleted_at as string | null) ?? null

  // started: while the photo (extrasRead) is awaited below, an error there must not leave these two unhandled
  const factsRead = started(
    getFileFacts([{ id, status, created_at: project.created_at as string, contract_signed_on: project.contract_signed_on as string | null, contract_priced: project.contract_amount !== null }]).then(
      (facts) => facts.get(id)!,
    ),
  )
  const stepRead = factsRead.then(fileStep)
  // who the file is for: read once, for the top (call · WhatsApp) and the card under «كلّ التفاصيل»
  const clientRead = started(getProjectClient({ id, client_name: project.client_name as string | null, client_phone: project.client_phone as string | null }, seesClients))
  const [form, footprint, covers] = await extrasRead
  const leadName = (project.lead as unknown as { full_name: string } | null)?.full_name ?? '—'
  const bringer = (project.bringer as unknown as { id: string; full_name: string } | null) ?? null
  // under the title: ref · city · area (the creation date is on the card)
  const area = project.built_area_m2 === null ? null : Number(project.built_area_m2)
  const lede = [
    ltr(project.ref as string),
    nameOf(locale, project.governorates as unknown as Named | null),
    area === null ? '' : `${formatNumber(area, Number.isInteger(area) ? 0 : 2)} ${t.projects.squareMeters}`,
  ]
    .filter((x) => x && x !== '—')
    .join(' · ')
  // the bin (30/11/2026): an "active" project (the one being built) does not go to the bin; change its status first
  const canTrash = has('projects.delete') && !deletedAt && status !== 'active'
  const cover = covers.get(id)
  const typePhoto = TYPE_PHOTO[(project.project_type_code as string | null) ?? ''] ?? 'chantier-3'
  const heroPhoto = cover
    ? { ...fileImage(`/api/files/site/${cover}`, 'wide'), alt: v.projects.sitePhoto.replace('{name}', project.name as string) }
    : {
        src: photoFile(typePhoto, PHOTOS[typePhoto].widths[0], 'webp'),
        srcSet: PHOTOS[typePhoto].widths.map((w) => `${photoFile(typePhoto, w, 'webp')} ${w}w`).join(', '),
        alt: v.projects.typePhoto.replace('{type}', nameOf(locale, project.project_types as unknown as Named | null)),
      }

  return (
    <>
      <FileHero
        photo={heroPhoto}
        name={project.name as string}
        sub={lede}
        more={
          canManage || canTrash ? (
            <SheetButton target={MORE_SHEET} label={v.more} className="ak-hero-btn">
              <Icon name="more" />
            </SheetButton>
          ) : undefined
        }
      />
      {editing || trashing ? null : <Notice ok={sp.ok} err={sp.err} t={t} />}
      {/* in the bin: "restore" and "erase for good…" (deleting a project that is not in the bin is in "more") */}
      {deletedAt ? <TrashBar kind="project" id={id} deletedAt={deletedAt} canDelete={has('projects.delete')} locale={locale} t={t} /> : null}

      <Suspense fallback={null}>
        <Who />
      </Suspense>
      <Suspense fallback={<Skel h="12px" r="4px" />}>
        <Stages />
      </Suspense>
      <Suspense fallback={<Skel h="4.75rem" r="18px" className="ak-next-skel" />}>
        <NextStep />
      </Suspense>
      <Suspense fallback={null}>
        <Story />
      </Suspense>

      {/* everything else, folded: the four parts of the file, one open at a time (?tab=) */}
      <details id="file-all" className="ak-fold ak-file-all" open={open !== null}>
        <summary>{v.file.all}</summary>
        <div>
          <Tabs label={f.tabsLabel} items={tabs.map((x) => ({ id: `file-tab-${x}`, href: x === open ? here : `${here}?tab=${x}`, label: v.file.tabs[x], on: x === open }))} />
          {open ? (
            <div className="ak-stack" data-tab={open}>
              <Suspense fallback={<FileSkeleton />}>
                {open === 'resume' && <ResumeTab />}
                {open === 'etude' && <EtudeTab />}
                {open === 'chantier' && <ChantierTab />}
                {open === 'finance' && <FinanceTab />}
              </Suspense>
            </div>
          ) : null}
        </div>
      </details>

      {canManage || canTrash ? (
        <Sheet id={MORE_SHEET} title={v.more} kicker={project.name as string} closeLabel={v.close}>
          <div className="ak-more">
            {canManage ? <MoreItem href={editHref} ai="blueprint" label={t.projects.editCard} /> : null}
            {canTrash ? <MoreItem href={sheetHref('supprimer')} label={`${t.trash.deleteProject}…`} hint={t.trash.confirmProjectLede} /> : null}
          </div>
        </Sheet>
      ) : null}

      {form ? (
        <Sheet id={EDIT_SHEET} title={t.projects.editCard} kicker={ltr(project.ref as string)} size="wide" defaultOpen closeHref={page} closeLabel={v.close}>
          <Notice err={sp.err} t={t} />
          <KeepFold />
          <ProjectForm
            locale={locale}
            t={t}
            types={form.types}
            levels={form.levels}
            methods={form.methods}
            governorates={form.governorates}
            // the current technical lead stays in the list even if their account was stopped
            staff={form.staff.some((u) => u.id === project.technical_lead_id) ? form.staff : [...form.staff, { id: project.technical_lead_id as string, full_name: '—' }]}
            contract={has('projects.contract')}
            // whoever brought the client stays in the list even if they left the team
            bringers={!bringer || form.bringers.some((u) => u.id === bringer.id) ? form.bringers : [...form.bringers, bringer]}
            values={{
              ...project,
              built_area_m2: area,
              contract_amount: project.contract_amount === null ? null : Number(project.contract_amount),
              // a contract not written yet (no amount) starts with the admin's rate; a written one keeps its own
              contract_vat_rate: project.contract_amount === null ? form.defaultVat : Number(project.contract_vat_rate),
            }}
          />
        </Sheet>
      ) : null}
      {footprint ? (
        <TrashProjectSheet project={{ id, ref: project.ref as string, name: project.name as string, status, deleted_at: deletedAt }} footprint={footprint} closeHref={page} locale={locale} t={t} />
      ) : null}
    </>
  )

  async function Stages() {
    return <FileStages step={await stepRead} t={t} />
  }

  async function Who() {
    return <FileWho client={await clientRead} t={t} />
  }

  /** «شنوّة صار»: read from the facts the step already loads (no extra query) */
  async function Story() {
    return <FileStory items={fileStory(await factsRead)} today={tunisToday()} t={t} />
  }

  /** the next step: its button opens the screen where the step is, when this account may see it (lib/project-file.ts) */
  async function NextStep() {
    const [step, siteAccess] = await Promise.all([stepRead, accessRead])
    return <FileNext step={step} lead={leadName} href={nextHrefOf(step, { locale, projectId: id, tabs, has, siteAccess: !!siteAccess })} t={t} goLabels={e.file.go} />
  }

  // ── overview: where it stands (3 tiles), the card (what, for whom, where) with its status, then requests folded ──
  async function ResumeTab() {
    const [client, { data: requestData }, summary] = await Promise.all([
      clientRead,
      seesClients
        ? sb().from('housing_requests').select('id, ref, status, created_at, citizen_id, citizens(full_name)').eq('project_id', id).order('created_at', { ascending: false })
        : Promise.resolve({ data: [] }),
      // A3: ملخّص الحريف — اختياراتو من الكاتالوج، ومجاميع آخر ديفي (نفس الحساب، بلا تبديل)
      fileSummary(id, { clients: seesClients, estimates: canSeeEstimates }),
    ])
    const linked = (requestData ?? []) as unknown as LinkedRequest[]
    const citizenIds = [...new Set(linked.map((r) => r.citizen_id))]
    const { data: otherData } = citizenIds.length
      ? await sb().from('housing_requests').select('project:projects(id, ref, name, status, created_at)').in('citizen_id', citizenIds).not('project_id', 'is', null).neq('project_id', id)
      : { data: [] }
    const others = projectsOfClient((otherData ?? []) as unknown as { project: OtherProject | null }[])

    const d = summary.devis
    const ef = e.file

    return (
      <>
        {/* A3 (origin/v1, «استوديو التصميم»): the client's summary — their catalogue choices and the latest quote's totals
            (TTC, HT, VAT, margin), read from the existing numbers (versionTotals), nothing recomputed */}
        <Card
          id="file-summary"
          ai="addressbook"
          title={ef.summary}
          sub={
            <>
              {ef.client}: <b>{client?.name ?? ef.noClient}</b>
              {summary.choices !== null ? <> · {summary.choices > 0 ? fill(ef.choices, { n: summary.choices }) : ef.noChoices}</> : null}
            </>
          }
          action={
            d ? (
              <Link id="file-summary-devis" href={`/${locale}/admin/devis/${d.id}`} className={btn('line', 'sm')}>
                <span>
                  {ef.openDevis} <bdi className="num">{ltr(`${d.ref} v${d.version_no}`)}</bdi>
                </span>
              </Link>
            ) : undefined
          }
        >
          {canSeeEstimates ? (
            d ? (
              <div id="file-total">
                <Stats label={ef.totalTitle}>
                  <Stat tone="ink" value={formatMoney(d.ttc, locale)} amount={d.ttc} locale={locale} label={ef.totalTitle} />
                  <Stat value={formatMoney(d.ht, locale)} amount={d.ht} locale={locale} label={ef.ht} />
                  <Stat value={formatMoney(d.vat, locale)} amount={d.vat} locale={locale} label={ef.vat} />
                  <Stat value={formatMoney(d.margin, locale)} amount={d.margin} locale={locale} label={ef.margin} />
                </Stats>
                <p className="ak-sub">
                  {d.partial ? ef.partial : ef.marginOk} · {fill(ef.fromVersion, { ref: `${d.ref} v${d.version_no}` })} ·{' '}
                  <Link id="file-summary-print" href={`/${locale}/admin/devis/${d.id}/imprimer`}>
                    {ef.print}
                  </Link>
                </p>
              </div>
            ) : (
              <p id="file-total" className="ak-sub">
                {ef.noDevis}
              </p>
            )
          ) : null}
        </Card>
        <FileDecisions />

        <Card
          id="file-card"
          ai="blueprint"
          title={t.projects.card}
          sub={
            <span className="ak-file-sub">
              {nameOf(locale, project!.project_types as unknown as Named | null)}
              <ProjectStatusPill status={status} t={t} />
            </span>
          }
          action={
            canManage ? (
              <Link id="project-edit" href={editHref} scroll={false} className={btn('line', 'sm')}>
                <span>{t.projects.editCard}</span>
              </Link>
            ) : undefined
          }
        >
          <FileFacts
            project={{
              address: project!.address as string | null,
              built_area_m2: area,
              floors: project!.floors as number | null,
              dwellings: project!.dwellings as number | null,
              land_reference: project!.land_reference as string | null,
              planned_start: project!.planned_start as string | null,
              planned_end: project!.planned_end as string | null,
              notes: project!.notes as string | null,
              work_scope: project!.work_scope as string[] | null,
              budget_amount: project!.budget_amount === null ? null : Number(project!.budget_amount),
              linear_meters: project!.linear_meters === null ? null : Number(project!.linear_meters),
              space_kind: project!.space_kind as string | null,
              rooms: project!.rooms as number | null,
              bathrooms: project!.bathrooms as number | null,
              created_at: project!.created_at as string,
            }}
            governorate={project!.governorates as unknown as Named | null}
            level={project!.finishing_levels as unknown as Named | null}
            method={project!.construction_methods as unknown as Named | null}
            client={client}
            locale={locale}
            t={t}
          />
          {has('projects.status') && (
            <form id="project-status" action={setProjectStatusAction} className="ak-file-status">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={id} />
              <label htmlFor="prj-status">{f.statusTitle}</label>
              <Select id="prj-status" name="to" defaultValue={status}>
                {PROJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t.projects.status[s]}
                  </option>
                ))}
              </Select>
              <Submit kind="line" size="sm" pending={v.kit.saving}>
                {t.projects.setStatus}
              </Submit>
            </form>
          )}
        </Card>

        {(seesClients || others.length > 0) && (
          <details id="file-requests-fold" className="ak-fold">
            <summary>
              {f.requestsFold}
              {linked.length + others.length > 0 ? <span className="num"> ({formatNumber(linked.length + others.length)})</span> : null}
            </summary>
            <div>
              {seesClients && (
                <div id="file-requests">
                  <Table
                    dense
                    caption={f.requests}
                    empty={<p className="ak-sub">{f.noRequests}</p>}
                    cols={[
                      { key: 'ref', label: f.requests, phone: 'title' },
                      { key: 'who', label: t.projects.cardClient, phone: 'sub' },
                      { key: 'status', label: t.common.status, phone: 'meta' },
                      { key: 'date', label: t.common.date, phone: 'meta', num: true },
                    ]}
                    rows={linked.map((r) => ({
                      key: r.id,
                      href: `/${locale}/admin/demandes/${r.id}`,
                      cells: {
                        ref: <bdi className="num">{ltr(r.ref)}</bdi>,
                        who: r.citizens?.full_name ?? '—',
                        status: <HousingStatusPill status={r.status} t={t} />,
                        date: formatDate(r.created_at),
                      },
                    }))}
                  />
                </div>
              )}
              {others.length > 0 && (
                <div id="file-other-projects">
                  <h3 className="ak-file-h3">{f.otherProjects}</h3>
                  <Table
                    dense
                    caption={f.otherProjects}
                    cols={[
                      { key: 'name', label: t.projects.title, phone: 'title' },
                      { key: 'ref', label: t.estimates.ref, phone: 'meta' },
                      { key: 'status', label: t.common.status, phone: 'meta' },
                    ]}
                    rows={others.map((p) => ({
                      key: p.id,
                      href: `${base}/${p.id}`,
                      cells: { name: p.name, ref: <bdi className="num">{ltr(p.ref)}</bdi>, status: <ProjectStatusPill status={p.status} t={t} /> },
                    }))}
                  />
                </div>
              )}
            </div>
          </details>
        )}
      </>
    )
  }

  /**
   * «where it stands» (V3 mockup 05/12/2026): the last validated quote (estimates.read), the last report (worksite access) and
   * the original budget (budgets.read), each tile by its own permission.
   */
  async function FileDecisions() {
    const siteAccess = await accessRead
    const seesBudget = has('budgets.read')
    if (!canSeeEstimates && !siteAccess && !seesBudget) return null
    // the last report whatever its status (the facts only have the sent ones)
    const [{ data: validatedData }, { data: reportData }, budgetRows] = await Promise.all([
      canSeeEstimates
        ? sb().from('estimate_version_overview').select('id, ref, version_no').eq('project_id', id).eq('status', 'validated').order('created_at', { ascending: false }).limit(1).maybeSingle()
        : Promise.resolve({ data: null }),
      siteAccess ? sb().from('site_reports').select('report_date, status').eq('project_id', id).order('report_date', { ascending: false }).limit(1).maybeSingle() : Promise.resolve({ data: null }),
      seesBudget ? getBudgetRows(id) : Promise.resolve([]),
    ])
    const validated = validatedData as { id: string; ref: string; version_no: number } | null
    const lastReport = reportData as { report_date: string; status: string } | null
    const hasBudget = budgetRows.some((r) => r.budget_id !== null)
    const money = budgetTotals(budgetRows)
    return (
      <div id="file-decisions">
        <Stats label={f.decisionsTitle}>
          {canSeeEstimates && (
            <Stat
              ai="calculator"
              label={f.validatedVersion}
              value={validated ? <bdi>{ltr(`v${validated.version_no}`)}</bdi> : '—'}
              hint={validated ? <bdi className="num">{ltr(validated.ref)}</bdi> : undefined}
              href={validated ? `/${locale}/admin/devis/${validated.id}` : undefined}
            />
          )}
          {/* no report yet: no empty tile (manager 07/12), the worksite tab says when reports start */}
          {siteAccess && lastReport && (
            <Stat
              ai="hardhat"
              label={f.lastReport}
              value={formatDate(lastReport.report_date)}
              hint={(t.chantier.reportStatus as Record<string, string>)[lastReport.status] ?? lastReport.status}
              href={`/${locale}/admin/chantiers/${id}/rapport/${lastReport.report_date}${lastReport.status === 'draft' ? '' : '?step=envoi'}`}
            />
          )}
          {seesBudget && (
            <Stat
              ai="wallet"
              label={f.initialBudget}
              value={hasBudget ? formatMoney(money.initial, locale) : '—'}
              amount={hasBudget ? money.initial : undefined}
              locale={locale}
              href={`${here}/budget`}
            />
          )}
        </Stats>
      </div>
    )
  }

  // ── study and quote: the plans and metres (from the plan to the quote), the quotes and the client offers, the architect ──
  function EtudeTab() {
    return (
      <>
        {canSeeEstimates && <StudySummary />}
        {canSeeEstimates && (
          <MetresCard
            projectId={id}
            locale={locale}
            t={t}
            canManage={has('estimates.metre') && status !== 'archived'}
            canUpload={has('estimates.metre') && has('purchases.read') && status !== 'archived'}
          />
        )}
        <DevisPart />
        <ArchitectPart />
      </>
    )
  }

  /** the chosen architect, the design missions on this project, and a quick link to ask a supplier for a price */
  async function ArchitectPart() {
    const architectId = (project!.architect_id as string | null) ?? null
    const [{ data: architect }, missions] = await Promise.all([
      architectId ? sb().from('suppliers').select('id, ref, company_name').eq('id', architectId).maybeSingle() : Promise.resolve({ data: null }),
      getMissions({ projectId: id }),
    ])
    const arch = architect as { id: string; ref: string; company_name: string } | null
    const actions = [
      has('projects.missions') ? (
        <Btn key="m" href={`/${locale}/admin/missions`} kind="line" size="sm">
          {t.nav.assignMissionCta}
        </Btn>
      ) : null,
      has('purchases.request') ? (
        <Btn key="q" href={`${here}?tab=chantier#achats`} kind="quiet" size="sm">
          {t.nav.requestSupplierQuoteCta}
        </Btn>
      ) : null,
    ].filter(Boolean)
    return (
      <Card id="file-architect" ai="compass" title={t.nav.projectArchitectTitle}>
        {arch ? (
          <p className="ak-file-line">
            <Link href={`/${locale}/admin/fournisseurs/${arch.id}`}>
              <b>{arch.company_name}</b>
            </Link>{' '}
            <bdi className="num ak-dim">{ltr(arch.ref)}</bdi> ·{' '}
            <Link href={`/${locale}/partenaires/${partnerSlug(arch.ref)}#architect-portfolio`} target="_blank" rel="opener">
              {t.nav.portfolioTitle}
            </Link>
          </p>
        ) : (
          <p className="ak-sub">{t.nav.projectArchitectNone}</p>
        )}
        {missions.length > 0 && (
          <Table
            dense
            caption={t.missions.title}
            cols={[
              { key: 'm', label: t.missions.title, phone: 'title' },
              { key: 'fee', label: t.estimates.grandTotal, phone: 'sub', num: true },
              { key: 'st', label: t.common.status, phone: 'meta' },
            ]}
            rows={missions.map((ms) => {
              const st = isMissionStatus(ms.status) ? ms.status : 'sent'
              return {
                key: ms.id,
                href: `/${locale}/admin/missions/${ms.ref}`,
                cells: {
                  m: (
                    <>
                      <bdi className="num">{ltr(ms.ref)}</bdi> · {ms.title}
                    </>
                  ),
                  fee: ms.offer_fee_ht !== null ? <Money value={ms.offer_fee_ht} locale={locale} size="sm" /> : '—',
                  st: <Pill tone={MISSION_TONE[st]}>{t.missions.statuses[st]}</Pill>,
                },
              }
            })}
          />
        )}
        {actions.length > 0 ? <div className="ak-file-acts">{actions}</div> : null}
      </Card>
    )
  }

  /**
   * the study at a glance (V3 mockup 05/12/2026): the current version and its status, the temporary or missing prices (the same
   * estimate_unconfirmed_lines that blocks sending), and "open the quote" + "offers".
   */
  async function StudySummary() {
    const current = currentVersion(await factsRead)
    const [{ data: lineData }, { data: unconfirmedData }] = await Promise.all([
      current ? sb().from('estimate_version_overview').select('id, ref, version_no, status').eq('id', current.id).maybeSingle() : Promise.resolve({ data: null }),
      current && current.status !== 'refused' ? sb().rpc('estimate_unconfirmed_lines', { p_version: current.id }) : Promise.resolve({ data: 0 }),
    ])
    const line = lineData as { id: string; ref: string; version_no: number; status: string } | null
    const unconfirmed = Number(unconfirmedData ?? 0) || 0
    return (
      <Card
        id="file-study"
        tone="gold"
        ai="calculator"
        title={f.studyTitle}
        sub={line ? <bdi className="num">{ltr(`${line.ref} v${line.version_no}`)}</bdi> : f.studyHint}
        action={
          line ? (
            <Link id="file-open-devis" href={`/${locale}/admin/devis/${line.id}`} className={btn('primary', 'sm')}>
              <span>{f.openDevis}</span>
            </Link>
          ) : undefined
        }
      >
        <div className="ak-file-study">
          {line ? <EstimateStatusPill status={line.status} t={t} /> : null}
          <span>
            {f.unconfirmedLabel}:{' '}
            <b id="file-unconfirmed" className={`num${unconfirmed > 0 ? ' ak-bad' : ''}`}>
              {line ? unconfirmed : '—'}
            </b>
          </span>
          {seesClients && (
            <Link href="#offres" className="ak-file-jump">
              {f.offers}
            </Link>
          )}
        </div>
      </Card>
    )
  }

  // ── the quotes and their versions, and the offers to the client ──
  async function DevisPart() {
    // speed (V4): versions and offers together (the offers used to wait for the versions)
    const [{ data: estimateData }, offers] = await Promise.all([
      canSeeEstimates
        ? sb()
            .from('estimate_version_overview')
            .select('id, estimate_id, ref, title, version_no, status, total, tax_mode, created_at')
            .eq('project_id', id)
            .order('ref', { ascending: false })
            .order('version_no', { ascending: false })
        : Promise.resolve({ data: [] }),
      seesClients ? factsRead.then((pf) => getOffersByVersions(pf.versions.map((v) => v.id))) : Promise.resolve([]),
    ])
    const versions = (estimateData ?? []) as VersionLine[]
    const canPrepare = has('estimates.prepare') && status !== 'archived'

    return (
      <>
        {canSeeEstimates && (
          <Card
            id="file-devis"
            ai="pricetag"
            title={t.projects.estimates}
            sub={versions.length ? withN(v.file.versions, formatNumber(versions.length)) : undefined}
            action={
              canPrepare ? (
                <Btn sheet={ESTIMATE_SHEET} kind="line" size="sm">
                  {t.projects.newEstimate}
                </Btn>
              ) : undefined
            }
          >
            <Table
              dense
              caption={t.projects.estimates}
              empty={<Empty ai="calculator" title={t.projects.noEstimates} />}
              cols={[
                { key: 'v', label: t.estimates.version, phone: 'title' },
                { key: 'title', label: t.projects.estimateTitle, phone: 'sub' },
                { key: 'st', label: t.common.status, phone: 'meta' },
                { key: 'total', label: t.estimates.grandTotal, phone: 'meta', num: true, align: 'end' },
                { key: 'date', label: t.common.date, phone: 'hide', num: true },
              ]}
              rows={versions.map((x) => ({
                key: x.id,
                href: `/${locale}/admin/devis/${x.id}`,
                tone: x.status === 'archived' ? ('dim' as const) : undefined,
                cells: {
                  v: <bdi className="num">{ltr(`${x.ref} v${x.version_no}`)}</bdi>,
                  title: x.title,
                  st: <EstimateStatusPill status={x.status} t={t} />,
                  total:
                    x.total !== null ? (
                      <>
                        <Money value={Number(x.total)} locale={locale} size="sm" /> <small dir="ltr">{x.tax_mode}</small>
                      </>
                    ) : (
                      '—'
                    ),
                  date: formatDate(x.created_at),
                },
              }))}
            />
          </Card>
        )}

        {canSeeEstimates && canPrepare && (
          <Sheet id={ESTIMATE_SHEET} title={t.projects.newEstimate} kicker={project!.name as string} closeLabel={v.close}>
            <form action={createEstimateAction} className="ak-form-grid">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="project_id" value={id} />
              <Field label={t.projects.estimateTitle} hint={t.projects.estimateTitleHint} htmlFor="est-title" wide>
                <Input id="est-title" name="title" required minLength={2} maxLength={160} />
              </Field>
              <FormActions>
                <Submit pending={v.kit.saving}>{t.projects.newEstimate}</Submit>
              </FormActions>
            </form>
          </Sheet>
        )}

        {seesClients && (
          <Card id="offres" ai="handshake" title={f.offers}>
            {offers.length === 0 ? <p className="ak-sub">{f.noOffers}</p> : <ClientOffersList offers={offers} locale={locale} t={t} canWithdraw={has('citizens.offer')} show="request" />}
          </Card>
        )}
      </>
    )
  }

  // ── money: the budget and spending (its own page), the contract amount, the instalments, the documents ──
  async function FinanceTab() {
    const [installments, documents, { data: phaseData }, budgetRows, { data: paymentData }] = await Promise.all([
      canSeeEstimates ? getInstallments(id) : Promise.resolve([]),
      canSeeDocuments ? getProjectDocuments({ project_id: id }) : Promise.resolve([]),
      sb().from('project_phases').select('code, name_ar, name_fr').order('sort'),
      has('budgets.read') ? getBudgetRows(id) : Promise.resolve([]),
      // paid by the client (07/12/2026): fills "paid" and the payments statement in their space
      canSeeEstimates
        ? sb().from('client_payments').select('id, installment_id, amount, paid_on, method, reference, cancelled_at').eq('project_id', id).order('paid_on', { ascending: false }).order('created_at', { ascending: false })
        : Promise.resolve({ data: [] }),
    ])
    const payments = ((paymentData ?? []) as PaymentIn[]).map((r) => ({ ...r, amount: Number(r.amount) }))
    // «budget and payments» (V3 mockup): current, committed and paid: the same numbers as the budget page
    const hasBudget = budgetRows.some((r) => r.budget_id !== null)
    const money = budgetTotals(budgetRows)
    const phases = (phaseData ?? []) as Phase[]
    const contract = canSeeEstimates
      ? contractAmounts({ amount: project!.contract_amount === null ? null : Number(project!.contract_amount), mode: project!.contract_tax_mode as string, vatRate: Number(project!.contract_vat_rate) })
      : null
    // the amount fills itself from the accepted offer (30/11/2026): say where it came from, as long as nobody changed it by hand
    const offerOfContract = project!.contract_offer as { ref: string; amount_ht: number | string } | null
    const fromOffer =
      offerOfContract && project!.contract_tax_mode === 'HT' && Math.round(Number(project!.contract_amount ?? 0) * 1000) === Math.round(Number(offerOfContract.amount_ht) * 1000)
        ? offerOfContract.ref
        : null
    // the card's documents: what hangs on the project itself (contract, client quote…), not on a purchase, order or expense.
    // The plans are in the study tab.
    const cardDocuments = documents.filter((d) => !d.request_id && !d.order_id && !d.expense_id && d.kind !== 'plan')
    const canPlanPayments = (has('projects.contract') || has('budgets.instalments')) && status !== 'archived'

    return (
      <>
        {has('budgets.read') && (
          <Card
            id="file-budget"
            ai="wallet"
            title={f.moneyTitle}
            sub={hasBudget ? <BudgetAlert status={money} t={t} /> : t.budget.notAdopted}
            action={
              <Btn href={`${here}/budget`} kind="line" size="sm">
                {t.projects.budgetLink}
              </Btn>
            }
          >
            {hasBudget ? (
              <>
                <Stats label={f.moneyTitle}>
                  <Stat label={t.budget.initial} value={formatMoney(money.initial, locale)} amount={money.initial} locale={locale} />
                  <Stat label={t.budget.current} value={formatMoney(money.current, locale)} amount={money.current} locale={locale} />
                  <Stat label={t.budget.committed} value={formatMoney(money.committed, locale)} amount={money.committed} locale={locale} />
                  <Stat label={t.budget.paid} value={formatMoney(money.paid, locale)} amount={money.paid} locale={locale} />
                </Stats>
                <BudgetBar status={money} />
              </>
            ) : null}
            <p className="ak-sub">{f.budgetHint}</p>
          </Card>
        )}

        {canSeeEstimates && (
          <>
            <ContractCard
              contract={contract}
              vatRate={Number(project!.contract_vat_rate)}
              signedOn={project!.contract_signed_on as string | null}
              contractRef={project!.contract_ref as string | null}
              fromOffer={fromOffer}
              broughtBy={bringer?.full_name ?? null}
              editHref={canManage ? editHref : null}
              locale={locale}
              t={t}
            />
            <InstallmentsCard projectId={id} rows={installments} contractTtc={contract?.ttc ?? null} phases={phases} canManage={canPlanPayments} locale={locale} t={t} />
            <ClientPaymentsCard
              projectId={id}
              installments={installments.map((r, i) => ({ id: r.id, label: r.label, amount: r.amount, due_date: r.due_date, phase_code: r.phase_code, sort: i }))}
              payments={payments}
              contractTtc={contract?.ttc ?? null}
              canManage={canPlanPayments}
              locale={locale}
              t={t}
            />
          </>
        )}

        {canSeeDocuments && (
          <Card id="documents" ai="upload" title={t.projects.documents} sub={t.projects.documentsHint}>
            <ProjectDocuments docs={cardDocuments} locale={locale} t={t} canAdd={has('purchases.read') && status !== 'archived'} projectId={id} back={`${here}?tab=finance#documents`} kinds={PROJECT_CARD_DOCUMENTS} idPrefix="cdoc" />
          </Card>
        )}
      </>
    )
  }

  // ── the worksite and the handover: the reports, the phases, the purchases, the reception ──
  async function ChantierTab() {
    // the worksite access started with the project (usually ready); the step is read with the tab's rows
    const siteAccess = await accessRead
    const [step, { data: phaseData }, { data: progressData }, { data: requestData }, lots, staff, { data: reportData }] = await Promise.all([
      stepRead,
      sb().from('project_phases').select('code, name_ar, name_fr').order('sort'),
      sb().from('project_phase_progress').select('phase_code, planned_date, actual_date, responsible_id, progress, note').eq('project_id', id),
      has('purchases.read')
        ? sb().from('purchase_requests').select('id, ref, reason, status, estimated_amount, created_at').eq('project_id', id).order('created_at', { ascending: false }).limit(50)
        : Promise.resolve({ data: [] }),
      has('purchases.read') ? getLots() : Promise.resolve([]),
      getActiveStaff(),
      siteAccess ? sb().from('site_reports').select('ref, report_date, status').eq('project_id', id).order('report_date', { ascending: false }).limit(7) : Promise.resolve({ data: [] }),
    ])
    const phases = (phaseData ?? []) as Phase[]
    const progress = (progressData ?? []) as PhaseProgress[]
    const requests = (requestData ?? []) as RequestLine[]
    const reports = (reportData ?? []) as ReportLine[]
    const reception = progress.find((p) => p.phase_code === 'reception')
    // the current technical lead stays in the list even if their account was stopped
    const lead = staff.some((u) => u.id === project!.technical_lead_id) ? staff : [...staff, { id: project!.technical_lead_id as string, full_name: '—' }]
    const site = `/${locale}/admin/chantiers/${id}`
    const delivered = step.stage === 'livre'

    return (
      <>
        {siteAccess && (
          <Card
            id="file-reports"
            ai="hardhat"
            title={f.reports}
            action={
              status !== 'archived' ? (
                <Btn href={site} kind="line" size="sm">
                  {f.allReports}
                </Btn>
              ) : undefined
            }
          >
            <Table
              dense
              caption={f.reports}
              empty={<p className="ak-sub">{status === 'active' || step.stage === 'livre' ? f.noReports : f.reportsLater}</p>}
              cols={[
                { key: 'd', label: t.common.date, phone: 'title', num: true },
                { key: 'st', label: t.common.status, phone: 'meta' },
              ]}
              rows={reports.map((r) => ({
                key: r.report_date,
                href: `${site}/rapport/${r.report_date}${r.status === 'draft' ? '' : '?step=envoi'}`,
                cells: { d: formatDate(r.report_date), st: <Pill tone={REPORT_TONE[r.status] ?? 'gray'}>{(t.chantier.reportStatus as Record<string, string>)[r.status] ?? r.status}</Pill> },
              }))}
            />
          </Card>
        )}

        <ProjectPhases locale={locale} t={t} projectId={id} phases={phases} rows={progress} staff={lead} canManage={has('projects.phases')} />

        <Card id="file-delivery" ai="key-gold" title={f.delivery} sub={delivered ? undefined : f.deliveryHow} action={delivered ? <FileStagePill stage="livre" t={t} /> : undefined}>
          {delivered ? <p className="ak-file-line">{f.delivered}</p> : null}
          <dl className="ak-facts">
            <div>
              <dt>{f.deliveryPlanned}</dt>
              <dd className="num">{reception?.planned_date ? formatDate(reception.planned_date) : '—'}</dd>
            </div>
            <div>
              <dt>{f.deliveryActual}</dt>
              <dd className="num">{reception?.actual_date ? formatDate(reception.actual_date) : '—'}</dd>
            </div>
          </dl>
        </Card>

        {has('purchases.read') && (
          <div id="achats" className="ak-anchor">
            <ProjectPurchases locale={locale} t={t} projectId={id} requests={requests} lots={lots} canCreate={has('purchases.request') && status !== 'archived'} />
          </div>
        )}
      </>
    )
  }
}
