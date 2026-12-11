import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChefTabs } from '@/components/EspAdminParts'
import PrintButton from '@/components/PrintButton'
import { ReportStatusPill } from '@/components/site'
import { Card, Empty, Pill, btnGhost, btnSmall } from '@/components/ui'
import { PageHead } from '@/components/admin/kit'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getFloatLedger, getFloats, getWorkerLedgers, getWorkerList } from '@/lib/site-day-queries'
import { getLaborChoices, getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { floatStatement, tunisToday, workerStatement } from '@/lib/sites'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.pay.mine.title }
}

/**
 * «كشف حسابي» — رئيس الحظيرة (05/12/2026، صاحب المشروع: «رئيس الحظيرة يبدا عنده حساب الخدّامة … عنده عهدة كذا كذا
 * عطى كذا كذا، وعنده 4 خدّامة … كلّ واحد يعرف قدّاش خذا أكونت، وكلّ واحد قدّاش مازال له … باش ما يقعدش يقيّد»).
 * فوق: عهدتو هو برك (تسلّم، رجّع، صرف، عطى للخدّامة، والباقي عندو) بالسطور. تحت: كلّ خدّام من الأوّل إلى اليوم
 * (`workerStatement`، المصادقة كيما «كشف الفرقة»). يتطبع. نفس الباب متاع «الخلاص»؛ المكتب عندو /admin/kashf.
 */
