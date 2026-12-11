import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import AccountCodeIssuer from '@/components/AccountCodeIssuer'
import { MailHistory, SheetMailResult, startMailHistory } from '@/components/MailHistory'
import PaymentPlanTable from '@/components/PaymentPlanTable'
import { FileStagePill, NextActionLine } from '@/components/ProjectFile'
import { HousingStatusPill } from '@/components/status'
import { Banner, Empty, Field, btnPrimary } from '@/components/ui'
import { Btn, Card, Notice, PageHead, Sheet } from '@/components/admin/kit'
import '@/styles/v4/admin-fit.css'
import TrashBar from '@/components/TrashBar'
import { createHousingRequestAction, emailResetCodeAction, saveCitizenAction, saveFinancialProfileAction } from '@/lib/actions/citizens'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { getConstructionMethods } from '@/lib/construction-queries'
import { FAMILY_FINANCE_FILE, FAMILY_STATUSES, HOUSING_TYPES, displayPhone, financialSummary } from '@/lib/citizens'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { sameEmail } from '@/lib/password-reset'
import { projectsOfClient, withContractPriced } from '@/lib/project-file'
import { getFileSteps } from '@/lib/project-file-queries'
import { getFinishingLevels } from '@/lib/project-queries'
import { getGovernorates } from '@/lib/queries'
import { getSimulatorConfig } from '@/lib/simulator-data'
import { sb } from '@/lib/supabase'
import { workLabel } from '@/lib/work-kinds'
import KeepFold from '@/components/admin/kit/KeepFold'

// عنوان القسم، لا اسم المواطن: العنوان يُحسب قبل فحص الصلاحية
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).citizens.title }
}

type RequestLine = { id: string; ref: string; housing_type: string; status: string; created_at: string }
type ClientProject = { id: string; ref: string; name: string; status: string; created_at: string; contract_signed_on: string | null; contract_amount: number | string | null }
type SimulationLine = { id: string; housing_type: string; area_m2: number; floors: number | null; completion_stage: string | null; construction_method: string | null; result: { low?: number; high?: number }; created_at: string }

const decimal = (n: number | null | undefined): string => (n === null || n === undefined ? '' : String(Number(n)).replace('.', ','))

/**
 * ملفّ مواطن (§9): معطياته، مطالبه، ووضعيته العائلية والمالية — وهذه لا
 * تُقرأ من القاعدة أصلاً لمن لا يملك صلاحيتها.
 */
