import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import AccountCodeIssuer from '@/components/AccountCodeIssuer'
import { MailHistory, SheetActions, SheetMailResult } from '@/components/MailHistory'
import { HousingStatusPill } from '@/components/status'
import { Banner, Card, Empty, Field, Flash, PageHeader, btnPrimary, inputCls } from '@/components/ui'
import { createHousingRequestAction, emailResetCodeAction, saveCitizenAction, saveFinancialProfileAction } from '@/lib/actions/citizens'
import { requireStaff } from '@/lib/auth'
import { FAMILY_FINANCE_FILE, FAMILY_STATUSES, HOUSING_TYPES, displayPhone, financialSummary } from '@/lib/citizens'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { sameEmail } from '@/lib/password-reset'
import { getFinishingLevels } from '@/lib/project-queries'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import { workLabel } from '@/lib/work-kinds'

// عنوان القسم، لا اسم المواطن: العنوان يُحسب قبل فحص الصلاحية
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).citizens.title }
}

type RequestLine = { id: string; ref: string; housing_type: string; status: string; created_at: string }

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
  const session = await requireStaff(locale, 'citizens.read')
  const has = (p: string) => session.permissions.has(p)
  if (!isUuid(id)) notFound()

  const base = `/${locale}/admin/citoyens`
  const canManage = has('citizens.manage')
  // الملفّ العائلي والمالي مخبّى (21/11/2026): يُطلب في طلب التمويل وحده
  const canFinance = FAMILY_FINANCE_FILE && has('citizens.finance')

  const [{ data: citizen }, governorates, levels, { data: requestData }, { data: profile }, { data: pendingReset }] = await Promise.all([
    sb().from('citizens').select('*').eq('id', id).maybeSingle(),
    getGovernorates(),
    getFinishingLevels(),
    sb().from('housing_requests').select('id, ref, housing_type, work_kind, linear_meters, space_kind, status, created_at').eq('citizen_id', id).order('created_at', { ascending: false }),
    canFinance ? sb().from('financial_profiles').select('*').eq('citizen_id', id).maybeSingle() : Promise.resolve({ data: null }),
    sb().from('password_reset_requests').select('created_at, channel, email, code_sent_at').eq('citizen_id', id).eq('status', 'pending').order('created_at').limit(1).maybeSingle(),
  ])
  if (!citizen) notFound()
  const requests = (requestData ?? []) as RequestLine[]
  const summary = profile ? financialSummary({ income: Number(profile.income ?? 0), spouse_income: Number(profile.spouse_income ?? 0), charges: Number(profile.charges ?? 0) }) : null

  return (
    <>
      <PageHeader
        title={citizen.full_name}
        lede={`${citizen.ref} · ${ltr(displayPhone(citizen.phone))}`}
        action={<SheetActions composeHref={`${base}/${id}/email`} backHref={base} canWrite={canManage} t={t} />}
      />
      <SheetMailResult mail={sp.mail} t={t} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card title={t.citizens.identity}>
        <form action={saveCitizenAction} className="grid gap-3">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={id} />
          <fieldset disabled={!canManage} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t.citizens.fullName}>
              <input id="cit-name" name="full_name" required minLength={2} maxLength={120} defaultValue={citizen.full_name} className={inputCls} />
            </Field>
            <Field label={t.citizens.phone} hint={t.citizens.phoneHint}>
              <input id="cit-phone" name="phone" type="tel" dir="ltr" required defaultValue={displayPhone(citizen.phone)} className={inputCls} />
            </Field>
            <Field label={t.citizens.governorate}>
              <select id="cit-gov" name="governorate_code" required defaultValue={citizen.governorate_code} className={inputCls}>
                {governorates.map((g) => (
                  <option key={g.code} value={g.code}>
                    {nameOf(locale, g)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.citizens.email} optional={t.common.optional}>
              <input id="cit-email" name="email" type="email" dir="ltr" defaultValue={citizen.email ?? ''} className={inputCls} />
            </Field>
            <div className="sm:col-span-2">
              <Field label={t.citizens.address} optional={t.common.optional}>
                <input id="cit-address" name="address" maxLength={200} defaultValue={citizen.address ?? ''} className={inputCls} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label={t.citizens.notes} optional={t.common.optional}>
                <input id="cit-notes" name="notes" maxLength={500} defaultValue={citizen.notes ?? ''} className={inputCls} />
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
      </Card>

      {/* ── حساب المواطن: يدخل بهاتفه وكلمة سرّه. الرمز بديل الـSMS: يمليه عون بعد التثبّت ── */}
      <Card title={t.citizens.account} className="mt-5">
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
              {canManage && citizen.user_id && (
                <form action={emailResetCodeAction} className="mt-3">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="citizen_id" value={id} />
                  <button id="reset-send-email" type="submit" className={btnPrimary}>
                    {t.citizens.resetSendByEmail}
                  </button>
                  <p className="mt-2 max-w-2xl text-xs leading-6 text-muted">{t.citizens.resetSendByEmailHint}</p>
                </form>
              )}
            </div>
          )}
          {canManage && (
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
      </Card>

      {/* ── الوضعية العائلية والمالية: لا تُعرض ولا تُقرأ بلا صلاحيتها ── */}
      {canFinance && (
        <Card title={t.citizens.finance} hint={t.citizens.financeHint} className="mt-5 border-gold-light/60">
          {/* مطويّة ما دامت فارغة: الملفّ يبدأ بالمختصر، وهذه تُعمَّر حين يصير جدّياً */}
          <details id="finance" open={!!profile} className="scroll-mt-4">
            <summary className="mb-3 cursor-pointer text-sm font-semibold text-brand">{profile ? t.common.edit : t.citizens.financeLater}</summary>
          <form action={saveFinancialProfileAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="citizen_id" value={id} />
            <Field label={t.citizens.familyStatus} optional={t.common.optional}>
              <select id="fin-family" name="family_status" defaultValue={profile?.family_status ?? ''} className={inputCls}>
                <option value="">—</option>
                {FAMILY_STATUSES.map((f) => (
                  <option key={f} value={f}>
                    {t.citizens.family[f]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.citizens.dependents} optional={t.common.optional}>
              <input id="fin-dependents" name="dependents" type="number" min={0} max={30} dir="ltr" defaultValue={profile?.dependents ?? ''} className={inputCls} />
            </Field>
            <Field label={t.citizens.contribution} optional={t.common.optional}>
              <input id="fin-contribution" name="personal_contribution" inputMode="decimal" dir="ltr" defaultValue={decimal(profile?.personal_contribution)} className={inputCls} />
            </Field>
            <Field label={t.citizens.income} optional={t.common.optional}>
              <input id="fin-income" name="income" inputMode="decimal" dir="ltr" defaultValue={decimal(profile?.income)} className={inputCls} />
            </Field>
            <Field label={t.citizens.spouseIncome} optional={t.common.optional}>
              <input id="fin-spouse" name="spouse_income" inputMode="decimal" dir="ltr" defaultValue={decimal(profile?.spouse_income)} className={inputCls} />
            </Field>
            <Field label={t.citizens.charges} optional={t.common.optional}>
              <input id="fin-charges" name="charges" inputMode="decimal" dir="ltr" defaultValue={decimal(profile?.charges)} className={inputCls} />
            </Field>
            <div className="sm:col-span-2 lg:col-span-3">
              <button type="submit" className={btnPrimary}>
                {t.common.save}
              </button>
            </div>
          </form>
          </details>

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
        </Card>
      )}

      <Card title={t.citizens.requests} className="mt-5">
        {requests.length === 0 ? (
          <Empty>{t.citizens.noRequests}</Empty>
        ) : (
          <ul className="grid gap-2">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2">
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

        {canManage && (
          <form action={createHousingRequestAction} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="citizen_id" value={id} />
            <Field label={t.requests.housingType}>
              <select id="hr-type" name="housing_type" required defaultValue="maison" className={inputCls}>
                {HOUSING_TYPES.map((x) => (
                  <option key={x} value={x}>
                    {t.requests.types[x]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.requests.governorate}>
              <select id="hr-gov" name="governorate_code" required defaultValue={citizen.governorate_code} className={inputCls}>
                {governorates.map((g) => (
                  <option key={g.code} value={g.code}>
                    {nameOf(locale, g)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.requests.area} optional={t.common.optional} hint={t.projects.areaHint}>
              <input id="hr-area" name="desired_area_m2" inputMode="decimal" dir="ltr" placeholder="120" className={inputCls} />
            </Field>
            <Field label={t.requests.level} optional={t.common.optional}>
              <select id="hr-level" name="finishing_level_code" defaultValue="" className={inputCls}>
                <option value="">—</option>
                {levels.map((l) => (
                  <option key={l.code} value={l.code}>
                    {nameOf(locale, l)}
                  </option>
                ))}
              </select>
            </Field>
            <div className="sm:col-span-2 lg:col-span-4">
              <Field label={t.requests.description} optional={t.common.optional}>
                <input id="hr-description" name="description" maxLength={1000} className={inputCls} />
              </Field>
            </div>
            <div>
              <button type="submit" className={btnPrimary}>
                {t.citizens.newRequest}
              </button>
            </div>
          </form>
        )}
      </Card>
      <MailHistory citizenId={id} t={t} />
    </>
  )
}