export default async function MySiteStatementPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  // السرعة (11/12/2026، «الإدارة رزينة»): قرايات الحضيرة تبدا مع الجلسة، موش بعد «يشوفها؟». الأبواب هي هي وبنفس
  // الترتيب (الجلسة، المعرّف، الباب)؛ القراية اللي تبدات قبل الباب ما تبان كان بعدو (lib/early-read.ts).
  const valid = isUuid(id)
  const dataRead = started(valid ? Promise.all([getSiteProject(id), getWorkerList(id), getWorkerLedgers(id), getLaborChoices(), getFloats(id)]) : Promise.resolve(null))
  const session = await requireStaff(locale, 'sites.work')
  if (!valid) notFound()
  const access = await getSiteAccess(session, id)
  if (!access || !(access.pay || access.validator || access.all)) notFound()

  const [project, workers, ledger, labor, floats] = (await dataRead)!
  if (!project) notFound()

  const p = t.chantier.pay
  const m = p.mine
  const k = t.kashf
  const today = tunisToday()
  const page = `/${locale}/admin/chantiers/${id}`
  const open = project.status !== 'archived'
  const ahdaHref = access.costs && access.member && open ? `${page}/ahda` : session.permissions.has('expenses.advance') && open ? `/${locale}/admin/projets/${id}/ahda` : null

  // العهدة: متاعو هو برك — كان عضو في الفريق ولّا تسلّم عهدة على الحضيرة هاذي
  const myFloat = floats.get(session.userId) ?? null
  const holds = access.member || (myFloat !== null && (myFloat.given > 0 || myFloat.spent > 0 || myFloat.pending > 0))
  const floatLedger = holds ? await getFloatLedger(id, session.userId) : null
  const fAdv = floatLedger ? floatLedger.advances.filter((a) => a.given_on <= today) : []
  const fRet = floatLedger ? floatLedger.returns.filter((r) => r.returned_on <= today) : []
  const fCosts = floatLedger ? floatLedger.costs.filter((c) => c.report_date <= today) : []
  const fPays = floatLedger ? floatLedger.workerPays.filter((x) => x.paid_on <= today) : []
  // الشركات اللي خلّصها من عهدتو كي خذا السلعة (الشراءات 3ب-1): تتحسب مع المصاريف
  const fBuys = floatLedger ? floatLedger.buys.filter((b) => b.paid_on <= today) : []
  const fTotals = floatLedger
    ? floatStatement({
        given: fAdv.filter((a) => !a.cancelled_at).map((a) => a.amount),
        returned: fRet.filter((r) => !r.cancelled_at).map((r) => r.amount),
        spent: [...fCosts.map((c) => c.amount), ...fBuys.filter((b) => !b.cancelled).map((b) => b.amount)],
        paidWorkers: fPays.filter((x) => !x.cancelled).map((x) => x.amount),
      })
    : null
  const floatEmpty = fAdv.length === 0 && fRet.length === 0 && fCosts.length === 0 && fPays.length === 0 && fBuys.length === 0

  // الفرقة من الأوّل إلى اليوم
  const rows = workers
    .map((w) => ({
      w,
      st: workerStatement(
        ledger.attendance.filter((l) => l.worker_id === w.id),
        ledger.payments.filter((x) => x.worker_id === w.id),
        today,
      ),
    }))
    .filter((r) => r.w.active || r.st.quantity > 0 || r.st.pendingQuantity > 0 || r.st.earned > 0 || r.st.advances > 0 || r.st.paid > 0 || r.st.settled > 0)
  const sum = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + Math.round(pick(r) * 1000), 0) / 1000
  const days = rows.filter((r) => r.w.unit === 'jour')
  const totals = {
    quantity: Math.round(days.reduce((s, r) => s + r.st.quantity * 100, 0)) / 100,
    pendingQuantity: Math.round(days.reduce((s, r) => s + r.st.pendingQuantity * 100, 0)) / 100,
    earned: sum((r) => r.st.earned),
    advances: sum((r) => r.st.advances),
    paid: sum((r) => r.st.paid + r.st.settled),
    left: sum((r) => Math.max(0, r.st.balance)),
  }

  const units = t.chantier.units as Record<string, string>
  const methods = t.chantier.float.methods as Record<string, string>
  const kinds = k.kinds as Record<string, string>
  const money = (v: number) => (
    <>
      {formatMoney(v, locale)}
      <AmountWords amount={v} locale={locale} />
    </>
  )
  const cell = (v: number) => (v === 0 ? <span className="text-faint">—</span> : money(v))
  const row = 'flex flex-wrap items-start justify-between gap-2 border-b border-line py-2 last:border-0'

  return (
    <>
      <div className="no-print">
        <PageHead title={m.title} sub={`${ltr(project.ref)} · ${project.name}`} action={<PrintButton label={m.print} className={`${btnGhost} ${btnSmall} min-h-11`} />} />
        {/* A5: نفس المبدّل فوق الشاشات الثلاث */}
        <ChefTabs locale={locale} siteId={id} on="kashf" ahdaHref={ahdaHref} />
      </div>

      <article id="kashf-mine" className="print-doc rounded-xl border border-line bg-white p-4 sm:p-8">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
          <div>
            <p className="display text-lg font-bold text-brand">{m.title}</p>
            <p className="text-sm text-ink">
              <span className="num">{ltr(project.ref)}</span> · {project.name}
            </p>
          </div>
          <p className="text-sm text-muted">
            {m.lede}: <span className="num">{formatDate(today)}</span>
          </p>
        </header>

        {holds && fTotals && (
          <section id="kashf-mine-float" className="mt-4">
            <h2 className="text-base font-bold text-brand">{m.floatTitle}</h2>
            {floatEmpty ? (
              <p className="mt-2 text-sm text-muted">{m.floatNone}</p>
            ) : (
              <>
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div>
                    <dt className="text-xs text-muted">{m.given}</dt>
                    <dd className="num text-base font-bold text-ink">{money(fTotals.given)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{m.returned}</dt>
                    <dd className="num text-base font-bold text-ink">{money(fTotals.returned)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{m.spent}</dt>
                    <dd className="num text-base font-bold text-ink">{money(fTotals.spent)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{m.paidWorkers}</dt>
                    <dd className="num text-base font-bold text-ink">{money(fTotals.paidWorkers)}</dd>
                  </div>
                  <div className={`col-span-2 rounded-lg px-3 py-2 sm:col-span-1 ${fTotals.inHand < 0 ? 'bg-warn-soft' : 'bg-canvas'}`}>
                    <dt className="text-xs font-semibold text-muted">{fTotals.inHand < 0 ? m.inHandOver : m.inHand}</dt>
                    <dd className={`num display text-xl font-extrabold ${fTotals.inHand < 0 ? 'text-warn' : 'text-brand'}`}>{money(Math.abs(fTotals.inHand))}</dd>
                  </div>
                </dl>

                <h3 className="mt-5 text-sm font-bold text-brand">{m.givenTitle}</h3>
                {fAdv.length === 0 && fRet.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{k.none}</p>
                ) : (
                  <ul id="kashf-mine-given" className="mt-2">
                    {fAdv.map((a) => (
                      <li key={a.id} className={`${row} ${a.cancelled_at ? 'opacity-60' : ''}`}>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                          {formatDate(a.given_on)}
                          <span className="num text-xs text-muted">{ltr(a.ref)}</span>
                          <Pill tone="green">{m.given}</Pill>
                          <span className="text-xs text-muted">{methods[a.method] ?? a.method}</span>
                          {a.cancelled_at && <Pill tone="red">{t.chantier.float.cancelled}</Pill>}
                        </span>
                        <span className={`num text-sm font-bold ${a.cancelled_at ? 'text-muted line-through' : 'text-ink'}`}>{money(a.amount)}</span>
                      </li>
                    ))}
                    {fRet.map((r) => (
                      <li key={r.id} className={`${row} ${r.cancelled_at ? 'opacity-60' : ''}`}>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                          {formatDate(r.returned_on)}
                          <span className="num text-xs text-muted">{ltr(r.ref)}</span>
                          <Pill tone="gold">{m.returned}</Pill>
                          {r.cancelled_at && <Pill tone="red">{t.chantier.float.cancelled}</Pill>}
                        </span>
                        <span className={`num text-sm font-bold ${r.cancelled_at ? 'text-muted line-through' : 'text-ink'}`}>{money(r.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <h3 className="mt-5 text-sm font-bold text-brand">{m.spentTitle}</h3>
                {fCosts.length === 0 && fPays.length === 0 && fBuys.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{k.none}</p>
                ) : (
                  <ul id="kashf-mine-spent" className="mt-2">
                    {fBuys.map((b) => (
                      <li key={b.id} className={`${row} ${b.cancelled ? 'opacity-60' : ''}`}>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                          {formatDate(b.paid_on)}
                          <span className="font-semibold">{b.supplier}</span>
                          <Pill tone="gold">{t.chantier.needs.pay.ledgerPill}</Pill>
                          <span className="num text-xs text-muted">{ltr(b.order_ref)}</span>
                          {b.cancelled && <Pill tone="red">{t.chantier.float.cancelled}</Pill>}
                        </span>
                        <span className={`num text-sm font-bold ${b.cancelled ? 'text-muted line-through' : 'text-ink'}`}>{money(b.amount)}</span>
                      </li>
                    ))}
                    {fPays.map((x) => (
                      <li key={x.id} className={`${row} ${x.cancelled ? 'opacity-60' : ''}`}>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                          {formatDate(x.paid_on)}
                          <span className="font-semibold">{x.worker}</span>
                          <Pill tone={x.kind === 'advance' ? 'gold' : 'green'}>{kinds[x.kind] ?? x.kind}</Pill>
                          <span className="num text-xs text-muted">{ltr(x.ref)}</span>
                          {x.cancelled && <Pill tone="red">{t.chantier.float.cancelled}</Pill>}
                        </span>
                        <span className={`num text-sm font-bold ${x.cancelled ? 'text-muted line-through' : 'text-ink'}`}>{money(x.amount)}</span>
                      </li>
                    ))}
                    {fCosts.map((c) => (
                      <li key={c.id} className={row}>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                          {formatDate(c.report_date)}
                          <span>{c.label}</span>
                          {c.payee && <span className="text-xs text-muted">{c.payee}</span>}
                          <ReportStatusPill status={c.status} t={t} />
                        </span>
                        <span className="num text-sm font-bold text-ink">{money(c.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </section>
        )}

        <section id="kashf-mine-team" className="mt-6">
          <h2 className="text-base font-bold text-brand">{m.teamTitle}</h2>
          <p className="mt-1 text-xs text-muted">{m.teamHint}</p>
          {rows.length === 0 ? (
            <div className="mt-3">
              <Empty>{p.noWorkers}</Empty>
            </div>
          ) : (
            <>
            {/* التليفون: بطاقة لكلّ خدّام، «مازال ليه» فوق بلا ما يجرّ الجدول على جنب */}
            <ul id="kashf-mine-cards" className="mt-3 grid gap-2 sm:hidden">
              {rows.map(({ w, st }) => (
                <li key={w.id} className={`rounded-xl border border-line bg-surface p-3 ${w.active ? '' : 'opacity-70'}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={`${page}/khlas/${w.id}`} className="font-bold text-brand underline-offset-4 hover:underline">
                        {w.name}
                      </Link>
                      <span className="block text-xs text-muted">{nameOf(locale, labor.find((x) => x.id === w.labor_category_id))}</span>
                    </div>
                    <div className="text-end">
                      <span className="block text-xs text-muted">{st.balance < 0 ? p.over : p.colLeft}</span>
                      <span className={`num display text-lg font-extrabold ${st.balance < 0 ? 'text-warn' : 'text-brand'}`}>{money(Math.abs(st.balance))}</span>
                    </div>
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-line pt-2 text-sm">
                    <div>
                      <dt className="text-xs text-muted">{p.colDays}</dt>
                      <dd>
                        <span className="num font-semibold text-ink">{formatQuantity(st.quantity)}</span> <span className="text-xs text-muted">{units[w.unit] ?? w.unit}</span>
                        {st.pendingQuantity > 0 && (
                          <span className="block text-xs font-semibold text-warn">
                            + <span className="num">{formatQuantity(st.pendingQuantity)}</span> {p.pending}
                          </span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">{p.colEarned}</dt>
                      <dd className="num">{cell(st.earned)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">{p.colAdvances}</dt>
                      <dd className="num">{cell(st.advances)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">{p.colPaid}</dt>
                      <dd className="num">{cell(st.paid + st.settled)}</dd>
                    </div>
                  </dl>
                </li>
              ))}
              <li className="flex items-center justify-between gap-3 rounded-xl bg-canvas p-3">
                <span className="font-bold text-ink">
                  {p.total} · {p.colLeft}
                </span>
                <span className="num display text-lg font-extrabold text-brand">{money(totals.left)}</span>
              </li>
            </ul>
            <div className="mt-3 hidden overflow-x-auto sm:block">
              <table id="kashf-mine-table" className="w-full min-w-[40rem]">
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
                  {rows.map(({ w, st }) => (
                    <tr key={w.id} className={w.active ? '' : 'opacity-70'}>
                      <td className="ui-td">
                        <Link href={`${page}/khlas/${w.id}`} className="font-bold text-brand underline-offset-4 hover:underline">
                          {w.name}
                        </Link>
                        <span className="block text-xs text-muted">
                          {nameOf(
                            locale,
                            labor.find((x) => x.id === w.labor_category_id),
                          )}
                        </span>
                        {!w.active && <Pill tone="gray">{p.inactive}</Pill>}
                      </td>
                      <td className="ui-td">
                        <span className="num font-semibold text-ink">{formatQuantity(st.quantity)}</span> <span className="text-xs text-muted">{units[w.unit] ?? w.unit}</span>
                        {st.pendingQuantity > 0 && (
                          <span className="block text-xs font-semibold text-warn">
                            + <span className="num">{formatQuantity(st.pendingQuantity)}</span> {p.pending}
                          </span>
                        )}
                      </td>
                      <td className="ui-td num">{cell(st.earned)}</td>
                      <td className="ui-td num">{cell(st.advances)}</td>
                      <td className="ui-td num">{cell(st.paid + st.settled)}</td>
                      <td className={`ui-td num font-bold ${st.balance < 0 ? 'text-warn' : 'text-brand'}`}>
                        {st.balance < 0 && <span className="block text-xs font-normal">{p.over}</span>}
                        {money(Math.abs(st.balance))}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-canvas">
                    <th scope="row" className="ui-td text-start font-bold text-ink">
                      {p.total}
                    </th>
                    <td className="ui-td num font-bold">
                      {formatQuantity(totals.quantity)}
                      {totals.pendingQuantity > 0 && (
                        <span className="block text-xs font-semibold text-warn">
                          + {formatQuantity(totals.pendingQuantity)} {p.pending}
                        </span>
                      )}
                    </td>
                    <td className="ui-td num font-bold">{cell(totals.earned)}</td>
                    <td className="ui-td num font-bold">{cell(totals.advances)}</td>
                    <td className="ui-td num font-bold">{cell(totals.paid)}</td>
                    <td className="ui-td num font-extrabold text-brand">{money(totals.left)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            </>
          )}
        </section>
      </article>

      {/* المكتب (موش في الفريق): عهدة كلّ واحد في «كشف الحساب» الكامل */}
      {!holds && session.permissions.has('budgets.read') && (
        <div className="no-print mt-5">
          <Card>
            <Link id="kashf-mine-office" href={`/${locale}/admin/kashf?chantier=${id}`} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
              {k.title}
            </Link>
          </Card>
        </div>
      )}
    </>
  )
}
