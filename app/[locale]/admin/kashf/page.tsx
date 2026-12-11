import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import PartnerStatementDoc from '@/components/PartnerStatement'
import PrintButton from '@/components/PrintButton'
import { ReportStatusPill } from '@/components/site'
import { Btn, Empty, Notice, PageHead, Sheet, btn } from '@/components/admin/kit'
import FieldMessages from '@/components/admin/kit/FieldMessages'
import Fit from '@/components/admin/kit/Fit'
import { Field, Pill, btnDanger, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { cancelFloatReturnAction, recordFloatReturnAction, recordOfficePaymentAction } from '@/lib/actions/kashf'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { COMPANY } from '@/lib/company'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { partnerStatement } from '@/lib/invoices'
import { getInvoicedPartners, getInvoices, getPackSettings } from '@/lib/partner-queries'
import { getFloatHolders, getFloatLedger, getStatementSites, getWorkerLedgers, getWorkerList } from '@/lib/site-day-queries'
import { OFFICE_METHODS, floatStatement, tunisToday, workerStatement } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).kashf.title }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * «كشف الحساب» — المالية (30/11/2026، صاحب المشروع: «تختار الشخص والحضيرة وتاريخ «إلى غاية»، وتشوف تفاصيل الأيام
 * والتسبقات والدفعات. تنجّم تطبعه وتثبّت الخلاص الفعلي مع التاريخ والمرجع. نفس الدفعة ما تتسجّلش مرّتين»).
 * الشخص: خدّام (أيّامو وكلّ فلوس خذاها) ولّا صاحب عهدة (تسلّم، رجّع، صرف، خلّص الخدّامة). الكشف يتطبع؛ النماذج لا.
 */
