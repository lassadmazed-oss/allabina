import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChefTabs, Tag } from '@/components/EspAdminParts'
import QuickWorkerMove from '@/components/QuickWorkerMove'
import { Card, Empty, Field, Pill, btnGhost, btnGold, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import '@/styles/v4/admin-fit.css'
import { addSiteWorkerAction, recordWorkerMoveAction } from '@/lib/actions/site-workers'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { payShortfall } from '@/lib/esp-admin'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { getFloatHolders, getFloats, getPaySites, getWorkerLedgers, getWorkerList } from '@/lib/site-day-queries'
import { getLaborChoices, getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { OFFICE_METHODS, addDays, isSaturday, payableOf, recentSaturdays, tunisToday, weekEndOf, weekStartOf, workerWeek } from '@/lib/sites'
import KeepFold from '@/components/admin/kit/KeepFold'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.pay.title }
}

/**
 * «خلاص الخدّامة» — شاشة وحدها (30/11/2026، صاحب المشروع: «كلّ السبت … يخلّص الخدّام آخر الجمعة: الشيف من العهدة»).
 *
 * «كشف الفرقة» (04/12/2026، صاحب المشروع: «عنده عهدة وعنده خدامة وش خلص وش مازال لهم … انا ندخل خلصت هذا عطيتو 20,000
 * كونت، عندي اخر الجمعة حساب نكملو … يخرج لي طول قداش نكملو»، كيما الماكيتة V2): الحضائر شيبات فوق؛ تختار السبت؛ جدول
 * واحد: العامل، الأيام، المستحق، التسبقات، الخلاص المدفوع، الباقي — والمجموع تحت. «سجّل عملية في الكشف» في نفس الصفحة:
 * تسبقة ولّا خلاص، من العهدة (الشيف) ولّا من المكتب. النهار يبان كيف يكتبو الشيف، ويدخل في الفلوس بعد المصادقة.
 *
 * «استوديو التصميم» A5 (07/12/2026): مبدّل واحد فوق (خلاص الفرقة · كشف الشاف · العهدة)؛ تنبيه أحمر كي العهدة أقلّ من
 * خلاص السبت، وزرّو يعبّي الناقص في طلب العهدة (الشاف) ولّا في «اعطي عهدة» (المكتب)؛ وبطاقات الخدّامة على الهاتف
 * بزرّين كبار «+ أكونت» و«خلّص الباقي»، واللي تخلّص «شوف كشف العامل».
 */
