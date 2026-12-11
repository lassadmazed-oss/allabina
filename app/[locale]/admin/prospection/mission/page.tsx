import Link from 'next/link'
import { Card, Empty, Field, FormActions, FormGrid, Input, Notice, PageHead, Select, Submit, Textarea, btn } from '@/components/admin/kit'
import { createProspectMissionAction } from '@/lib/actions/prospect-missions'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { displayPhone } from '@/lib/citizens'
import { isUuid } from '@/lib/form'
import { ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { prospectionBoardDict } from '@/lib/i18n/prospection-board'
import { MISSION_NOTE_MAX, addDays } from '@/lib/prospect-missions'
import { getProspectOwners } from '@/lib/prospect-queries'
import { recentProspects } from '@/lib/prospect-missions-queries'
import { tunisToday } from '@/lib/sites'
import { findProspects, prospectCard } from '@/lib/tache-queries'
import { sb } from '@/lib/supabase'
import '@/styles/v4/prospection-board.css'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: prospectionBoardDict(toLocale((await params).locale)).mission.title }
}

/**
 * «ابعث عون لشركة» (Saif 11/12/2026: «المدير العام ينجم يعطيه ديما ثم مهمة … يقول له راهو مش تمشي لهدايا اليوم عندك
 * رونديفو على الساعة 3 مساء. دونك يدخلوا في البلانينغ نتاعو. اما فما ميساج يجي من الإدارة»). شاشة وحدة: (1) الشركة —
 * بحث بالاسم ولّا النومرو؛ (2) العون، النهار، الساعة كان فمّا، والكلمة. النتيجة فوق صفحة العون. للّي يتابع الشركاء.
 */
export default async function ProspectMissionPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ p?: string; agent?: string; q?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  // speed (11/12/2026): the chosen company, its owner, the agents and the recent companies need no session: they start
  // with the session check (a refused session drops them). A search reads by the viewer (its own companies first), so
  // it waits for the session, as before.
  const pick = sp.p && isUuid(sp.p) ? sp.p : null
  const companyRead = started(pick ? prospectCard(pick) : Promise.resolve(null))
  const ownerRead = started(Promise.resolve(pick ? sb().from('partner_prospects').select('owner_id').eq('id', pick).maybeSingle() : { data: null }))
  const agentsRead = started(getProspectOwners())
  const searching = (sp.q ?? '').trim().length >= 2
  const recentRead = searching ? null : started(companyRead.then((c) => (c ? [] : recentProspects())))
  const session = await requireStaff(locale, 'suppliers.followup')
  const t = getDict(locale)
  const d = prospectionBoardDict(locale)
  const m = d.mission
  const base = `/${locale}/admin/prospection`
  const here = `${base}/mission`
  const agentParam = sp.agent && isUuid(sp.agent) ? sp.agent : ''
  const today = tunisToday()

  const foundRead = recentRead ?? companyRead.then((c) => (c ? [] : findProspects(sp.q ?? '', session.userId)))
  const [company, found, agents, owner] = await Promise.all([companyRead, foundRead, agentsRead, ownerRead])
  // the owner of the chosen company (same row as the card: none without the card, as before)
  const ownerId = company ? ((owner.data as { owner_id: string | null } | null)?.owner_id ?? '') : ''
  const chosenAgent = agents.some((a) => a.id === agentParam) ? agentParam : agents.some((a) => a.id === ownerId) ? ownerId : ''
  const back = agentParam ? `${base}/agent/${agentParam}` : base
  const keep = (extra: Record<string, string>) => {
    const q = new URLSearchParams({ ...(agentParam ? { agent: agentParam } : {}), ...extra })
    const s = q.toString()
    return s ? `${here}?${s}` : here
  }

  return (
    <>
      <PageHead back={{ href: back, label: agentParam ? d.agent.kicker : d.agent.back }} kicker={m.kicker} title={m.title} sub={m.notice} />
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {!company ? (
        <Card title={m.pick} ai="factory">
          <form method="get" action={here} className="apz-mission-search">
            {agentParam && <input type="hidden" name="agent" value={agentParam} />}
            <Input name="q" defaultValue={sp.q ?? ''} placeholder={m.search} aria-label={m.search} />
            <button type="submit" className={btn('primary')}>
              {m.searchGo}
            </button>
          </form>
          {!sp.q && found.length > 0 && <p className="apz-note">{m.recent}</p>}
          {found.length === 0 ? (
            <Empty ai="magnifier" title={m.none} />
          ) : (
            <ul className="apz-log">
              {found.map((p) => (
                <li key={p.id}>
                  <span className="apz-log-when num">{ltr(p.ref)}</span>
                  <span className="apz-log-main">
                    <Link href={keep({ p: p.id })} prefetch={false}>
                      <bdi>{p.company_name}</bdi>
                    </Link>
                    <span className="apz-meta num">
                      {p.phone ? `${ltr(displayPhone(p.phone))} · ` : ''}
                      {(t.prospects.statuses as Record<string, string>)[p.status] ?? p.status}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : agents.length === 0 ? (
        <Empty ai="team" title={m.noAgents} />
      ) : (
        <Card
          title={<bdi>{company.company_name}</bdi>}
          sub={
            <span className="num">
              {ltr(company.ref)}
              {company.phone ? ` · ${ltr(displayPhone(company.phone))}` : ''}
            </span>
          }
          action={
            <Link href={keep({})} className={btn('line', 'sm')} prefetch={false}>
              {m.change}
            </Link>
          }
          ai="factory"
        >
          <form action={createProspectMissionAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="prospect" value={company.id} />
            <FormGrid>
              <Field label={m.agent} htmlFor="mission-agent" required="*">
                <Select id="mission-agent" name="agent" defaultValue={chosenAgent} required>
                  <option value="" disabled>
                    {m.agentPick}
                  </option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.full_name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={m.day} htmlFor="mission-day" required="*">
                <Input id="mission-day" name="due_on" type="date" defaultValue={today} min={today} max={addDays(today, 366)} required />
              </Field>
              <Field label={m.time} htmlFor="mission-time" optional={m.optional} hint={m.timeHint}>
                <Input id="mission-time" name="due_time" type="time" step={300} />
              </Field>
              <Field label={m.note} htmlFor="mission-note" optional={m.optional} wide>
                <Textarea id="mission-note" name="note" rows={3} maxLength={MISSION_NOTE_MAX} placeholder={m.notePlaceholder} />
              </Field>
            </FormGrid>
            <FormActions>
              <Submit pending={m.sending} kind="gold">
                {m.send}
              </Submit>
            </FormActions>
          </form>
        </Card>
      )}
    </>
  )
}
