import { Fold, NoSite, SitePicker, TacheFlash, TaskEmpty, TaskHead } from '@/components/tache/Parts'
import { Banner, Card, Pill, btnGhost, btnGold, btnSmall } from '@/components/ui'
import { tacheWeeklyDecideAction, tacheWeeklySendAction } from '@/lib/actions/taches'
import PhotoViewer from '@/components/PhotoViewer'
import { fileImage } from '@/lib/file-image'
import { photoLink, photoMeta } from '@/lib/photo-view'
import { formatDate, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { equipeDict } from '@/lib/i18n/esp-equipe'
import { getPhases } from '@/lib/site-queries'
import { WEEKLY_SUMMARY_MAX, WEEKLY_SUMMARY_MIN } from '@/lib/tache'
import { pickSite, requireRapport, taskSites } from '@/lib/tache-access'
import { weeklyBoard, weeklyToValidate, type WeeklyRow } from '@/lib/tache-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: equipeDict(toLocale((await params).locale)).tasks.rapport.label }
}

const TONE: Record<WeeklyRow['status'], 'blue' | 'green' | 'red'> = { sent: 'blue', validated: 'green', returned: 'red' }

/**
 * T6 «تقرير الجمعة وتقدّم المراحل»: المرحلة اللي تكمّلت هذا الأسبوع (من مراحل القاعدة — العدد ما يتكتبش)، تصاور من
 * التصوير الميداني بلا إعادة رفع، وسطرين للحريف ← «ابعث التقرير لفضاء الحريف». يبان في «صور الورشة» متاع الحريف كي
 * يتصادق عليه (نفس قاعدة تقرير اليوم). اللي يصادق يلقى التقارير المبعوثة فوق (?chantier=… من بطاقة الورشة).
 */