export default async function SitePayPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ ok?: string; err?: string; samedi?: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  // السرعة (11/12/2026، «الإدارة رزينة»): قرايات الحضيرة تبدا مع الجلسة، موش بعد «يشوفها؟». الأبواب هي هي وبنفس
  // الترتيب (الجلسة، المعرّف، الباب)؛ القراية اللي تبدات قبل الباب ما تبان كان بعدو (lib/early-read.ts).
  const valid = isUuid(id)
  const dataRead = started(valid ? Promise.all([getSiteProject(id), getWorkerList(id), getWorkerLedgers(id), getLaborChoices(), getFloats(id), getFloatHolders(id)]) : Promise.resolve(null))
  const session = await requireStaff(locale, 'sites.work')
  if (!valid) notFound()
  // الحضائر اللي ينجم يخلّص فيها (تستحقّ الجلسة برك): تبدا مع الباب، موش بعدو
  const sitesRead = started(getPaySites(session))
  const access = await getSiteAccess(session, id)
  if (!access || !(access.pay || access.validator || access.all)) notFound()

  const [[project, workers, ledger, labor, floats, people], sites] = await Promise.all([dataRead.then((d) => d!), sitesRead])
  if (!project) notFound()

  const p = t.chantier.pay
  const today = tunisToday()
  const current = weekEndOf(today)
  const open = project.status !== 'archived'
  const canPay = access.pay && access.member && open
  // المكتب (المالية): يعطي تسبقة ولّا يخلّص من غير العهدة (04/12/2026)
  const canOffice = session.permissions.has('expenses.pay') && open
  const linesOf = (workerId: string) => ledger.attendance.filter((l) => l.worker_id === workerId)
  const paysOf = (workerId: string) => ledger.payments.filter((x) => x.worker_id === workerId)
  const weekOf = (workerId: string, saturday: string) => workerWeek(linesOf(workerId), paysOf(workerId), saturday)

  // السبت المختار: من العنوان؛ وإلّا اليوم كان سبت؛ وإلّا السبت اللي فات كان فيه خدّام ما تخلّصش؛ وإلّا السبت الجاي
  const last = addDays(current, -7)
  const lastOpen = workers.some((w) => {
    const week = weekOf(w.id, last)
    return week.paid === 0 && payableOf(week) > 0
  })
  const saturday = sp.samedi && isSaturday(sp.samedi) && sp.samedi <= current ? sp.samedi : today === current ? current : lastOpen ? last : current
  const choices = recentSaturdays(today, 6)

  const rows = workers
    .map((w) => ({
      w,
      week: weekOf(w.id, saturday),
      paid: paysOf(w.id).find((x) => x.kind === 'pay' && x.week_end === saturday && !x.cancelled) ?? null,
    }))
    .filter((r) => r.w.active || r.week.quantity > 0 || r.week.pendingQuantity > 0 || r.week.due !== 0 || r.week.advances > 0 || r.paid)
  const sum = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + Math.round(pick(r) * 1000), 0) / 1000
  // الأيّام وحدها في المجموع (اللي يخلص بالمتر أمتارو موش أيّام)
  const days = rows.filter((r) => r.w.unit === 'jour')
  const totals = {
    quantity: Math.round(days.reduce((s, r) => s + r.week.quantity * 100, 0)) / 100,
    pendingQuantity: Math.round(days.reduce((s, r) => s + r.week.pendingQuantity * 100, 0)) / 100,
    earned: sum((r) => r.week.earned),
    advances: sum((r) => r.week.advances),
    paid: sum((r) => r.week.paid + r.week.settled),
    left: sum((r) => payableOf(r.week)),
  }
  const myFloat = floats.get(session.userId) ?? null
  const s3 = t.admin3.sites
  const e = espAdmin(locale).pay
  const siteBase = `/${locale}/admin/chantiers/${id}`
  const canGive = session.permissions.has('expenses.advance') && open
  // عهدة الفريق: للمكتب اللي موش في الفريق (الشيف يشوف عهدتو هو فوق)
  const nameOfUser = (userId: string) => people.find((m) => m.id === userId)?.full_name ?? '—'
  const canStatement = session.permissions.has('budgets.read')
  // أصحاب العهدة كيما في «كشف الحساب»: فريق الحضيرة واللي تسلّمو عهدة عليها
  const holders = canPay
    ? []
    : [...floats.entries()].filter(([userId, f]) => people.some((x) => x.id === userId) && (f.given > 0 || f.left !== 0)).map(([userId, f]) => ({ userId, name: nameOfUser(userId), left: f.left }))
  // A5 · العهدة قدّام خلاص السبت: عهدة الشاف (هو)، ولّا عهدة الفريق الكلّ للمكتب. الناقص يتعبّى في الطلب ولّا في «اعطي عهدة»
  const teamFloat = holders.reduce((s, h) => s + Math.round(Math.max(0, h.left) * 1000), 0) / 1000
  const floatNow = canPay ? (myFloat?.left ?? 0) : people.length > 0 ? teamFloat : null
  const shortfall = open ? payShortfall(totals.left, floatNow) : 0
  const shortHref = canPay && access.costs ? `${siteBase}/ahda?montant=${shortfall}` : canGive ? `/${locale}/admin/projets/${id}/ahda?montant=${shortfall}` : null
  const ahdaHref = access.costs && access.member && open ? `${siteBase}/ahda` : canGive ? `/${locale}/admin/projets/${id}/ahda` : null
  const shortText = formatMoney(shortfall, locale)
  const [shortA, shortB] = e.short.split('{amount}')
  const [goA, goB] = e.shortGo.split('{amount}')
  const units = t.chantier.units as Record<string, string>
  const methods = t.chantier.float.methods as Record<string, string>
  const money = (v: number) => (
    <>
      {formatMoney(v, locale)}
      <AmountWords amount={v} locale={locale} />
    </>
  )
  // خانة فارغة في الجدول: «—» بلاصة «0,000 د.ت» (الجدول يتقرا أسهل على التليفون)
  const cell = (v: number) => (v === 0 ? <span className="text-faint">—</span> : money(v))
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="project_id" value={id} />
    </>
  )
  const pickable = workers.filter((w) => w.active || rows.some((r) => r.w.id === w.id))

  return (
    <>
      <PageHead title={p.title} sub={`${project.ref} · ${project.name}`} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      {/* ── A5: مبدّل واحد — خلاص الفرقة · كشف الشاف · العهدة ── */}
      <ChefTabs locale={locale} siteId={id} on="khlas" ahdaHref={ahdaHref} />

      {sites.length > 1 && (
        <nav id="pay-sites" aria-label={p.sites} className="mb-4 flex gap-2 overflow-x-auto pb-1 text-sm">
          {sites.map((x) => (
            <Link
              key={x.id}
              href={`/${locale}/admin/chantiers/${x.id}/khlas`}
              aria-current={x.id === id ? 'page' : undefined}
              className={`shrink-0 rounded-full border px-3 py-1.5 font-medium ${x.id === id ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-brand hover:border-brand'}`}
            >
              <span className="num">{ltr(x.ref)}</span> · {x.name}
            </Link>
          ))}
        </nav>
      )}

      {/* ── A5: العهدة أقلّ من خلاص السبت ← تنبيه، والزرّ يعبّي الناقص ── */}
      {shortfall > 0 && floatNow !== null && (
        <section id="pay-short" role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-bad/30 bg-bad-soft px-4 py-3.5">
          <div className="min-w-0 flex-1 basis-64">
            <strong className="block font-display text-[0.95rem] leading-7 font-semibold text-bad">
              {shortA}
              <span className="num">{shortText}</span>
              {shortB}
            </strong>
            <AmountWords amount={shortfall} locale={locale} className="text-bad/80" />
            <dl className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-soft">
              <div>
                <dt className="inline">{canPay ? e.shortFloat : e.shortFloatTeam}: </dt>
                <dd className="num inline font-semibold text-ink">
                  {floatNow < 0 && <span className="font-normal text-warn">{t.chantier.float.over} · </span>}
                  {money(Math.abs(floatNow))}
                </dd>
              </div>
              <div>
                <dt className="inline">{e.shortDue}: </dt>
                <dd className="num inline font-semibold text-ink">{money(totals.left)}</dd>
              </div>
            </dl>
          </div>
          {shortHref && (
            <Link id="pay-short-go" href={shortHref} className={`${btnGold} min-h-11`}>
              <span>
                {goA}
                <span className="num">{shortText}</span>
                {goB}
              </span>
            </Link>
          )}
        </section>
      )}

      {canPay && myFloat && shortfall === 0 && (
        <Link href={`/${locale}/admin/chantiers/${id}#ma-caisse`} className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand/20 bg-surface px-4 py-3">
          <span className="text-sm font-semibold text-muted">{myFloat.left < 0 ? t.chantier.float.inHandOver : t.chantier.float.inHand}</span>
          <span className={`num display text-xl font-extrabold ${myFloat.left < 0 ? 'text-warn' : 'text-brand'}`}>{money(Math.abs(myFloat.left))}</span>
        </Link>
      )}

      {holders.length > 0 && (
        <section id="pay-floats" className="mb-4 rounded-xl border border-line bg-surface p-4">
          <h2 className="text-sm font-bold text-brand">{p.floatsTitle}</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {holders.map((h) => (
              <li key={h.userId} className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-canvas px-3 py-2">
                {canStatement ? (
                  <Link href={`/${locale}/admin/kashf?chantier=${id}&personne=u:${h.userId}`} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
                    {h.name}
                  </Link>
                ) : (
                  <span className="text-sm font-semibold text-ink">{h.name}</span>
                )}
                <span className={`num text-end font-bold ${h.left < 0 ? 'text-warn' : 'text-ink'}`}>
                  {h.left < 0 && <span className="block text-xs font-normal">{t.chantier.float.over}</span>}
                  {money(Math.abs(h.left))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <nav aria-label={p.pickWeek} className="mb-3 flex gap-2 overflow-x-auto pb-1 text-sm">
        {choices.map((s) => (
          <Link
            key={s}
            href={`/${locale}/admin/chantiers/${id}/khlas?samedi=${s}`}
            aria-current={s === saturday ? 'page' : undefined}
            className={`shrink-0 rounded-full border px-3 py-1.5 font-medium ${s === saturday ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-brand hover:border-brand'}`}
          >
            {p.saturday} {formatDate(s)}
          </Link>
        ))}
      </nav>

      <section id="pay-week" className="mb-3 rounded-2xl border border-line bg-surface p-3 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="v2-eyebrow text-xs font-semibold text-muted">
              {p.week}: {formatDate(weekStartOf(saturday))} ← {formatDate(saturday)}
            </p>
            <p className="mt-0.5 text-sm text-ink">{p.totalDue}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {floatNow !== null && totals.left > 0 && shortfall === 0 && <Tag tone="ok">✓ {e.enough}</Tag>}
            <p className="num display text-2xl font-extrabold text-brand">{money(totals.left)}</p>
          </div>
        </div>
        {totals.pendingQuantity > 0 && (
          <p className="mt-2 text-xs font-semibold text-warn">
            {p.pendingAll}: <span className="num">{formatQuantity(totals.pendingQuantity)}</span>
          </p>
        )}
      </section>

      <section id="forqa" className="scroll-mt-4">
        <Card title={p.forqaTitle} hint={p.forqaHint}>
          {rows.length === 0 ? (
            <Empty>{p.noWorkers}</Empty>
          ) : (
            <Fit min={240} label={p.forqaTitle}>
              {/* ── A5: بطاقات الخدّامة للهاتف — «+ أكونت» و«خلّص الباقي» كبار، واللي تخلّص «شوف كشف العامل» ── */}
              <ul id="forqa-cards" className="grid gap-3 md:hidden">
                {rows.map(({ w, week, paid }) => {
                  const leftPayable = payableOf(week)
                  const workerHref = `/${locale}/admin/chantiers/${id}/khlas/${w.id}`
                  return (
                    <li key={w.id} data-worker={w.id} className={`grid gap-2.5 rounded-[18px] border border-line bg-white p-4 shadow-xs ${w.active ? '' : 'opacity-70'}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link href={workerHref} className="display text-base font-bold text-ink underline-offset-4 hover:underline">
                            {w.name}
                          </Link>{' '}
                          <span className="text-sm text-muted">({nameOf(locale, labor.find((x) => x.id === w.labor_category_id))})</span>
                          {w.day_rate === 0 && (
                            <span className="mt-1 block">
                              <Pill tone="red">{p.rateMissing}</Pill>
                            </span>
                          )}
                        </div>
                        <div className="grid shrink-0 justify-items-end text-end">
                          {paid ? (
                            <Tag tone="ok">{e.paid}</Tag>
                          ) : week.due < 0 ? (
                            <>
                              <Tag tone="bad">
                                {p.over} <span className="num">{formatMoney(Math.abs(week.due), locale)}</span>
                              </Tag>
                              <AmountWords amount={Math.abs(week.due)} locale={locale} className="max-w-40" />
                            </>
                          ) : leftPayable > 0 ? (
                            <>
                              <Tag tone="warn">
                                {e.left} <span className="num">{formatMoney(leftPayable, locale)}</span>
                              </Tag>
                              <AmountWords amount={leftPayable} locale={locale} className="max-w-40" />
                            </>
                          ) : null}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs text-muted">
                        <p>
                          <span className="num font-semibold text-ink">{formatQuantity(week.quantity)}</span> {units[w.unit] ?? w.unit} ×{' '}
                          <span className="num font-semibold text-ink">{money(w.day_rate)}</span>
                          {week.pendingQuantity > 0 && (
                            <span className="block font-semibold text-warn">
                              + <span className="num">{formatQuantity(week.pendingQuantity)}</span> {p.pending}
                            </span>
                          )}
                        </p>
                        <p>
                          {paid ? (
                            <>
                              <span className="num font-semibold text-ink">{money(week.paid + week.settled)}</span> {e.paidAmount}
                            </>
                          ) : (
                            <>
                              {e.advance} <span className="num font-semibold text-ink">{cell(week.advances)}</span>
                            </>
                          )}
                        </p>
                      </div>

                      {paid ? (
                        <Link href={workerHref} className={`${btnGhost} min-h-11 w-full`}>
                          {e.seeWorker}
                        </Link>
                      ) : (
                        (canPay || canOffice) && (
                          <div className="flex gap-2">
                            <QuickWorkerMove workerId={w.id} kind="advance" label={s3.quickAdvance} wide />
                            {leftPayable > 0 && <QuickWorkerMove workerId={w.id} kind="pay" amount={leftPayable} label={s3.quickPayLeft} tone="gold" wide />}
                          </div>
                        )
                      )}
                    </li>
                  )
                })}
              </ul>

              {/* ── جدول الفرقة للحاسوب والطباعة ── */}
              <div className="hidden overflow-x-auto md:block">
                <table id="forqa-table" className="w-full min-w-[40rem]">
                  <thead>
                    <tr>
                      <th className="ui-th">{p.colWorker}</th>
                      <th className="ui-th">{p.colDays}</th>
                      <th className="ui-th">{p.colEarned}</th>
                      <th className="ui-th">{p.colAdvances}</th>
                      <th className="ui-th">{p.colPaid}</th>
                      <th className="ui-th">{p.colLeft}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(({ w, week, paid }) => {
                      const leftPayable = payableOf(week)
                      return (
                        <tr key={w.id} id={`w-${w.id}`} className={`scroll-mt-4 ${w.active ? '' : 'opacity-70'}`}>
                          <td className="ui-td">
                            <Link href={`/${locale}/admin/chantiers/${id}/khlas/${w.id}`} className="font-bold text-brand underline-offset-4 hover:underline">
                              {w.name}
                            </Link>
                            <span className="block text-xs text-muted">
                              {nameOf(
                                locale,
                                labor.find((x) => x.id === w.labor_category_id)
                              )}
                            </span>
                            <span className="mt-1 flex flex-wrap gap-1">
                              {w.day_rate === 0 && <Pill tone="red">{p.rateMissing}</Pill>}
                              {!w.active && <Pill tone="gray">{p.inactive}</Pill>}
                              {paid && <Pill tone="green">{p.paidPill}</Pill>}
                            </span>
                            {(canPay || canOffice) && (
                              <span className="mt-2 flex flex-wrap gap-1.5">
                                <QuickWorkerMove workerId={w.id} kind="advance" label={s3.quickAdvance} />
                                {!paid && leftPayable > 0 && <QuickWorkerMove workerId={w.id} kind="pay" amount={leftPayable} label={s3.quickPayLeft} tone="gold" />}
                              </span>
                            )}
                          </td>
                          <td className="ui-td">
                            <span className="num font-semibold text-ink">{formatQuantity(week.quantity)}</span> <span className="text-xs text-muted">{units[w.unit] ?? w.unit}</span>
                            {week.pendingQuantity > 0 && (
                              <span className="block text-xs font-semibold text-warn">
                                + <span className="num">{formatQuantity(week.pendingQuantity)}</span> {p.pending}
                              </span>
                            )}
                          </td>
                          <td className="ui-td num">{cell(week.earned)}</td>
                          <td className="ui-td num">{cell(week.advances)}</td>
                          <td className="ui-td num">{cell(week.paid + week.settled)}</td>
                          <td className={`ui-td num font-bold ${week.due < 0 ? 'text-warn' : 'text-brand'}`}>
                            {week.due < 0 && <span className="block text-xs font-normal">{p.over}</span>}
                            {money(Math.abs(week.due))}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-canvas">
                      <th scope="row" className="ui-td text-start font-bold text-ink">
                        {p.total}
                      </th>
                      <td className="ui-td num font-bold">{formatQuantity(totals.quantity)}</td>
                      <td className="ui-td num font-bold">{cell(totals.earned)}</td>
                      <td className="ui-td num font-bold">{cell(totals.advances)}</td>
                      <td className="ui-td num font-bold">{cell(totals.paid)}</td>
                      <td className="ui-td num font-extrabold text-brand">{money(totals.left)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </Fit>
          )}
        </Card>
      </section>

      {/* ── compact (09/12): the two forms behind one line each; the quick buttons open «record» (QuickWorkerMove),
          and «add a worker» opens by itself while the crew is empty ── */}
      <div className="ak-folds mt-3">
        {(canPay || canOffice) && pickable.length > 0 && (
          <details id="record" className="ak-fold scroll-mt-4">
            <summary>{p.recordTitle}</summary>
            <div>
              <p className="mb-2 text-xs leading-5 text-muted">{p.recordHint}</p>
              <form id="record-form" action={recordWorkerMoveAction} className="grid gap-3 sm:grid-cols-2 @4xl:grid-cols-3">
                {hidden}
                <input type="hidden" name="week_end" value={saturday} />
                <Field label={p.colWorker}>
                  <select id="rec-worker" name="worker_id" required defaultValue="" className="ui-input min-h-11">
                    <option value="" disabled>
                      {p.pickWorker}
                    </option>
                    {pickable.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={p.kind}>
                  <select id="rec-kind" name="kind" defaultValue="advance" className="ui-input min-h-11">
                    <option value="advance">{p.kindAdvanceSpent}</option>
                    <option value="pay">{p.kindPayOut}</option>
                  </select>
                </Field>
                <Field label={p.amount}>
                  <input id="rec-amount" name="amount" required inputMode="decimal" dir="ltr" autoComplete="off" className={`${inputCls} num min-h-11`} />
                </Field>
                {canPay && canOffice ? (
                  <Field label={p.from}>
                    <select id="rec-source" name="source" defaultValue="float" className="ui-input min-h-11">
                      <option value="float">{p.fromFloat}</option>
                      <option value="office">{p.fromOffice}</option>
                    </select>
                  </Field>
                ) : (
                  <input type="hidden" name="source" value={canPay ? 'float' : 'office'} />
                )}
                {canOffice && (
                  <>
                    <Field label={p.method}>
                      <select id="rec-method" name="method" defaultValue="especes" className="ui-input min-h-11">
                        {OFFICE_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {methods[m] ?? m}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label={p.reference} optional={t.common.optional} hint={p.referenceHint}>
                      <input id="rec-reference" name="reference" maxLength={60} dir="ltr" autoComplete="off" className={`${inputCls} min-h-11`} />
                    </Field>
                  </>
                )}
                <div className="sm:col-span-2 @4xl:col-span-3">
                  <button type="submit" className={`${btnPrimary} min-h-11`}>
                    {p.record}
                  </button>
                </div>
              </form>
            </div>
          </details>
        )}

        {access.pay && project.status !== 'archived' && (
          <details id="worker-add" className="ak-fold" open={rows.length === 0}>
            <summary>{p.addTitle}</summary>
            <div>
              <p className="mb-2 text-xs leading-5 text-muted">{p.addHint}</p>
              <form id="worker-new" action={addSiteWorkerAction} className="grid gap-3 sm:grid-cols-2 @4xl:grid-cols-[repeat(4,minmax(0,1fr))_auto] @4xl:items-start">
                {hidden}
                <Field label={t.chantier.workerName}>
                  <input id="wn-name" name="worker_name" required minLength={2} maxLength={80} autoComplete="off" className={`${inputCls} min-h-11`} />
                </Field>
                <Field label={t.chantier.workerTrade}>
                  <select id="wn-trade" name="labor_category_id" required defaultValue={labor[0]?.id ?? ''} className="ui-input min-h-11">
                    {labor.map((x) => (
                      <option key={x.id} value={x.id}>
                        {nameOf(locale, x)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t.chantier.dayRate} hint={p.rateHint}>
                  <input id="wn-rate" name="rate" inputMode="decimal" dir="ltr" className={`${inputCls} num min-h-11`} />
                </Field>
                <Field label={p.phone} optional={t.common.optional}>
                  <input id="wn-phone" name="phone" inputMode="tel" dir="ltr" maxLength={20} className={`${inputCls} num min-h-11`} />
                </Field>
                <div className="sm:col-span-2 @4xl:col-span-1 @4xl:pt-7">
                  <button type="submit" className={`${btnGhost} ${btnSmall} min-h-11`}>
                    {p.add}
                  </button>
                </div>
              </form>
            </div>
          </details>
        )}
      </div>
    </>
  )
}
