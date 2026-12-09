import { notFound } from 'next/navigation'
import PrintButton from '@/components/PrintButton'
import { Card, Field, btnGhost, btnGold } from '@/components/ui'
import { PageHead } from '@/components/admin/kit'
import { saveHandoverAction } from '@/lib/actions/esp-admin'
import { requireStaff } from '@/lib/auth'
import { handoverOpen, reserveLines, stageOf } from '@/lib/esp-admin'
import { getHandover } from '@/lib/esp-admin-queries'
import { formatDate, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { nameOf, toLocale } from '@/lib/i18n'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { fill } from '@/lib/lbina-text'
import { getProjectClient } from '@/lib/project-queries'
import { getMembers, getPhaseRows, getPhases, getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: espAdmin(toLocale((await params).locale)).handover.title }
}

/**
 * «محضر التسليم» (A4، «استوديو التصميم»، 07/12/2026): عند إغلاق الورشة — تاريخ التسليم، شكون استلم من الحريف، الحاضرين
 * من الفريق، التحفّظات سطر سطر، والمفاتيح. يتكتب مرّة وحدة (site_handovers، مشروع = محضر) ويتطبع للإمضاء.
 * يكتبو اللي يصادق على الحضيرة ولّا يدخل الحضائر الكلّ، كي توصل الورشة لآخر مرحلة (الاستلام) ولّا المشروع «مكتمل».
 */
export default async function HandoverPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { locale: raw, id } = await params
  const locale = toLocale(raw)
  const sp = await searchParams
  const h = espAdmin(locale).handover
  const session = await requireStaff(locale, 'sites.work')
  if (!isUuid(id)) notFound()
  const access = await getSiteAccess(session, id)
  if (!access) notFound()

  const [project, phases, rows, members, handover] = await Promise.all([getSiteProject(id), getPhases(), getPhaseRows(id), getMembers(id), getHandover(id)])
  if (!project) notFound()
  const stage = stageOf(phases, rows)
  const canWrite = (access.validator || access.all) && project.status !== 'archived' && handoverOpen(stage, project.status)
  const client = !handover && canWrite ? await getProjectClient({ id, client_name: null, client_phone: null }, session.permissions.has('citizens.read')) : null
  const errors: Record<string, string> = { date: h.errDate, client: h.errClient, exists: h.errExists, rights: h.errGeneric, generic: h.errGeneric }
  const lede = `${ltr(project.ref)} · ${project.name} · ${nameOf(locale, project.governorates)}`

  return (
    <>
      <PageHead title={h.title} sub={lede} />
      {sp.ok && (
        <p role="status" className="no-print mb-4 rounded-[14px] border border-ok/30 bg-ok-soft px-4 py-2.5 text-sm font-semibold text-ok">
          {h.saved}
        </p>
      )}
      {sp.err && (
        <p role="alert" className="no-print mb-4 rounded-[14px] border border-bad/30 bg-bad-soft px-4 py-2.5 text-sm font-semibold text-bad">
          {errors[sp.err] ?? h.errGeneric}
        </p>
      )}

      {handover ? (
        <>
          <div className="no-print mb-4 flex flex-wrap gap-2">
            <PrintButton label={h.print} className={btnGold} />
          </div>
          <article id="handover-doc" className="print-doc rounded-[22px] border border-line bg-white p-5 sm:p-8">
            <header className="mb-5 border-b border-line pb-4">
              <h2 className="display text-xl font-bold text-ink">{h.title}</h2>
              <p className="mt-1 text-sm text-muted">
                {h.project}: <span className="num">{ltr(project.ref)}</span> · {project.name}
              </p>
            </header>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted">{h.handedOn}</dt>
                <dd className="num font-semibold text-ink">{formatDate(handover.handed_on)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{h.clientName}</dt>
                <dd className="font-semibold text-ink">{handover.client_name}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{h.team}</dt>
                <dd className="text-ink">{handover.team_present ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{h.keys}</dt>
                <dd className="text-ink">{handover.keys_handed ? h.keysYes : '—'}</dd>
              </div>
            </dl>
            <section className="mt-5">
              <h3 className="font-display text-sm font-semibold text-ink">{h.reserves}</h3>
              {reserveLines(handover.reserves).length === 0 ? (
                <p className="mt-1 text-sm text-ink-soft">{h.noReserves}</p>
              ) : (
                <ol className="mt-1.5 list-decimal ps-5 text-sm leading-7 text-ink">
                  {reserveLines(handover.reserves).map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ol>
              )}
            </section>
            {handover.note && (
              <section className="mt-4">
                <h3 className="font-display text-sm font-semibold text-ink">{h.note}</h3>
                <p className="mt-1 text-sm whitespace-pre-wrap text-ink">{handover.note}</p>
              </section>
            )}
            <div className="mt-10 grid grid-cols-2 gap-6 text-sm">
              <div className="border-t border-ink/40 pt-2 text-muted">{h.signClient}</div>
              <div className="border-t border-ink/40 pt-2 text-muted">{h.signTeam}</div>
            </div>
            <p className="mt-6 text-xs text-muted">{fill(h.by, { name: handover.author ?? '—', date: formatDate(handover.created_at) })}</p>
          </article>
          <p className="no-print mt-3 text-xs text-muted">{h.exists}</p>
        </>
      ) : canWrite ? (
        <Card title={h.title} hint={h.lede}>
          <form id="handover-form" action={saveHandoverAction} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="project_id" value={id} />
            <Field label={h.handedOn}>
              <input id="ho-date" name="handed_on" type="date" dir="ltr" required max={tunisToday()} defaultValue={tunisToday()} className="ui-input" />
            </Field>
            <Field label={h.clientName} hint={h.clientHint}>
              <input id="ho-client" name="client_name" required minLength={2} maxLength={120} defaultValue={client?.name ?? ''} className="ui-input" />
            </Field>
            <Field label={h.team}>
              <input id="ho-team" name="team_present" maxLength={300} defaultValue={members.map((m) => m.full_name).join('، ')} className="ui-input" />
            </Field>
            <label className="flex min-h-11 items-center gap-2.5 self-end text-sm font-medium text-ink">
              <input id="ho-keys" name="keys_handed" type="checkbox" className="size-5 accent-ink" />
              {h.keysYes}
            </label>
            <div className="sm:col-span-2">
              <Field label={h.reserves} hint={h.reservesHint}>
                <textarea id="ho-reserves" name="reserves" rows={4} maxLength={2000} className="ui-input" />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label={h.note}>
                <textarea id="ho-note" name="note" rows={2} maxLength={1000} className="ui-input" />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <button id="ho-save" type="submit" className={btnGold}>
                {h.save}
              </button>
            </div>
          </form>
        </Card>
      ) : (
        <Card title={h.title}>
          <p className="text-sm text-muted">{espAdmin(locale).site.handoverLater}</p>
          <p className="mt-3">
            <a href={`/${locale}/admin/chantiers/${id}#site-stages`} className={btnGhost}>
              {espAdmin(locale).site.stagesTitle}
            </a>
          </p>
        </Card>
      )}
    </>
  )
}