export default async function TacheWeeklyPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ chantier?: string; ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const w = equipeDict(locale)
  const x = w.t6
  const { session, scope, writes } = await requireRapport(locale)
  const validator = session.kind === 'staff' && session.permissions.has('sites.validate')
  const sites = writes ? await taskSites(scope) : []
  const site = writes ? pickSite(sites, sp.chantier) : null
  const [board, pendingAll, phases] = await Promise.all([site ? weeklyBoard(site.id) : Promise.resolve(null), validator ? weeklyToValidate(scope, session.userId) : Promise.resolve([]), getPhases()])
  const wanted = sp.chantier && isUuid(sp.chantier) ? sp.chantier : null
  const pending = wanted ? [...pendingAll.filter((r) => r.project_id === wanted), ...pendingAll.filter((r) => r.project_id !== wanted)] : pendingAll
  const here = (id: string) => `/${locale}/tache/rapport?chantier=${id}`
  const phaseLabel = (code: string | null) => {
    const i = phases.findIndex((p) => p.code === code)
    return i < 0 ? '—' : `${nameOf(locale, phases[i])} (${i + 1}${x.of}${phases.length})`
  }
  const mine = board?.thisWeek ?? null
  const canSend = !!board && (!mine || mine.status === 'returned')
  const currentIndex = board?.current ? phases.findIndex((p) => p.code === board.current?.code) : -1

  const reportCard = (r: WeeklyRow, decide: boolean) => (
    <li key={r.id} id={`jma-${r.id}`} className="grid gap-2 rounded-[18px] border border-line bg-surface p-4" data-pv-group>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-sm font-medium text-ink">
          {r.site ? `${r.site.name} · ` : ''}
          {x.week} {formatDate(r.week_end)}
          <span className="num ms-2 text-xs text-muted">{ltr(r.ref)}</span>
        </p>
        <Pill tone={TONE[r.status]}>{r.status === 'sent' ? x.statusSent : r.status === 'validated' ? x.statusValidated : x.statusReturned}</Pill>
      </div>
      <p className="text-xs text-muted">
        {x.stage}: <span className="font-semibold text-ink">{phaseLabel(r.phase_code)}</span>
        {r.sender ? ` · ${r.sender}` : ''}
      </p>
      <p className="text-sm leading-6 whitespace-pre-line text-ink-soft">{r.summary}</p>
      {r.media_ids.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {r.media_ids.map((id) => (
            <li key={id}>
              <a {...photoLink(id, { meta: photoMeta(r.sender, `${x.week} ${formatDate(r.week_end)}`, ltr(r.ref)) })} className="block">
                <img {...fileImage(`/api/files/site/${id}`, 'thumb')} alt="" loading="lazy" className="size-16 rounded-[10px] object-cover" />
              </a>
            </li>
          ))}
        </ul>
      )}
      {r.status === 'returned' && r.return_note && (
        <p className="text-xs text-bad">
          {x.returnNote}: {r.return_note}
        </p>
      )}
      {decide && (
        <div className="grid gap-2 border-t border-line pt-3 sm:grid-cols-[auto_1fr]">
          <form action={tacheWeeklyDecideAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={r.id} />
            <input type="hidden" name="to" value="validated" />
            <button type="submit" data-decide="validated" className={`${btnGold} ${btnSmall} w-full`}>
              {x.validate}
            </button>
          </form>
          <form action={tacheWeeklyDecideAction} className="flex gap-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={r.id} />
            <input type="hidden" name="to" value="returned" />
            <input name="note" required minLength={3} maxLength={400} placeholder={x.reason} className="ui-input min-h-9 text-xs" />
            <button type="submit" data-decide="returned" className={`${btnGhost} ${btnSmall} shrink-0`}>
              {x.returnIt}
            </button>
          </form>
        </div>
      )}
    </li>
  )

  return (
    <>
      <TaskHead code="T6" title={w.tasks.rapport.label} lede={w.tasks.rapport.desc} />
      <TacheFlash ok={sp.ok} err={sp.err} w={w} t={t} />

      {/* compact (09/12/2026): the reports to approve folded on a phone under their count, open on a computer */}
      {validator && pending.length > 0 && (
        <section id="t6-validate" className="mb-3 sm:mb-4">
          <Fold title={x.toValidate} count={pending.length}>
            <ul className="grid gap-3 lg:max-h-[22rem] lg:grid-cols-2 lg:overflow-y-auto">{pending.map((r) => reportCard(r, true))}</ul>
          </Fold>
        </section>
      )}

      {writes && (
        <>
          <SitePicker sites={sites} current={site?.id ?? null} href={here} w={w} />
          {!site || !board ? (
            <NoSite w={w} />
          ) : (
            <div className="grid gap-3 sm:gap-4 lg:grid-cols-[1.4fr_1fr]">
              <Card title={`${x.week} — ${formatDate(board.weekEnd)}`} hint={sites.length > 1 ? undefined : `${site.name} · ${ltr(site.ref)}`}>
                {mine && (
                  <div className="mb-4">
                    <Banner tone={mine.status === 'validated' ? 'ok' : mine.status === 'returned' ? 'bad' : 'info'}>
                      {mine.status === 'sent' ? x.statusSent : mine.status === 'validated' ? x.statusValidated : `${x.statusReturned} — ${mine.return_note ?? ''}`}
                    </Banner>
                  </div>
                )}
                {canSend ? (
                  <form id="t6-form" action={tacheWeeklySendAction} className="grid gap-3">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="project_id" value={site.id} />
                    <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                      {x.pickStage}
                      <select id="t6-stage" name="phase_code" required defaultValue={mine?.phase_code ?? board.current?.code ?? ''} className="ui-input">
                        <option value="" disabled>
                          {x.stage}
                        </option>
                        {phases.map((p, i) => (
                          <option key={p.code} value={p.code}>
                            {i + 1}
                            {x.of}
                            {phases.length} — {nameOf(locale, p)}
                          </option>
                        ))}
                      </select>
                    </label>
                    {currentIndex >= 0 && (
                      <div aria-hidden="true" className="flex gap-0.5">
                        {phases.map((p, i) => (
                          <span key={p.code} className={`h-1.5 flex-1 rounded-full ${i < currentIndex ? 'bg-ok' : i === currentIndex ? 'bg-gold-light' : 'bg-line'}`} />
                        ))}
                      </div>
                    )}

                    <fieldset>
                      <legend className="mb-2 font-display text-[0.8125rem] font-medium text-ink">
                        {x.photos} <span className="font-normal text-faint">({x.max})</span>
                      </legend>
                      {board.photos.length === 0 ? (
                        <TaskEmpty small icon="upload" title={x.photosNone} />
                      ) : (
                        // on a phone one line of photos that scrolls sideways
                        <ul id="t6-photos" className="flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-6 sm:overflow-visible sm:pb-0 [&>li]:w-16 [&>li]:shrink-0 sm:[&>li]:w-auto">
                          {board.photos.map((m, i) => (
                            <li key={m.id}>
                              <label className="relative block cursor-pointer">
                                <input type="checkbox" name="media" value={m.id} defaultChecked={mine ? mine.media_ids.includes(m.id) : i < 4} className="peer sr-only" />
                                <img {...fileImage(`/api/files/site/${m.id}`, 'thumb')} alt={m.caption ?? ''} loading="lazy" className="aspect-square w-full rounded-[12px] border-[2.5px] border-transparent object-cover opacity-60 transition peer-checked:border-gold-light peer-checked:opacity-100" />
                                <span className="absolute end-1 top-1 hidden size-5 place-items-center rounded-full bg-gold-light text-[11px] font-bold text-ink peer-checked:grid">✓</span>
                              </label>
                            </li>
                          ))}
                        </ul>
                      )}
                    </fieldset>

                    <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                      {x.summary}
                      <textarea id="t6-summary" name="summary" required rows={3} minLength={WEEKLY_SUMMARY_MIN} maxLength={WEEKLY_SUMMARY_MAX} defaultValue={mine?.summary ?? ''} className="ui-input" />
                    </label>
                    <button id="t6-send" type="submit" className={`${btnGold} w-full`}>
                      {mine?.status === 'returned' ? x.resend : x.send}
                    </button>
                  </form>
                ) : (
                  mine && <ul className="grid">{reportCard(mine, false)}</ul>
                )}
              </Card>

              <Fold id="t6-history" title={x.history} count={board.history.length}>
                {board.history.length === 0 ? <TaskEmpty small icon="flag" title={x.historyNone} /> : <ul className="grid gap-3 lg:max-h-[28rem] lg:overflow-y-auto">{board.history.map((r) => reportCard(r, false))}</ul>}
              </Fold>
            </div>
          )}
        </>
      )}

      {!writes && pending.length === 0 && (
        <TaskEmpty id="t6-empty" icon="medal" title={x.validateNone} text={x.validateNoneText} />
      )}
      <PhotoViewer />
    </>
  )
}
