import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Banner, Card, Field, Flash, PageHeader, btnGhost, btnPrimary, inputCls } from '@/components/ui'
import { submitComplementAction } from '@/lib/actions/citizen-portal'
import { requireCitizen } from '@/lib/auth'
import { FAMILY_FINANCE_FILE, FAMILY_STATUSES, isOpenRequest } from '@/lib/citizens'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).space.complementTitle }
}

const decimal = (n: number | null | undefined): string => (n === null || n === undefined ? '' : String(Number(n)).replace('.', ','))

/**
 * النموذج التكميلي (§9): لا يُفتح إلّا لمطلبٍ طلب له الفريق التكملة — عند
 * الإيداع لا يُسأل المواطن عن مداخيله (قرار 17/11/2026). المطلب يُقرأ
 * بمعرّفه وبمعرّف ملفّ صاحب الجلسة معاً.
 */
export default async function ComplementPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireCitizen(locale)
  // مخبّاة (21/11/2026): الملفّ العائلي والمالي في طلب التمويل وحده
  if (!FAMILY_FINANCE_FILE || !isUuid(id)) notFound()
  const tracking = `/${locale}/citoyen/demandes/${id}`

  const { data: request } = await sb()
    .from('housing_requests')
    .select('id, ref, status, details_requested_at, details_note')
    .eq('id', id)
    .eq('citizen_id', session.citizenId)
    .maybeSingle()
  if (!request) notFound()
  // لم تُطلب، أو المطلب أُغلق: لا نموذج
  if (!request.details_requested_at || !isOpenRequest(request.status as string)) redirect(tracking)

  const { data: profile } = await sb()
    .from('financial_profiles')
    .select('family_status, dependents, income, spouse_income, charges, personal_contribution')
    .eq('citizen_id', session.citizenId)
    .maybeSingle()

  return (
    <>
      <PageHeader
        title={t.space.complementTitle}
        lede={`${t.requests.one} ${ltr(request.ref)} — ${t.space.complementLede}`}
        action={
          <Link href={tracking} className={btnGhost}>
            {t.common.back}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {request.details_note && (
        <div className="mb-4">
          <p className="mb-1 text-xs font-semibold text-muted">{t.space.teamNote}</p>
          <Banner tone="info">{request.details_note}</Banner>
        </div>
      )}

      <Card>
        <form action={submitComplementAction} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="request_id" value={id} />
          <Field label={t.citizens.familyStatus}>
            <select id="cp-family" name="family_status" defaultValue={profile?.family_status ?? ''} className={inputCls}>
              <option value="">—</option>
              {FAMILY_STATUSES.map((f) => (
                <option key={f} value={f}>
                  {t.citizens.family[f]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.citizens.dependents}>
            <input id="cp-dependents" name="dependents" type="number" min={0} max={30} dir="ltr" defaultValue={profile?.dependents ?? ''} className={inputCls} />
          </Field>
          <Field label={t.citizens.income} hint={t.space.amountHint}>
            <input id="cp-income" name="income" inputMode="decimal" dir="ltr" defaultValue={decimal(profile?.income)} className={inputCls} />
          </Field>
          <Field label={t.citizens.spouseIncome} optional={t.common.optional}>
            <input id="cp-spouse" name="spouse_income" inputMode="decimal" dir="ltr" defaultValue={decimal(profile?.spouse_income)} className={inputCls} />
          </Field>
          <Field label={t.citizens.charges} optional={t.common.optional}>
            <input id="cp-charges" name="charges" inputMode="decimal" dir="ltr" defaultValue={decimal(profile?.charges)} className={inputCls} />
          </Field>
          <Field label={t.citizens.contribution} optional={t.common.optional}>
            <input id="cp-contribution" name="personal_contribution" inputMode="decimal" dir="ltr" defaultValue={decimal(profile?.personal_contribution)} className={inputCls} />
          </Field>
          <div className="sm:col-span-2">
            <button type="submit" className={btnPrimary}>
              {t.space.complementSubmit}
            </button>
          </div>
        </form>
      </Card>
    </>
  )
}
