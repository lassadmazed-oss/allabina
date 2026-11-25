import Link from 'next/link'
import { Card, Empty, Field, Flash, PageHeader, Pill, btnPrimary, inputCls } from '@/components/ui'
import { createMissionAction } from '@/lib/actions/missions'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatQuantity, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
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
  searchParams: Promise<{ ok?: string; err?: string; statut?: string; architecte?: string; projet?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const m = t.missions
  const session = await requireStaff(locale, 'projects.read')
  const canManage = session.permissions.has('projects.missions')
  const status = sp.statut && isMissionStatus(sp.statut) ? sp.statut : undefined
  const uuid = (v?: string) => (v && /^[0-9a-f-]{36}$/.test(v) ? v : undefined)
  const architect = uuid(sp.architecte)
  const project = uuid(sp.projet)

  const missions = await getMissions({ supplierId: architect, projectId: project })
  const [projects, partners, architects, openProjects] = await Promise.all([
    getMissionProjects(missions.map((x) => x.project_id)),
    getMissionPartners(missions.map((x) => x.supplier_id)),
    canManage ? getArchitects() : Promise.resolve([]),
    canManage ? getProjectsForMissions() : Promise.resolve([]),
  ])
  const counts: Record<string, number> = {}
  for (const x of missions) counts[x.status] = (counts[x.status] ?? 0) + 1
  const shown = status ? missions.filter((x) => x.status === status) : missions
  const path = `/${locale}/admin/missions`
  const q = (over: Record<string, string | undefined>) => {
    const s = new URLSearchParams()
    for (const [k, v] of Object.entries({ statut: status, architecte: architect, projet: project, ...over })) if (v) s.set(k, v)
    const str = s.toString()
    return str ? `${path}?${str}` : path
  }
  const chip = (on: boolean) => `rounded-full px-3 py-1 ${on ? 'bg-brand-soft font-semibold text-brand' : 'text-ink-soft hover:bg-surface-2'}`

  return (
    <>
      <PageHeader title={m.title} lede={m.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <nav id="mission-statuses" className="mb-4 flex flex-wrap gap-1.5 text-sm">
        <Link href={q({ statut: undefined })} className={chip(!status)}>
          {m.all} <span className="num opacity-75">{formatQuantity(missions.length)}</span>
        </Link>
        {MISSION_STATUSES.map((s) => (
          <Link key={s} href={q({ statut: s })} className={chip(s === status)}>
            {m.statuses[s]} <span className="num opacity-75">{formatQuantity(counts[s] ?? 0)}</span>
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <Card>
          <Empty>{m.none}</Empty>
        </Card>
      ) : (
        <ul id="missions" className="grid gap-3">
          {shown.map((x) => {
            const p = projects.get(x.project_id)
            const a = partners.get(x.supplier_id)
            const st = isMissionStatus(x.status) ? x.status : 'sent'
            return (
              <li key={x.id} className="rounded-xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="display text-lg font-bold text-brand">
                      <Link href={`${path}/${x.ref}`} className="hover:underline">
                        <bdi>{x.title}</bdi>
                      </Link>{' '}
                      <span className="num text-xs font-normal text-muted">{ltr(x.ref)}</span>
                    </p>
                    <p className="mt-0.5 text-sm text-ink">
                      {m.kinds[x.kind as keyof typeof m.kinds] ?? x.kind} · <bdi>{a?.company_name ?? '—'}</bdi>
                      {a?.trade && isTrade(a.trade) && <span className="text-muted"> ({t.partners.trades[a.trade]})</span>}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {m.project}: <span className="num">{p ? ltr(p.ref) : '—'}</span> {p && <bdi>{p.name}</bdi>}
                    </p>
                  </div>
                  <div className="text-end">
                    <Pill tone={MISSION_TONE[st]}>{m.statuses[st]}</Pill>
                    <p className="mt-1 text-xs text-muted">
                      {m.sentOn} <span className="num">{formatDate(x.created_at)}</span>
                    </p>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {canManage && (
        <section id="new-mission" className="mt-6">
          <Card title={m.createTitle} hint={m.createHint}>
            {architects.length === 0 ? (
              <Empty>{m.noArchitect}</Empty>
            ) : (
              <form action={createMissionAction} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="locale" value={locale} />
                <Field label={m.project}>
                  <select id="mission-project" name="project_id" required defaultValue={project ?? ''} className={inputCls}>
                    <option value="">—</option>
                    {openProjects.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.ref} · {x.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={m.architect}>
                  <select id="mission-architect" name="supplier_id" required defaultValue={architect ?? ''} className={inputCls}>
                    <option value="">—</option>
                    {architects.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.company_name} ({x.ref})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={m.kind}>
                  <select id="mission-kind" name="kind" required defaultValue="etude" className={inputCls}>
                    {MISSION_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {m.kinds[k]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={m.wantedBy} optional={t.common.optional}>
                  <input id="mission-wanted" name="wanted_by" type="date" dir="ltr" min={tunisToday()} className={inputCls} />
                </Field>
                <div className="sm:col-span-2">
                  <Field label={m.titleLabel}>
                    <input id="mission-title" name="title" required minLength={3} maxLength={160} className={inputCls} />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field label={m.scope}>
                    <textarea id="mission-scope" name="scope" required minLength={3} maxLength={2000} rows={4} dir="auto" className={inputCls} />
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
          </Card>
        </section>
      )}
    </>
  )
}