export default async function CitizenPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string; mail?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  // speed (11/12/2026): the reads that need no rights start with the session check (a refused session drops them); the
  // ones behind a right (finance profile, projects) start right after it, all together. Same reads, same rights.
  const early = isUuid(id) ? citizenReads(id) : null
  const session = await requireStaff(locale, 'citizens.read')
  const has = (p: string) => session.permissions.has(p)
  if (!isUuid(id) || !early) notFound()

  const base = `/${locale}/admin/citoyens`
  // بطاقة الحريف مفصّلة (25/11/2026): من يعدّل البطاقة ليس من يولّد رمز الدخول، ولا من يفتح المطلب، ولا من يراسله
  const canManage = has('citizens.register')
  const canAccess = has('citizens.access')
  const canRequests = has('citizens.requests')
  // الملفّ العائلي والمالي مخبّى (21/11/2026): يُطلب في طلب التمويل وحده
  const canFinance = FAMILY_FINANCE_FILE && has('citizens.finance')

  const profileRead = started(
    Promise.resolve(canFinance ? sb().from('financial_profiles').select('*').eq('citizen_id', id).maybeSingle() : { data: null }),
  )
  // ملفّ المشروع الواحد (26/11/2026): «نفس الحريف ينجم يكون عنده أكثر من مشروع» — مشاريعو من مطالبو
  const seesProjects = has('projects.read')
  const projectsRead = started(
    Promise.resolve(
      seesProjects
        ? sb().from('housing_requests').select('project:projects(id, ref, name, status, created_at, contract_signed_on, contract_amount)').eq('citizen_id', id).not('project_id', 'is', null)
        : { data: [] },
    ).then(({ data: projectData }) => {
      const clientProjects = projectsOfClient((projectData ?? []) as unknown as { project: ClientProject | null }[])
      return getFileSteps(clientProjects.map(withContractPriced)).then((projectSteps) => ({ clientProjects, projectSteps }))
    }),
  )
  const [[{ data: citizen }, governorates, levels, { data: requestData }, { data: pendingReset }, { data: simulationData }, methods], advancePercent, { data: profile }, { clientProjects, projectSteps }] =
    await Promise.all([early.reads, early.advancePercent, profileRead, projectsRead])
  if (!citizen) notFound()
  // السلّة (29/11/2026): مطلب محذوف وحدو ما يبانش؛ كي الحريف الكلّ في السلّة، مطالبو يبانو معاه
  const requests = ((requestData ?? []) as (RequestLine & { deleted_at: string | null })[]).filter((r) => !r.deleted_at || !!citizen?.deleted_at)
  const simulations = (simulationData ?? []) as SimulationLine[]
  const summary = profile ? financialSummary({ income: Number(profile.income ?? 0), spouse_income: Number(profile.spouse_income ?? 0), charges: Number(profile.charges ?? 0) }) : null

  const REQUEST_SHEET = 'citizen-request-new'

  return (
    <>
      {/* compact (owner 08/12/2026): the projects and the requests first; identity, account, money, estimates and e-mails fold behind one line each */}
      <PageHead
        title={citizen.full_name}
        sub={`${ltr(citizen.ref)} · ${ltr(displayPhone(citizen.phone))}`}
        action={
          has('citizens.email') ? (
            <Link id="compose-email" href={`${base}/${id}/email`} className="ak-btn ak-btn--line ak-btn--sm">
              {t.mailbox.composeButton}
            </Link>
          ) : undefined
        }
      />
      <SheetMailResult mail={sp.mail} t={t} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />
      {/* السلّة (29/11/2026): «احذف الحريف…» ولّا «في السلّة» و«رجّع» */}
      <TrashBar kind="citizen" id={id} deletedAt={(citizen.deleted_at as string | null) ?? null} canDelete={has('citizens.delete')} locale={locale} t={t} />

      <div className={`grid gap-2.5 ${seesProjects ? 'lg:grid-cols-2' : ''}`}>
      {seesProjects && (
        <Card title={t.projectFile.clientProjects}>
          {clientProjects.length === 0 ? (
            <Empty>{t.projectFile.noClientProjects}</Empty>
          ) : (
            <ul id="client-projects" className="grid gap-2">
              {clientProjects.map((p) => {
                const step = projectSteps.get(p.id)
                return (
                  <li key={p.id} className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-2 last:border-b-0 last:pb-0">
                    <span className="min-w-0">
                      <Link href={`/${locale}/admin/projets/${p.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                        {p.name} <span className="num text-xs text-faint">{ltr(p.ref)}</span>
                      </Link>
                      {step && (
                        <span className="mt-1 block">
                          <NextActionLine step={step} t={t} compact />
                        </span>
                      )}
                    </span>
                    {step && <FileStagePill stage={step.stage} t={t} />}
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      )}
      <Card
        title={t.citizens.requests}
        action={
          canRequests ? (
            <Btn sheet={REQUEST_SHEET} kind="line" size="sm">
              {t.citizens.newRequest}
            </Btn>
          ) : undefined
        }
      >
        {requests.length === 0 ? (
          <Empty>{t.citizens.noRequests}</Empty>
        ) : (
          <ul className="grid gap-1.5">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-1.5 last:border-b-0 last:pb-0">
                <span>
                  <Link href={`/${locale}/admin/demandes/${r.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                    {ltr(r.ref)}
                  </Link>
                  <span className="ms-2 text-sm text-muted">{workLabel(r, t)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <HousingStatusPill status={r.status} t={t} />
                  <span className="text-xs text-faint">{formatDate(r.created_at)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}

      </Card>
      </div>

      <div className="ak-folds mt-2.5">
      <details className="ak-fold">
        <summary>{t.citizens.identity}</summary>
        <div>
        <form action={saveCitizenAction} className="grid gap-3">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={id} />
          <fieldset disabled={!canManage} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t.citizens.fullName}>
              <input id="cit-name" name="full_name" required minLength={2} maxLength={120} defaultValue={citizen.full_name} className="ui-input" />
            </Field>
            <Field label={t.citizens.phone} hint={t.citizens.phoneHint}>
              <input id="cit-phone" name="phone" type="tel" dir="ltr" required defaultValue={displayPhone(citizen.phone)} className="ui-input" />
            </Field>
            <Field label={t.citizens.governorate}>
              <select id="cit-gov" name="governorate_code" required defaultValue={citizen.governorate_code ?? ''} className="ui-input">
                {/* ملفّ فُتح بالاسم والرقم: لا ولاية بعد — تُختار، ولا تُكتب وحدها */}
                <option value="" disabled>
                  —
                </option>
                {governorates.map((g) => (
                  <option key={g.code} value={g.code}>
                    {nameOf(locale, g)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.citizens.email} optional={t.common.optional}>
              <input id="cit-email" name="email" type="email" dir="ltr" defaultValue={citizen.email ?? ''} className="ui-input" />
            </Field>
            <div className="sm:col-span-2">
              <Field label={t.citizens.address} optional={t.common.optional}>
                <input id="cit-address" name="address" maxLength={200} defaultValue={citizen.address ?? ''} className="ui-input" />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label={t.citizens.notes} optional={t.common.optional}>
                <input id="cit-notes" name="notes" maxLength={500} defaultValue={citizen.notes ?? ''} className="ui-input" />
              </Field>
            </div>
          </fieldset>
          {canManage && (
            <div>
              <button type="submit" className={btnPrimary}>
                {t.common.save}
              </button>
            </div>
          )}
        </form>
        </div>
      </details>
      {/* ── حساب المواطن: يدخل بهاتفه وكلمة سرّه. الرمز بديل الـSMS: يمليه عون بعد التثبّت ── */}
      <details className="ak-fold" open={!!pendingReset}>
        <summary>{t.citizens.account}</summary>
        <div id="account" className="scroll-mt-4">
          <p className="text-sm text-ink-soft">{citizen.user_id ? t.citizens.hasAccount : t.citizens.noAccount}</p>
          {pendingReset && (
            <div className="mt-3">
              <Banner tone="warn">
                {t.citizens.resetRequested} {formatDate(pendingReset.created_at)}
              </Banner>
            </div>
          )}
          {/*
            استرجاع بالإيميل (23/11/2026): الإيميل اللي كتبو الحريف في طلبو. كان هو المسجّل، الرمز مشالو وحدو؛
            كان جديد، العون يكلّمو على رقمو المسجّل، يتأكّد منّو، ثمّ يبعثلو الرمز بضغطة — الرمز ما يراهوش العون.
          */}
          {pendingReset?.email && (
            <div id="reset-email" className="mt-3 rounded-xl border border-line bg-surface-2 p-3 text-sm">
              <p>
                <span className="text-muted">{t.citizens.resetEmailTyped}:</span>{' '}
                <span dir="ltr" className="font-semibold break-all">
                  {pendingReset.email}
                </span>
              </p>
              <p className={`mt-1 text-xs leading-6 ${pendingReset.code_sent_at || sameEmail(citizen.email, pendingReset.email) ? 'text-ink-soft' : 'font-semibold text-warn'}`}>
                {pendingReset.code_sent_at
                  ? sameEmail(citizen.email, pendingReset.email)
                    ? t.citizens.resetCodeSent
                    : t.citizens.resetCodeSentDevice
                  : sameEmail(citizen.email, pendingReset.email)
                    ? t.citizens.resetEmailSame
                    : t.citizens.resetEmailNew}
              </p>
              {canAccess && citizen.user_id && (
                <form action={emailResetCodeAction} className="mt-3">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="citizen_id" value={id} />
                  {/* العنوان اللي يشوفو العون هو اللي يمشيلو الرمز، لا غيره (السيكيوريتي، 24/11/2026) */}
                  <input type="hidden" name="email" value={pendingReset.email} />
                  {!sameEmail(citizen.email, pendingReset.email) && (
                    <label className="mb-3 flex max-w-2xl items-start gap-2 text-xs leading-6">
                      <input id="reset-confirm-call" type="checkbox" name="confirmed" required className="mt-1" />
                      <span className="font-semibold">{t.citizens.resetConfirmCall}</span>
                    </label>
                  )}
                  <button id="reset-send-email" type="submit" className={btnPrimary}>
                    {t.citizens.resetSendByEmail}
                  </button>
                  <p className="mt-2 max-w-2xl text-xs leading-6 text-muted">{t.citizens.resetSendByEmailHint}</p>
                </form>
              )}
            </div>
          )}
          {canAccess && (
            <div className="mt-4 border-t border-line pt-4">
              <p className="mb-3 max-w-2xl text-xs leading-6 text-muted">{t.citizens.issueHint}</p>
              <AccountCodeIssuer
                locale={locale}
                citizenId={id}
                labels={{ issue: t.citizens.issueCode, shown: t.citizens.codeShown, valid: t.citizens.codeValid, purposes: t.citizens.codeFor }}
                errors={t.err}
              />
            </div>
          )}
        </div>
      </details>
      {/* ── الوضعية العائلية والمالية: لا تُعرض ولا تُقرأ بلا صلاحيتها ── */}
      {canFinance && (
        <details className="ak-fold">
          <summary>{t.citizens.finance}</summary>
          <div>
          <p className="mb-3 text-xs leading-5 text-muted">{t.citizens.financeHint}</p>
          {/* مطويّة (admin compact 08/12): الرابط #finance يحلّها */}
          <div id="finance" className="scroll-mt-4">
          <form action={saveFinancialProfileAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="citizen_id" value={id} />
            <Field label={t.citizens.familyStatus} optional={t.common.optional}>
              <select id="fin-family" name="family_status" defaultValue={profile?.family_status ?? ''} className="ui-input">
                <option value="">—</option>
                {FAMILY_STATUSES.map((f) => (
                  <option key={f} value={f}>
                    {t.citizens.family[f]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.citizens.dependents} optional={t.common.optional}>
              <input id="fin-dependents" name="dependents" type="number" min={0} max={30} dir="ltr" defaultValue={profile?.dependents ?? ''} className="ui-input" />
            </Field>
            <Field label={t.citizens.contribution} optional={t.common.optional}>
              <input id="fin-contribution" name="personal_contribution" inputMode="decimal" dir="ltr" defaultValue={decimal(profile?.personal_contribution)} className="ui-input" />
            </Field>
            <Field label={t.citizens.income} optional={t.common.optional}>
              <input id="fin-income" name="income" inputMode="decimal" dir="ltr" defaultValue={decimal(profile?.income)} className="ui-input" />
            </Field>
            <Field label={t.citizens.spouseIncome} optional={t.common.optional}>
              <input id="fin-spouse" name="spouse_income" inputMode="decimal" dir="ltr" defaultValue={decimal(profile?.spouse_income)} className="ui-input" />
            </Field>
            <Field label={t.citizens.charges} optional={t.common.optional}>
              <input id="fin-charges" name="charges" inputMode="decimal" dir="ltr" defaultValue={decimal(profile?.charges)} className="ui-input" />
            </Field>
            <div className="sm:col-span-2 lg:col-span-3">
              <button type="submit" className={btnPrimary}>
                {t.common.save}
              </button>
            </div>
          </form>
          </div>

          {summary && summary.household > 0 && (
            <div className="mt-4 border-t border-line pt-4">
              <dl className="grid gap-x-8 gap-y-2 sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted">{t.citizens.household}</dt>
                  <dd className="num font-bold text-brand">{formatMoney(summary.household, locale)}</dd>
                  <dd className="basis-full text-end">
                    <AmountWords amount={summary.household} locale={locale} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{t.citizens.available}</dt>
                  <dd className="num font-bold">{formatMoney(summary.available, locale)}</dd>
                  <dd className="basis-full text-end">
                    <AmountWords amount={summary.available} locale={locale} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{t.citizens.chargeRatio}</dt>
                  <dd className="num font-bold">{summary.chargeRatio !== null ? ltr(`${String(summary.chargeRatio).replace('.', ',')} %`) : '—'}</dd>
                </div>
              </dl>
              <p className="mt-2 text-xs leading-6 text-faint">{t.citizens.summaryNote}</p>
            </div>
          )}
          </div>
        </details>
      )}
      {simulations.length > 0 && (
        <details className="ak-fold">
          <summary>
            {t.sms.computedTitle} (<span className="num">{simulations.length}</span>)
          </summary>
          <div>
          <p className="mb-2 text-xs leading-5 text-muted">{t.sms.computedHint}</p>
          <ul id="citizen-simulations" className="grid gap-2">
            {simulations.map((x, index) => {
              const method = methods.find((m) => m.code === x.construction_method)
              const stage = x.completion_stage ? (t.sim.stages as Record<string, { name: string }>)[x.completion_stage]?.name : null
              return (
                <li key={x.id} className="rounded-xl border border-line px-3 py-2 text-sm">
                  <p className="font-semibold text-ink">
                    {(t.requests.types as Record<string, string>)[x.housing_type] ?? x.housing_type} · <span className="num">{formatQuantity(Number(x.area_m2))}</span> {t.projects.squareMeters}
                    {stage && ` · ${stage}`}
                    {method && ` · ${nameOf(locale, method)}`}
                  </p>
                  <p className="mt-1 text-ink-soft">
                    {t.sim.between} <span className="num font-semibold text-brand">{formatMoney(Number(x.result?.low ?? 0), locale)}</span>
                    <AmountWords amount={Number(x.result?.low ?? 0)} locale={locale} className="mb-1" />
                    {t.sim.and} <span className="num font-semibold text-brand">{formatMoney(Number(x.result?.high ?? 0), locale)}</span>
                    <AmountWords amount={Number(x.result?.high ?? 0)} locale={locale} />
                  </p>
                  <p className="mt-1 text-xs text-faint">{formatDate(x.created_at)}</p>
                  {/* جدول الخلاص متاع التقدير هذا — الأخير مفتوح */}
                  <PaymentPlanTable id={`citizen-pay-${x.id}`} result={x.result} percent={advancePercent} open={index === 0} locale={locale} t={t} />
                </li>
              )
            })}
          </ul>
          </div>
        </details>
      )}
        <MailHistory citizenId={id} t={t} fold read={early.mail} />
      </div>
      {canRequests && (
        <Sheet id={REQUEST_SHEET} title={t.citizens.newRequest} kicker={citizen.full_name} closeLabel={t.v4admin.close}>
          <form action={createHousingRequestAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="citizen_id" value={id} />
            <Field label={t.requests.housingType}>
              <select id="hr-type" name="housing_type" required defaultValue="maison" className="ui-input">
                {HOUSING_TYPES.map((x) => (
                  <option key={x} value={x}>
                    {t.requests.types[x]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.requests.governorate}>
              <select id="hr-gov" name="governorate_code" required defaultValue={citizen.governorate_code ?? ''} className="ui-input">
                {/* ملفّ فُتح بالاسم والرقم: لا ولاية بعد — تُختار، ولا تُكتب وحدها */}
                <option value="" disabled>
                  —
                </option>
                {governorates.map((g) => (
                  <option key={g.code} value={g.code}>
                    {nameOf(locale, g)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.requests.area} optional={t.common.optional} hint={t.projects.areaHint}>
              <input id="hr-area" name="desired_area_m2" inputMode="decimal" dir="ltr" placeholder="120" className="ui-input" />
            </Field>
            <Field label={t.requests.level} optional={t.common.optional}>
              <select id="hr-level" name="finishing_level_code" defaultValue="" className="ui-input">
                <option value="">—</option>
                {levels.map((l) => (
                  <option key={l.code} value={l.code}>
                    {nameOf(locale, l)}
                  </option>
                ))}
              </select>
            </Field>
            <div>
              <Field label={t.requests.description} optional={t.common.optional}>
                <input id="hr-description" name="description" maxLength={1000} className="ui-input" />
              </Field>
            </div>
            <div>
              <button type="submit" className={btnPrimary}>
                {t.citizens.newRequest}
              </button>
            </div>
          </form>
        </Sheet>
      )}
    </>
  )
}

/** the citizen file's reads that need no rights (speed, 11/12/2026): started by the page with its session check */
function citizenReads(id: string) {
  const reads = started(
    Promise.all([
      sb().from('citizens').select('*').eq('id', id).maybeSingle(),
      getGovernorates(),
      getFinishingLevels(),
      sb().from('housing_requests').select('id, ref, housing_type, work_kind, linear_meters, space_kind, status, created_at, deleted_at').eq('citizen_id', id).order('created_at', { ascending: false }),
      sb().from('password_reset_requests').select('created_at, channel, email, code_sent_at').eq('citizen_id', id).eq('status', 'pending').order('created_at').limit(1).maybeSingle(),
      // ما حسبه في المحاكي: يُحفظ في ملفّه حين يدخل بالكود (وحين يحفظ أو يبعث) — الفريق يلقاه قبل ما يكلّمه
      sb().from('housing_simulations').select('id, housing_type, area_m2, floors, completion_stage, construction_method, result, created_at').eq('citizen_id', id).order('created_at', { ascending: false }).limit(5),
      getConstructionMethods(false),
    ]),
  )
  // «كيفاش نخلّص؟» عند الفريق (24/11/2026): نسبة التسبقة متاع اليوم — read only when the file has simulations, as before
  const advancePercent = started(reads.then(([, , , , , { data: simulationData }]) => ((simulationData ?? []).length > 0 ? getSimulatorConfig().then((c) => c.settings.advance_percent) : 0)))
  // the e-mails sent to the citizen (MailHistory's read), unconditional as before
  const mail = startMailHistory({ citizenId: id })
  return { reads, advancePercent, mail }
}
