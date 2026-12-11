import Link from 'next/link'
import { Empty, Field, Pill, btnPrimary } from '@/components/ui'
import { Btn, Chips, Notice, PageHead, Sheet } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { createMissionAction } from '@/lib/actions/missions'
import SearchChip from '@/components/admin/SearchChip'
import { searchIds } from '@/lib/admin-search-queries'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { formatDate, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { adminSearchText } from '@/lib/i18n/v4/admin-search'
import { getArchitects, getMissionPartners, getMissionProjects, getMissions, getProjectsForMissions } from '@/lib/mission-queries'
import { MISSION_KINDS, MISSION_STATUSES, MISSION_TONE, isMissionStatus } from '@/lib/missions'
import { isTrade } from '@/lib/partners'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).missions.title }
}

/**
 * مهام المعماريين (الـCRM، الدفعة الثالثة، 25/11/2026): «مهمة لمعماري على مشروع تجريبي، من الإسناد حتى الردّ واعتماد
 * اللبنة». يشوفها اللي يشوف المشاريع؛ يكلّف ويقرّر اللي عندو «يكلّف معماري بمهمة».
 */
export default async function MissionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; statut?: string; architecte?: string; projet?: string; q?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const m = t.missions
  const status = sp.statut && isMissionStatus(sp.statut) ? sp.statut : undefined
  const uuid = (v?: string) => (v && /^[0-9a-f-]{36}$/.test(v) ? v : undefined)
  const architect = uuid(sp.architecte)
  const project = uuid(sp.projet)
  // speed (Agent 1, 11/12/2026): the list needs only the filters — it starts with the session; without a search text
  // (searchIds would return null without reading) its projects and partners start as soon as it is here. Nothing is
  // used before `requireStaff`
  const listedRead = started(getMissions({ supplierId: architect, projectId: project }))
  const searching = (typeof sp.q === 'string' ? sp.q.trim() : '') !== ''
  const namesOf = (list: readonly { project_id: string; supplier_id: string }[]) =>
    Promise.all([getMissionProjects(list.map((x) => x.project_id)), getMissionPartners(list.map((x) => x.supplier_id))])
  const plainNames = searching ? null : started(listedRead.then(namesOf))
  const session = await requireStaff(locale, 'projects.read')
  const canManage = session.permissions.has('projects.missions')
  const manageRead = started(Promise.all([canManage ? getArchitects() : Promise.resolve([]), canManage ? getProjectsForMissions() : Promise.resolve([])]))

  // «بحث: …» (manager 10/12/2026): what the admin search box finds for missions — code, title — among this list
  const [listed, found] = await Promise.all([listedRead, searching ? searchIds(session, locale, 'mission', sp.q) : null])
  const missions = found ? listed.filter((x) => found.ids.has(x.id)) : listed
  const [[projects, partners], [architects, openProjects]] = await Promise.all([plainNames ?? namesOf(missions), manageRead])
  const counts: Record<string, number> = {}
  for (const x of missions) counts[x.status] = (counts[x.status] ?? 0) + 1
  const shown = status ? missions.filter((x) => x.status === status) : missions
  const path = `/${locale}/admin/missions`
  const q = (over: Record<string, string | undefined>) => {
    const s = new URLSearchParams()
    for (const [k, v] of Object.entries({ statut: status, architecte: architect, projet: project, q: found?.text, ...over })) if (v) s.set(k, v)
    const str = s.toString()
    return str ? `${path}?${str}` : path
  }

  const NEW_SHEET = 'mission-new'

  return (
    <>
      {/* compact (owner 08/12/2026): no lede; the statuses as one row of chips; the list scrolls in its own box; «new mission» in a sheet (open by itself when a partner's page sends an architect) */}
      <PageHead
        title={m.title}
        action={
          canManage ? (
            <Btn sheet={NEW_SHEET} kind="line" size="sm">
              {m.createTitle}
            </Btn>
          ) : undefined
        }
      >
        <div id="mission-statuses" className={found ? 'ak-qline' : undefined}>
          {found && <SearchChip text={found.text} clear={q({ q: undefined })} w={adminSearchText(locale)} />}
          <Chips
            label={m.title}
            items={[
              { href: q({ statut: undefined }), label: m.all, count: missions.length, on: !status },
              ...MISSION_STATUSES.map((s) => ({ href: q({ statut: s }), label: m.statuses[s], count: counts[s] ?? 0, on: s === status })),
            ]}
          />
        </div>
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {shown.length === 0 ? (
        <Empty>{m.none}</Empty>
      ) : (
        <Fit label={m.title}>
          <ul id="missions" className="grid gap-2 lg:grid-cols-2">
            {shown.map((x) => {
              const p = projects.get(x.project_id)
              const a = partners.get(x.supplier_id)
              const st = isMissionStatus(x.status) ? x.status : 'sent'
              return (
                <li key={x.id} className="rounded-xl border border-line bg-surface px-3 py-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 text-sm leading-6 font-bold text-brand">
                      <Link href={`${path}/${x.ref}`} className="hover:underline">
                        <bdi>{x.title}</bdi>
                      </Link>{' '}
                      <span className="num text-xs font-normal text-muted">{ltr(x.ref)}</span>
                    </p>
                    <Pill tone={MISSION_TONE[st]}>{m.statuses[st]}</Pill>
                  </div>
                  <p className="text-xs leading-5 text-ink-soft">
                    {m.kinds[x.kind as keyof typeof m.kinds] ?? x.kind} · <bdi>{a?.company_name ?? '—'}</bdi>
                    {a?.trade && isTrade(a.trade) && <span className="text-muted"> ({t.partners.trades[a.trade]})</span>}
                    {' · '}
                    <span className="num">{p ? ltr(p.ref) : '—'}</span> {p && <bdi>{p.name}</bdi>}
                    {' · '}
                    <span className="text-muted">
                      {m.sentOn} <span className="num">{formatDate(x.created_at)}</span>
                    </span>
                  </p>
                </li>
              )
            })}
          </ul>
        </Fit>
      )}

      {canManage && (
        <Sheet id={NEW_SHEET} title={m.createTitle} defaultOpen={!!architect || !!project} closeLabel={t.v4admin.close}>
          <section id="new-mission">
            <p className="mb-3 text-xs leading-5 text-muted">{m.createHint}</p>
              {architects.length === 0 ? (
                <Empty>{m.noArchitect}</Empty>
              ) : (
                <form action={createMissionAction} className="grid gap-3">
                  <input type="hidden" name="locale" value={locale} />
                  <Field label={m.project}>
                    <select id="mission-project" name="project_id" required defaultValue={project ?? ''} className="ui-input">
                      <option value="">—</option>
                      {openProjects.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.ref} · {x.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={m.architect}>
                    <select id="mission-architect" name="supplier_id" required defaultValue={architect ?? ''} className="ui-input">
                      <option value="">—</option>
                      {architects.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.company_name} ({x.ref})
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={m.kind}>
                    <select id="mission-kind" name="kind" required defaultValue="etude" className="ui-input">
                      {MISSION_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {m.kinds[k]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={m.wantedBy} optional={t.common.optional}>
                    <input id="mission-wanted" name="wanted_by" type="date" dir="ltr" min={tunisToday()} className="ui-input" />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label={m.titleLabel}>
                      <input id="mission-title" name="title" required minLength={3} maxLength={160} className="ui-input" />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <Field label={m.scope}>
                      <textarea id="mission-scope" name="scope" required minLength={3} maxLength={2000} rows={4} dir="auto" className="ui-input" />
                    </Field>
                  </div>
                  <p className="text-xs text-muted sm:col-span-2">{m.privacy}</p>
                  <div className="sm:col-span-2">
                    <button type="submit" className={btnPrimary}>
                      {m.create}
                    </button>
                  </div>
                </form>
              )}
          </section>
        </Sheet>
      )}
    </>
  )
}
