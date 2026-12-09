import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PageHead } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { Banner, Card, Empty, Field, Flash, btnPrimary, inputCls } from '@/components/ui'
import '@/styles/v4/admin-fit.css'
import { addSiteAdvanceAction } from '@/lib/actions/site-money'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatMoney, ltr, parseDecimal } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getAdvanceRequests, getAdvances, getFloats } from '@/lib/site-day-queries'
import { getMembers } from '@/lib/site-queries'
import { ADVANCE_METHODS, tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.float.giveTitle }
}

/**
 * «اعطي عهدة» — شاشة وحدها (30/11/2026، صاحب المشروع: «العهده منين نزيدها؟ … نحب يبدا قدامه قداش عنده فلوس وقداش يصرف
 * منهم وقداش مازالو … شوف وين نلقاها والا نصنعها»، ثمّ «اعمل زرّ اعطي عهدة»). من صفحة الحضيرة ومن «كشف الحساب»، لمن
 * يعطي العهدة (expenses.advance) حتّى كان ما يدخلش الحضائر. فوق: النموذج؛ تحت: عهدة كلّ واحد توّا وطلبات العهدة.
 */
export default async function GiveFloatPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string; pour?: string; montant?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  await requireStaff(locale, 'expenses.advance')
  if (!isUuid(id)) notFound()

  const [{ data: project }, members, floats, advances, requests] = await Promise.all([
    sb().from('projects').select('id, ref, name, status').eq('id', id).maybeSingle(),
    getMembers(id),
    getFloats(id),
    getAdvances(id),
    getAdvanceRequests(id),
  ])
  if (!project) notFound()

  const f = t.chantier.float
  const today = tunisToday()
  const team = members.filter((m) => m.status === 'active')
  const chosen = sp.pour && team.some((m) => m.user_id === sp.pour) ? sp.pour : (team[0]?.user_id ?? '')
  const waiting = requests.filter((r) => r.status === 'pending')
  // A5 (07/12/2026): «زيد الناقص في العهدة» من «خلاص الفرقة» يجي بالمبلغ معبّي
  const hinted = sp.montant ? parseDecimal(sp.montant) : null
  const prefill = hinted !== null && hinted > 0 && hinted <= 10000000 ? String(hinted).replace('.', ',') : ''
  const methods = f.methods as Record<string, string>
  const holders = [...floats.entries()].filter(([, s]) => s.given !== 0 || s.spent > 0 || s.pending > 0)
  // اللي كتب مصاريف وموش في الفريق توّا: اسمو من الحسابات
  const missing = holders.map(([userId]) => userId).filter((userId) => !members.some((m) => m.user_id === userId) && !advances.some((a) => a.user_id === userId))
  const { data: extra } = missing.length > 0 ? await sb().from('users').select('id, full_name').in('id', missing) : { data: [] }
  const nameOf = (userId: string) =>
    members.find((m) => m.user_id === userId)?.full_name ?? advances.find((a) => a.user_id === userId)?.holder ?? ((extra ?? []) as { id: string; full_name: string }[]).find((u) => u.id === userId)?.full_name ?? '—'
  const money = (v: number) => (
    <>
      {formatMoney(v, locale)}
      <AmountWords amount={v} locale={locale} />
    </>
  )
  const open = project.status !== 'archived'

  return (
    <>
      <PageHead title={f.giveTitle} sub={`${project.ref as string} · ${project.name as string}`} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      {!open ? (
        <Banner tone="warn">{t.err.site_closed}</Banner>
      ) : team.length === 0 ? (
        <Card>
          <Banner tone="info">{f.noMembers}</Banner>
          <Link href={`/${locale}/admin/chantiers/${id}#equipe`} className="mt-3 inline-block text-sm font-semibold text-brand underline-offset-4 hover:underline">
            {f.teamLink}
          </Link>
        </Card>
      ) : (
        <Card hint={f.giveLede}>
          <form id="aati-form" action={addSiteAdvanceAction} className="grid grid-cols-2 gap-3 @4xl:grid-cols-4">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="project_id" value={id} />
            <input type="hidden" name="from" value="ahda" />
            <div className="col-span-2 sm:col-span-1">
              <Field label={f.who}>
                <select id="aati-user" name="user_id" required defaultValue={chosen} className="ui-input min-h-11">
                  {team.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.full_name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <Field label={f.amount}>
                <input id="aati-amount" name="amount" required inputMode="decimal" dir="ltr" autoComplete="off" defaultValue={prefill} className={`${inputCls} num min-h-12 text-lg`} />
              </Field>
            </div>
            <Field label={f.date}>
              <input id="aati-date" name="given_on" type="date" dir="ltr" required max={today} defaultValue={today} className="ui-input min-h-11" />
            </Field>
            <Field label={f.method}>
              <select id="aati-method" name="method" defaultValue="especes" className="ui-input min-h-11">
                {ADVANCE_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {methods[m]}
                  </option>
                ))}
              </select>
            </Field>
            <div className="col-span-2 @4xl:col-span-3">
              <Field label={f.note} optional={t.common.optional}>
                <input id="aati-note" name="note" maxLength={300} className="ui-input" />
              </Field>
            </div>
            <div className="col-span-2 sm:col-span-1 @4xl:self-end">
              <button type="submit" className={`${btnPrimary} min-h-12 w-full text-base sm:w-auto sm:px-8`}>
                {f.give}
              </button>
            </div>
          </form>
        </Card>
      )}

      {waiting.length > 0 && (
        <Card title={f.requestsTitle} hint={f.requestsHint} className="mt-3">
          <ul id="aati-requests" className="grid gap-2">
            {waiting.map((r) => (
              <li key={r.id}>
                <Link href={`/${locale}/admin/projets/${id}/budget/ahda/${r.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#f2d77e] bg-gold-soft px-3 py-2 hover:border-gold-light">
                  <span className="min-w-0 text-sm text-ink">
                    <span className="num me-2 text-xs text-muted">{ltr(r.ref)}</span>
                    <strong>{r.requester}</strong>
                    {r.reason ? <span className="text-ink-soft"> · {r.reason}</span> : null}
                  </span>
                  <span className="num text-base font-bold text-ink">{money(r.amount)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title={f.holdersNow} className="mt-3">
        {holders.length === 0 ? (
          <Empty>{f.none}</Empty>
        ) : (
          <Fit min={200} label={f.holdersNow}>
            <ul id="aati-holders" className="grid gap-3 @4xl:grid-cols-2">
              {holders.map(([userId, s]) => (
                <li key={userId} className={`rounded-lg border p-3 ${s.left < 0 ? 'border-warn/40 bg-warn-soft' : 'border-line'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link href={`/${locale}/admin/kashf?chantier=${id}&personne=u:${userId}`} className="text-base font-bold text-brand underline-offset-4 hover:underline">
                      {nameOf(userId)}
                    </Link>
                    <span className="text-end">
                      <span className="block text-xs text-muted">{s.left < 0 ? f.over : f.left}</span>
                      <span className={`num display text-xl font-extrabold ${s.left < 0 ? 'text-warn' : 'text-brand'}`}>{money(Math.abs(s.left))}</span>
                    </span>
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <dt className="text-xs text-muted">{f.given}</dt>
                      <dd className="num font-semibold text-ink">{money(s.given)}</dd>
                      {s.returned > 0 && (
                        <dd className="text-xs text-muted">
                          {f.returned}: <span className="num">{money(s.returned)}</span>
                        </dd>
                      )}
                    </div>
                    <div>
                      <dt className="text-xs text-muted">{f.spent}</dt>
                      <dd className="num font-semibold text-ink">{money(s.spent + s.pending)}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </Fit>
        )}
        {advances.length > 0 && (
          <details className="ak-fold mt-3 mb-0">
            <summary>
              {f.lastGiven} (<span className="num">{advances.filter((a) => !a.cancelled_at).slice(0, 8).length}</span>)
            </summary>
            <ul className="grid gap-1 text-sm">
              {advances
                .filter((a) => !a.cancelled_at)
                .slice(0, 8)
                .map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-1.5 last:border-0">
                    <span className="text-ink">
                      {formatDate(a.given_on)} · <span className="num text-xs text-muted">{ltr(a.ref)}</span> · {a.holder} · {methods[a.method] ?? a.method}
                    </span>
                    <span className="num font-bold text-ink">{money(a.amount)}</span>
                  </li>
                ))}
            </ul>
          </details>
        )}
      </Card>
    </>
  )
}