export default async function StatementPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; chantier?: string; personne?: string; jusqua?: string; type?: string; partenaire?: string }>
}) {
  const { locale: rawLocale } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  // speed (Agent 1, 11/12/2026): both statements need only the address — the one the address asks for starts with the
  // session (the partner one only for who may see partners, checked after it; else the site one starts then, as before).
  // Nothing is used before `requireStaff`
  const askedPartner = sp.partenaire && isUuid(sp.partenaire) ? sp.partenaire : null
  const partnerAsked = sp.type === 'partenaire'
  const partnerReads = () => Promise.all([getInvoicedPartners(), getPackSettings(), askedPartner ? getInvoices({ supplierId: askedPartner, limit: 2000 }) : Promise.resolve([])])
  const siteId = sp.chantier && isUuid(sp.chantier) ? sp.chantier : null
  const person = sp.personne ?? ''
  const workerId = person.startsWith('w:') && isUuid(person.slice(2)) ? person.slice(2) : null
  const userId = person.startsWith('u:') && isUuid(person.slice(2)) ? person.slice(2) : null
  const siteReads = () =>
    Promise.all([
      getStatementSites(),
      siteId ? getWorkerList(siteId) : Promise.resolve([]),
      siteId ? getFloatHolders(siteId) : Promise.resolve([]),
      siteId && workerId ? getWorkerLedgers(siteId, workerId) : Promise.resolve(null),
      siteId && userId ? getFloatLedger(siteId, userId) : Promise.resolve(null),
    ])
  const partnerRead = partnerAsked ? started(partnerReads()) : null
  const siteRead = partnerAsked ? null : started(siteReads())
  const session = await requireStaff(locale, 'budgets.read')
  const k = t.kashf
  const today = tunisToday()
  const until = sp.jusqua && DATE.test(sp.jusqua) && sp.jusqua <= today ? sp.jusqua : today
  const money = (v: number) => (
    <>
      {formatMoney(v, locale)}
      <AmountWords amount={v} locale={locale} />
    </>
  )

  // «كشف حساب الشريك» (04/12/2026، «زيد الخصم والصافي في كشف الحساب زادة»): فواتير الباكات، لمن يشوف الشركاء برك
  const canPartners = session.permissions.has('suppliers.read')
  const partnerMode = canPartners && sp.type === 'partenaire'
  // compact (owner 08/12/2026): the two kinds of statement as one row of chips, on the title's row
  const modes = canPartners ? (
    <nav id="kashf-modes" aria-label={k.modes} className="ak-chips">
      <ul>
        <li>
          <Link href={`/${locale}/admin/kashf`} aria-current={partnerMode ? undefined : 'page'} className="ak-chip">
            <span>{k.modeSite}</span>
          </Link>
        </li>
        <li>
          <Link href={`/${locale}/admin/kashf?type=partenaire`} aria-current={partnerMode ? 'page' : undefined} className="ak-chip">
            <span>{k.modePartner}</span>
          </Link>
        </li>
      </ul>
    </nav>
  ) : null

  if (partnerMode) {
    // السرعة (V4، 07/12): الشريك من العنوان، فواتيرو تتقرا مع القائمة (كانت رحلة بعدها) وما تتحسبش إلّا كي يكون فيها
    const asked = askedPartner
    const [partners, settings, askedInvoices] = await (partnerRead ?? partnerReads())
    const partner = asked ? (partners.find((x) => x.id === asked) ?? null) : null
    const invoices = partner ? askedInvoices : []
    const st = partner ? partnerStatement(invoices, { rate: settings.withholding_rate, threshold: settings.withholding_threshold }, until) : null
    return (
      <>
        {/* compact (owner 08/12/2026, «admin compact»): no lede; the kind, the partner and the date on the title's row; the
            statement (the sheet that prints) scrolls in its own box */}
        <div className="no-print">
          <PageHead
            title={k.title}
            action={
              partner && st ? (
                <>
                  <Link href={`/${locale}/admin/fournisseurs/${partner.id}#pack`} className={btn('line', 'sm')}>
                    {k.openPartner}
                  </Link>
                  <PrintButton label={k.print} className={btn('gold', 'sm')} />
                </>
              ) : undefined
            }
          >
            <div className="ak-filterbar">
              {modes}
              <form id="kashf-partner-pick" className="aa-filter">
                <input type="hidden" name="type" value="partenaire" />
                <select id="kashf-partner" name="partenaire" defaultValue={partner?.id ?? ''} aria-label={k.partner} className="aa-filter-sel aa-filter-sel--wide">
                  <option value="">{k.pickPartner}</option>
                  {partners.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.ref} · {x.company_name}
                    </option>
                  ))}
                </select>
                <input id="kashf-partner-until" name="jusqua" type="date" dir="ltr" max={today} defaultValue={until} aria-label={k.until} title={k.until} className="aa-filter-sel num" />
                <button type="submit" className={btn('line', 'sm')}>
                  {k.show}
                </button>
              </form>
            </div>
          </PageHead>
          <Notice ok={sp.ok} err={sp.err} t={t} />
        </div>

        {!partner || !st ? (
          <div className="no-print">
            <Empty ai="wallet" title={partners.length === 0 ? k.noPartners : k.pickPartnerHint} />
          </div>
        ) : (
          <Fit className="aa-doc" label={k.title}>
            <PartnerStatementDoc id="kashf-partner-doc" st={st} partner={partner} until={until} today={today} note={k.partnerNote} locale={locale} t={t} />
          </Fit>
        )}
      </>
    )
  }

  // السرعة (V4، 07/12): الحضيرة والشخص في العنوان، فالقوائم والكشف يتقراو مع بعضهم (كانو ثلاث رحلات متتابعة).
  // النتيجة ما تتستعملش إلّا كي الحضيرة في قائمة الكشف والشخص في قائمتها: عنوان مبدّل ما يورّي شيء.
  const [sites, askedWorkers, askedHolders, askedWorkerLedger, askedFloatLedger] = await (siteRead ?? siteReads())
  const site = siteId ? (sites.find((s) => s.id === siteId) ?? null) : null
  const workers = site ? askedWorkers : []
  const holders = site ? askedHolders : []
  const worker = workerId ? (workers.find((w) => w.id === workerId) ?? null) : null
  const holder = userId ? (holders.find((h) => h.id === userId) ?? null) : null
  const workerLedger = site && worker ? askedWorkerLedger : null
  const floatLedger = site && holder ? askedFloatLedger : null

  const methods = t.chantier.float.methods as Record<string, string>
  const kinds = k.kinds as Record<string, string>
  const units = t.chantier.units as Record<string, string>
  const canPay = session.permissions.has('expenses.pay')
  const canReturn = session.permissions.has('expenses.advance')
  const canCancel = session.permissions.has('expenses.cancel')
  const hidden = site ? (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="project_id" value={site.id} />
      <input type="hidden" name="jusqua" value={until} />
    </>
  ) : null

  // الخدّام إلى غاية النهار
  const wDays = workerLedger ? workerLedger.attendance.filter((l) => l.report_date <= until) : []
  const wMoney = workerLedger ? workerLedger.payments.filter((p) => p.paid_on <= until) : []
  const wTotals = workerLedger ? workerStatement(workerLedger.attendance, workerLedger.payments, until) : null
  // العهدة إلى غاية النهار
  const fAdv = floatLedger ? floatLedger.advances.filter((a) => a.given_on <= until) : []
  const fRet = floatLedger ? floatLedger.returns.filter((r) => r.returned_on <= until) : []
  const fCosts = floatLedger ? floatLedger.costs.filter((c) => c.report_date <= until) : []
  const fPays = floatLedger ? floatLedger.workerPays.filter((p) => p.paid_on <= until) : []
  // الشركات اللي خلّصها من عهدتو كي خذا السلعة (الشراءات 3ب-1): تتحسب مع المصاريف، والملغى مشطوب
  const fBuys = floatLedger ? floatLedger.buys.filter((b) => b.paid_on <= until) : []
  const fTotals = floatLedger
    ? floatStatement({
        given: fAdv.filter((a) => !a.cancelled_at).map((a) => a.amount),
        returned: fRet.filter((r) => !r.cancelled_at).map((r) => r.amount),
        spent: [...fCosts.map((c) => c.amount), ...fBuys.filter((b) => !b.cancelled).map((b) => b.amount)],
        paidWorkers: fPays.filter((p) => !p.cancelled).map((p) => p.amount),
      })
    : null

  const row = 'flex flex-wrap items-start justify-between gap-2 border-b border-line py-2 last:border-0'

  const here = site ? `/${locale}/admin/kashf?chantier=${site.id}${worker ? `&personne=w:${worker.id}` : holder ? `&personne=u:${holder.id}` : ''}&jusqua=${until}` : `/${locale}/admin/kashf`
  const PAY_SHEET = 'kashf-pay-sheet'
  const RETURN_SHEET = 'kashf-return-sheet'
  const shown = !!site && (!!worker || !!holder)

  return (
    <>
      {/* compact (owner 08/12/2026, «admin compact»): no lede; the kind, the site, the person and the date on the title's row;
          the statement (the sheet that prints) scrolls in its own box; «pay» and «returned» open a sheet */}
      <div className="no-print">
        <PageHead
          title={k.title}
          action={
            shown ? (
              <>
                {worker && site && (
                  <Link href={`/${locale}/admin/chantiers/${site.id}/khlas/${worker.id}`} className={btn('line', 'sm')}>
                    {k.openWorker}
                  </Link>
                )}
                <PrintButton label={k.print} className={btn('line', 'sm')} />
                {worker && canPay && wTotals ? (
                  <Btn sheet={PAY_SHEET} kind="gold" size="sm">
                    {k.payTitle}
                  </Btn>
                ) : holder && canReturn ? (
                  <Btn sheet={RETURN_SHEET} kind="gold" size="sm">
                    {k.returnTitle}
                  </Btn>
                ) : null}
              </>
            ) : undefined
          }
        >
          <div className="ak-filterbar">
            {modes}
            <form id="kashf-pick" className="aa-filter">
              <select id="kashf-site" name="chantier" defaultValue={site?.id ?? ''} aria-label={k.site} className="aa-filter-sel aa-filter-sel--wide">
                <option value="">{k.pickSite}</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.ref} · {s.name}
                  </option>
                ))}
              </select>
              <select id="kashf-person" name="personne" defaultValue={worker ? `w:${worker.id}` : holder ? `u:${holder.id}` : ''} disabled={!site} aria-label={k.person} className="aa-filter-sel aa-filter-sel--wide">
                <option value="">{site ? k.pickPerson : k.pickSiteFirst}</option>
                {holders.length > 0 && (
                  <optgroup label={k.holders}>
                    {holders.map((h) => (
                      <option key={h.id} value={`u:${h.id}`}>
                        {h.full_name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {workers.length > 0 && (
                  <optgroup label={k.workers}>
                    {workers.map((w) => (
                      <option key={w.id} value={`w:${w.id}`}>
                        {w.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              <input id="kashf-until" name="jusqua" type="date" dir="ltr" max={today} defaultValue={until} aria-label={k.until} title={k.until} className="aa-filter-sel num" />
              <button type="submit" className={btn('line', 'sm')}>
                {k.show}
              </button>
            </form>
          </div>
        </PageHead>
        <Notice ok={sp.ok} err={sp.err} t={t} />
      </div>

      {!site || (!worker && !holder) ? (
        <div className="no-print">
          <Empty ai="wallet" title={sites.length === 0 ? k.noSites : k.pickHint} />
        </div>
      ) : (
        <>
          <Fit className="aa-doc" label={k.title}>
          <article id="kashf-doc" className="print-doc rounded-xl border border-line bg-white p-4 sm:p-8">
            <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
              <div>
                <p className="display text-lg font-bold text-brand">{COMPANY.legalName[locale]}</p>
                <p className="text-xs text-muted">{k.title}</p>
              </div>
              <div className="text-end text-sm">
                <p className="font-bold text-ink">{worker ? worker.name : holder?.full_name}</p>
                <p className="text-xs text-muted">{worker ? k.workerLabel : k.holderLabel}</p>
                <p className="text-xs text-muted">
                  <span className="num">{ltr(site.ref)}</span> · {site.name}
                </p>
                <p className="text-xs text-muted">
                  {k.untilLabel} {formatDate(until)} · {k.printedOn} {formatDate(today)}
                </p>
              </div>
            </header>

            {worker && wTotals && (
              <>
                <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-muted">{worker.unit === 'm2' ? k.meters : k.days}</dt>
                    <dd className="num text-base font-bold text-ink">{formatQuantity(wTotals.quantity)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{k.earned}</dt>
                    <dd className="num text-base font-bold text-ink">{money(wTotals.earned)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{k.taken}</dt>
                    <dd className="num text-base font-bold text-ink">{money(wTotals.advances + wTotals.paid + wTotals.settled)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{wTotals.balance < 0 ? k.balanceOver : k.balance}</dt>
                    <dd className={`num display text-xl font-extrabold ${wTotals.balance < 0 ? 'text-warn' : 'text-brand'}`}>{money(Math.abs(wTotals.balance))}</dd>
                  </div>
                </dl>
                {/* «بالمصادقة» (04/12/2026): الأيّام اللي تستنّى المصادقة تبان، وما تدخلش في الرصيد */}
                {wTotals.pendingQuantity > 0 && (
                  <p id="kashf-pending" className="mt-3 text-xs font-semibold text-warn">
                    {t.chantier.pay.pendingAll}: <span className="num">{formatQuantity(wTotals.pendingQuantity)}</span> {units[worker.unit] ?? worker.unit}
                  </p>
                )}

                <h2 className="mt-6 text-sm font-bold text-brand">{k.daysTitle}</h2>
                {wDays.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{k.none}</p>
                ) : (
                  <ul id="kashf-days" className="mt-2">
                    {wDays.map((l) => (
                      <li key={l.id} className={row}>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                          {formatDate(l.report_date)}
                          <span className="text-xs text-muted">
                            <span className="num">{formatQuantity(l.quantity)}</span> {units[worker.unit] ?? worker.unit} × <span className="num">{formatMoney(l.unit_amount, locale)}</span> <AmountWords amount={l.unit_amount} locale={locale} block={false} className="ms-1" />
                          </span>
                          <ReportStatusPill status={l.status} t={t} />
                        </span>
                        <span className="num text-sm font-bold text-ink">{money(l.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <h2 className="mt-6 text-sm font-bold text-brand">{k.moneyTitle}</h2>
                {wMoney.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{k.none}</p>
                ) : (
                  <ul id="kashf-money" className="mt-2">
                    {wMoney.map((p) => (
                      <li key={p.id} className={`${row} ${p.cancelled ? 'opacity-60' : ''}`}>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                          {formatDate(p.paid_on)}
                          <span className="num text-xs text-muted">{ltr(p.ref)}</span>
                          <Pill tone={p.kind === 'advance' ? 'gold' : p.kind === 'settle' ? 'blue' : 'green'}>{kinds[p.kind] ?? p.kind}</Pill>
                          <span className="text-xs text-muted">
                            {p.method ? methods[p.method] : k.fromFloat} {p.reference ? `· ${p.reference}` : ''} · {p.payer}
                          </span>
                          {p.cancelled && <Pill tone="red">{t.chantier.float.cancelled}</Pill>}
                        </span>
                        <span className={`num text-sm font-bold ${p.cancelled ? 'text-muted line-through' : 'text-ink'}`}>{money(p.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}

            {holder && fTotals && (
              <>
                <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div>
                    <dt className="text-xs text-muted">{k.given}</dt>
                    <dd className="num text-base font-bold text-ink">{money(fTotals.given)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{k.returned}</dt>
                    <dd className="num text-base font-bold text-ink">{money(fTotals.returned)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{k.spent}</dt>
                    <dd className="num text-base font-bold text-ink">{money(fTotals.spent)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{k.paidWorkers}</dt>
                    <dd className="num text-base font-bold text-ink">{money(fTotals.paidWorkers)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{fTotals.inHand < 0 ? k.inHandOver : k.inHand}</dt>
                    <dd className={`num display text-xl font-extrabold ${fTotals.inHand < 0 ? 'text-warn' : 'text-brand'}`}>{money(Math.abs(fTotals.inHand))}</dd>
                  </div>
                </dl>

                <h2 className="mt-6 text-sm font-bold text-brand">{k.givenTitle}</h2>
                {fAdv.length === 0 && fRet.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{k.none}</p>
                ) : (
                  <ul id="kashf-float" className="mt-2">
                    {fAdv.map((a) => (
                      <li key={a.id} className={`${row} ${a.cancelled_at ? 'opacity-60' : ''}`}>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                          {formatDate(a.given_on)}
                          <span className="num text-xs text-muted">{ltr(a.ref)}</span>
                          <Pill tone="green">{k.givenPill}</Pill>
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
                          <Pill tone="gold">{k.returnedPill}</Pill>
                          <span className="text-xs text-muted">
                            {methods[r.method] ?? r.method} {r.reference ? `· ${r.reference}` : ''}
                          </span>
                          {r.cancelled_at && <Pill tone="red">{t.chantier.float.cancelled}</Pill>}
                        </span>
                        <span className={`num text-sm font-bold ${r.cancelled_at ? 'text-muted line-through' : 'text-ink'}`}>{money(r.amount)}</span>
                        {canCancel && !r.cancelled_at && (
                          <form id={`return-cancel-${r.id}`} action={cancelFloatReturnAction} className="no-print flex w-full flex-wrap items-end gap-2 [&>.ak-field-msg]:basis-full">
                            {hidden}
                            <input type="hidden" name="user_id" value={holder.id} />
                            <input type="hidden" name="return_id" value={r.id} />
                            <FieldMessages messages={{ reason: t.err.reason_required }} fallback={t.err.generic} />
                            <input name="reason" required minLength={3} maxLength={300} placeholder={t.chantier.float.cancelReason} aria-label={`${t.chantier.float.cancelReason} — ${r.ref}`} className={`${inputCls} min-w-0 flex-1`} />
                            <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                              {t.chantier.float.cancel}
                            </button>
                          </form>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                <h2 className="mt-6 text-sm font-bold text-brand">{k.spentTitle}</h2>
                {fCosts.length === 0 && fPays.length === 0 && fBuys.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{k.none}</p>
                ) : (
                  <ul id="kashf-spent" className="mt-2">
                    {fBuys.map((b) => (
                      <li key={b.id} className={`${row} ${b.cancelled ? 'opacity-60' : ''}`}>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                          {formatDate(b.paid_on)}
                          {session.permissions.has('purchases.read') ? (
                            <Link href={`/${locale}/admin/commandes/${b.order_id}`} className="num text-xs font-semibold text-brand underline underline-offset-2">
                              {ltr(b.order_ref)}
                            </Link>
                          ) : (
                            <span className="num text-xs text-muted">{ltr(b.order_ref)}</span>
                          )}
                          <Pill tone="gold">{t.chantier.needs.pay.ledgerPill}</Pill>
                          <span className="text-xs text-muted">{b.supplier}</span>
                          {b.cancelled && <Pill tone="red">{t.chantier.float.cancelled}</Pill>}
                        </span>
                        <span className={`num text-sm font-bold ${b.cancelled ? 'text-muted line-through' : 'text-ink'}`}>{money(b.amount)}</span>
                      </li>
                    ))}
                    {fPays.map((p) => (
                      <li key={p.id} className={`${row} ${p.cancelled ? 'opacity-60' : ''}`}>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                          {formatDate(p.paid_on)}
                          <span className="num text-xs text-muted">{ltr(p.ref)}</span>
                          <Pill tone={p.kind === 'advance' ? 'gold' : 'green'}>{kinds[p.kind] ?? p.kind}</Pill>
                          <span className="text-xs text-muted">{p.worker}</span>
                        </span>
                        <span className={`num text-sm font-bold ${p.cancelled ? 'text-muted line-through' : 'text-ink'}`}>{money(p.amount)}</span>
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
          </article>
          </Fit>

          {worker && canPay && wTotals && (
            <Sheet id={PAY_SHEET} title={k.payTitle} kicker={worker.name} size="wide" defaultOpen={!!sp.err} closeHref={sp.err ? here : undefined} closeLabel={t.v4admin.close} notice={<Notice err={sp.err} t={t} />}>
              <p className="mb-3 text-xs leading-5 text-muted">{k.payHint}</p>
              <form id="kashf-pay" action={recordOfficePaymentAction} className="grid scroll-mt-4 gap-3 sm:grid-cols-2">
                {hidden}
                <input type="hidden" name="worker_id" value={worker.id} />
                <div className="sm:col-span-2">
                  <Field label={k.kind}>
                    <select id="kp-kind" name="kind" defaultValue="settle" className="ui-input min-h-11 sm:w-64">
                      <option value="settle">{k.kindSettle}</option>
                      <option value="advance">{k.kindAdvance}</option>
                    </select>
                  </Field>
                </div>
                <Field label={k.amount}>
                  <input id="kp-amount" name="amount" required inputMode="decimal" dir="ltr" defaultValue={wTotals.balance > 0 ? String(wTotals.balance).replace('.', ',') : ''} className={`${inputCls} num min-h-11`} />
                </Field>
                <Field label={k.date}>
                  <input id="kp-date" name="paid_on" type="date" dir="ltr" required max={today} defaultValue={today} className="ui-input min-h-11" />
                </Field>
                <Field label={k.method}>
                  <select id="kp-method" name="method" defaultValue="especes" className="ui-input min-h-11">
                    {OFFICE_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {methods[m]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={k.reference} hint={k.referenceHint}>
                  <input id="kp-ref" name="reference" maxLength={60} dir="ltr" className={`${inputCls} min-h-11`} />
                </Field>
                <div className="sm:col-span-2">
                  <Field label={t.chantier.float.note} optional={t.common.optional}>
                    <input id="kp-note" name="note" maxLength={300} className="ui-input" />
                  </Field>
                </div>
                <div>
                  <button type="submit" className={`${btnPrimary} min-h-11`}>
                    {k.paySave}
                  </button>
                </div>
              </form>
            </Sheet>
          )}

          {holder && canReturn && (
            <Sheet id={RETURN_SHEET} title={k.returnTitle} kicker={holder.full_name} size="wide" defaultOpen={!!sp.err} closeHref={sp.err ? here : undefined} closeLabel={t.v4admin.close} notice={<Notice err={sp.err} t={t} />}>
              <p className="mb-3 text-xs leading-5 text-muted">{k.returnHint}</p>
              <form id="kashf-return" action={recordFloatReturnAction} className="grid scroll-mt-4 gap-3 sm:grid-cols-2">
                {hidden}
                <input type="hidden" name="user_id" value={holder.id} />
                <Field label={k.amount}>
                  <input id="kr-amount" name="amount" required inputMode="decimal" dir="ltr" className={`${inputCls} num min-h-11`} />
                </Field>
                <Field label={k.date}>
                  <input id="kr-date" name="returned_on" type="date" dir="ltr" required max={today} defaultValue={today} className="ui-input min-h-11" />
                </Field>
                <Field label={k.method}>
                  <select id="kr-method" name="method" defaultValue="especes" className="ui-input min-h-11">
                    {OFFICE_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {methods[m]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={k.reference} hint={k.referenceHint}>
                  <input id="kr-ref" name="reference" maxLength={60} dir="ltr" className={`${inputCls} min-h-11`} />
                </Field>
                <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                  <button type="submit" className={`${btnPrimary} min-h-11`}>
                    {k.returnSave}
                  </button>
                  <Link href={`/${locale}/admin/projets/${site.id}/ahda?pour=${holder.id}`} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
                    {k.giveMore}
                  </Link>
                </div>
              </form>
            </Sheet>
          )}
        </>
      )}
    </>
  )
}
