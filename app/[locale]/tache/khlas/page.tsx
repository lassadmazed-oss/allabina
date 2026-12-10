import Link from 'next/link'
import { Amount, NoSite, SitePicker, TacheFlash, TaskEmpty, TaskHead } from '@/components/tache/Parts'
import { Banner, Card, Pill, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { tacheAdvanceAction, tacheAttendanceAction, tacheAttendanceSendAction, tacheFloatRequestAction, tachePayAction } from '@/lib/actions/taches'
import { formatDate, formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { equipeDict } from '@/lib/i18n/esp-equipe'
import { getLaborChoices } from '@/lib/site-queries'
import { tunisToday } from '@/lib/sites'
import { pickSite, requireTask, taskSites } from '@/lib/tache-access'
import { crewBoard } from '@/lib/tache-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: equipeDict(toLocale((await params).locale)).tasks.khlas.label }
}

/**
 * T4 «حضور الفرقة وخلاص السبت»: فوق، العهدة في اليد مقابل مستحقّ الفرقة السبت (وتنبيه كي الفلوس ما تكفيش، مع
 * «اطلب عهدة»)؛ تحت، الخدّامة: ✓ حاضر اليوم، «+ أكونت» و«خلّص الباقي» — كلّ واحد في شاشة وحدو. نفس حسابات شاشة
 * الخلاص (الأيّام تدخل بعد المصادقة، خلاص واحد في الأسبوع، الفلوس من عهدة اللي يخلّص).
 */
export default async function TacheCrewPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ chantier?: string; ouvrier?: string; ecran?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const w = equipeDict(locale)
  const x = w.t4
  const { session, scope } = await requireTask(locale, 'khlas')
  const sites = await taskSites(scope)
  const site = pickSite(sites, sp.chantier)
  const here = (id: string) => `/${locale}/tache/khlas?chantier=${id}`
  const [board, trades] = site ? await Promise.all([crewBoard(site.id, session.userId), getLaborChoices()]) : [null, []]
  const tradeOf = (id: string | null) => nameOf(locale, trades.find((c) => c.id === id)) || ''
  const draft = !board?.report || board.report.status === 'draft'
  const present = board?.rows.filter((r) => r.today > 0).length ?? 0

  // ── شاشة وحدها: «+ أكونت» ولّا «خلّص الباقي» لخدّام
  const row = board && sp.ouvrier && isUuid(sp.ouvrier) ? board.rows.find((r) => r.worker.id === sp.ouvrier) : undefined
  if (site && board && row && (sp.ecran === 'avance' || sp.ecran === 'payer')) {
    const pay = sp.ecran === 'payer'
    return (
      <>
        <TaskHead code="T4" title={`${pay ? x.payTitle : x.advanceTitle} ${row.worker.name}`} lede={`${site.name} · ${tradeOf(row.worker.labor_category_id)}`} />
        <TacheFlash ok={sp.ok} err={sp.err} w={w} t={t} />
        <div className="grid max-w-xl gap-4">
          <Card title={`${x.week} — ${x.saturday} ${formatDate(board.saturday)}`}>
            <dl className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted">{x.earned}</dt>
                <dd>
                  <Amount n={row.week.earned} locale={locale} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{x.took}</dt>
                <dd>
                  <Amount n={row.week.advances} locale={locale} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{x.payable}</dt>
                <dd>
                  <Amount id="t4-payable" n={row.payable} locale={locale} className="text-ok" />
                </dd>
              </div>
            </dl>
          </Card>
          {pay && row.week.paid > 0 ? (
            <Banner tone="ok">{x.alreadyPaid}</Banner>
          ) : pay && row.payable <= 0 ? (
            <Banner tone="info">{x.nothingToPay}</Banner>
          ) : (
            <Card>
              <form action={pay ? tachePayAction : tacheAdvanceAction} className="grid gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="project_id" value={site.id} />
                <input type="hidden" name="worker_id" value={row.worker.id} />
                <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                  {x.amount}
                  <input id="t4-amount" name="amount" required inputMode="decimal" dir="ltr" defaultValue={pay ? String(row.payable) : ''} className="ui-input num text-lg" />
                </label>
                <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                  {x.note}
                  <input name="note" maxLength={300} className="ui-input" />
                </label>
                <button id="t4-confirm" type="submit" className={pay ? btnGold : btnPrimary}>
                  {pay ? x.payAll : x.giveAdvance}
                </button>
              </form>
            </Card>
          )}
        </div>
      </>
    )
  }

  return (
    <>
      <TaskHead code="T4" title={w.tasks.khlas.label} lede={w.tasks.khlas.desc} />
      <TacheFlash ok={sp.ok} err={sp.err} w={w} t={t} />
      <SitePicker sites={sites} current={site?.id ?? null} href={here} w={w} />

      {!site || !board ? (
        <NoSite w={w} />
      ) : (
        // compact (09/12/2026): the two sums side by side on a phone, the site named once (in the picker)
        <div className="grid gap-3 sm:gap-4">
          <section id="t4-float" className={`grid grid-cols-2 gap-x-3 gap-y-2 rounded-[22px] border-[1.5px] p-3.5 sm:grid-cols-[1fr_1fr_1.4fr] sm:gap-3 sm:p-5 ${board.missing > 0 ? 'border-bad/40 bg-bad-soft' : 'border-ok/30 bg-ok-soft'}`}>
            <div>
              <p className="font-display text-xs font-medium text-muted">{x.floatTitle}</p>
              <Amount id="t4-float-left" n={board.float.left} locale={locale} className="text-lg text-ink sm:text-xl" />
            </div>
            <div>
              <p className="font-display text-xs font-medium text-muted">
                {x.dueTitle} {formatDate(board.saturday)}
              </p>
              <Amount id="t4-due" n={board.due} locale={locale} className="text-lg text-ink sm:text-xl" />
            </div>
            <div className="col-span-2 grid content-center gap-2 sm:col-span-1">
              {board.missing > 0 ? (
                <>
                  <p id="t4-short" className="font-display text-sm font-medium text-bad">
                    ⚠ {x.short} — {x.missing}
                  </p>
                  <Amount n={board.missing} locale={locale} className="text-bad" />
                  {board.requestPending ? (
                    <p className="text-xs text-ink-soft">{t.err.advance_request_pending}</p>
                  ) : (
                    <form action={tacheFloatRequestAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="project_id" value={site.id} />
                      <input type="hidden" name="amount" value={String(board.missing)} />
                      <button id="t4-ask" type="submit" className={`${btnPrimary} ${btnSmall}`}>
                        {x.askFloat}
                      </button>
                    </form>
                  )}
                </>
              ) : (
                <p id="t4-enough" className="font-display text-sm font-medium text-ok">
                  ✓ {x.enough}
                  {board.float.left - board.due > 0 && (
                    <span className="mt-1 block text-ink-soft">
                      {x.surplus}: <Amount n={Math.round((board.float.left - board.due) * 1000) / 1000} locale={locale} />
                    </span>
                  )}
                </p>
              )}
            </div>
          </section>

          <Card title={sites.length > 1 ? `${x.workers} · ${formatDate(tunisToday())}` : `${site.name} · ${formatDate(tunisToday())}`} hint={sites.length > 1 ? undefined : ltr(site.ref)}>
            {board.rows.length === 0 ? (
              <TaskEmpty small icon="hardhat" title={x.noWorkers} />
            ) : (
              <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                <table id="t4-workers" className="w-full min-w-[40rem] border-collapse">
                  <thead>
                    <tr>
                      <th className="ui-th">{x.workers}</th>
                      <th className="ui-th">{x.present}</th>
                      <th className="ui-th">{x.days}</th>
                      <th className="ui-th">{x.took}</th>
                      <th className="ui-th">{x.rest}</th>
                      <th className="ui-th" />
                    </tr>
                  </thead>
                  <tbody>
                    {board.rows.map((r) => {
                      const daily = r.worker.unit === 'jour'
                      return (
                        <tr key={r.worker.id} id={`w-${r.worker.id}`}>
                          <td className="ui-td">
                            <span className="block font-display font-medium text-ink">{r.worker.name}</span>
                            <span className="text-xs text-muted">{tradeOf(r.worker.labor_category_id)}</span>
                          </td>
                          <td className="ui-td">
                            {!daily ? (
                              <span className="text-muted">—</span>
                            ) : !draft ? (
                              <Pill tone={r.today > 0 ? 'green' : 'gray'}>{r.today > 0 ? `${x.presentDone} ${formatQuantity(r.today)}` : x.absent}</Pill>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {[
                                  [1, x.presentDone],
                                  [0.5, '½'],
                                  [0, x.absent],
                                ].map(([q, label]) => (
                                  <form key={String(q)} action={tacheAttendanceAction}>
                                    <input type="hidden" name="locale" value={locale} />
                                    <input type="hidden" name="project_id" value={site.id} />
                                    <input type="hidden" name="worker_id" value={r.worker.id} />
                                    <input type="hidden" name="quantity" value={String(q)} />
                                    <button
                                      type="submit"
                                      data-att={String(q)}
                                      aria-pressed={r.today === q}
                                      className={`inline-flex min-h-9 cursor-pointer items-center rounded-full border-[1.5px] px-3 font-display text-xs font-medium ${r.today === q ? (q === 0 ? 'border-ink bg-ink text-white' : 'border-ok bg-ok text-white') : 'border-line bg-white text-ink hover:border-ink'}`}
                                    >
                                      {label}
                                    </button>
                                  </form>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="ui-td num">
                            {formatQuantity(r.week.quantity)}
                            {r.week.pendingQuantity > 0 && <span className="block text-[11px] text-amber-700">+{formatQuantity(r.week.pendingQuantity)} {x.pending}</span>}
                          </td>
                          <td className="ui-td">
                            <Amount n={r.week.advances} locale={locale} />
                          </td>
                          <td className="ui-td">
                            <Amount n={r.payable} locale={locale} className={r.payable > 0 ? 'text-ok' : 'text-muted'} />
                          </td>
                          <td className="ui-td">
                            <div className="flex flex-wrap gap-1.5">
                              <Link href={`${here(site.id)}&ouvrier=${r.worker.id}&ecran=avance`} className={`${btnGhost} ${btnSmall}`}>
                                {x.advance}
                              </Link>
                              {r.week.paid > 0 ? (
                                <Pill tone="green">{x.paid}</Pill>
                              ) : r.payable > 0 ? (
                                <Link href={`${here(site.id)}&ouvrier=${r.worker.id}&ecran=payer`} className={`${btnGold} ${btnSmall}`}>
                                  {x.payRest}
                                </Link>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-3 border-t border-line pt-3">
              {board.report && board.report.status !== 'draft' ? (
                <Banner tone={board.report.status === 'validated' ? 'ok' : 'info'}>{board.report.status === 'validated' ? x.reportValidated : x.reportSent}</Banner>
              ) : present > 0 ? (
                <form action={tacheAttendanceSendAction} className="grid gap-1.5">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="project_id" value={site.id} />
                  <button id="t4-send" type="submit" className={`${btnPrimary} w-full sm:w-fit`}>
                    {x.sendToday}
                  </button>
                  <p className="text-xs text-muted">{x.sendHint}</p>
                </form>
              ) : (
                <p className="text-xs text-muted">{x.sendHint}</p>
              )}
            </div>
          </Card>
        </div>
      )}
    </>
  )
}
