import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { EstimateStatusPill } from '@/components/status'
import { Card, Empty, Field, Flash, PageHeader, btnGhost, inputCls, tdCls } from '@/components/ui'
import { saveEstimateSettingsAction } from '@/lib/actions/estimates'
import { requireStaff } from '@/lib/auth'
import { ESTIMATE_STATUSES } from '@/lib/estimate-rules'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { safeSearch } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).estimates.title }
}

type Row = {
  id: string
  ref: string
  title: string
  version_no: number
  status: string
  tax_mode: string
  total: number | null
  created_at: string
  project_id: string
  project_ref: string
  project_name: string
}

/** كلّ إصدارات الديفيات — ومنها ما ينتظر المصادقة */
export default async function EstimatesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ q?: string; status?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'estimates.read')
  const canSet = session.permissions.has('rates.margin')
  const base = `/${locale}/admin`

  const q = safeSearch(sp.q ?? '')
  const status = sp.status && (ESTIMATE_STATUSES as readonly string[]).includes(sp.status) ? sp.status : ''

  let query = sb()
    .from('estimate_version_overview')
    .select('id, ref, title, version_no, status, tax_mode, total, created_at, project_id, project_ref, project_name')
  if (q) query = query.or(`ref.ilike.%${q}%,title.ilike.%${q}%,project_name.ilike.%${q}%,project_ref.ilike.%${q}%`)
  if (status) query = query.eq('status', status)
  else query = query.neq('status', 'archived')

  const [{ data }, { data: settings }] = await Promise.all([
    query.order('created_at', { ascending: false }).limit(200),
    sb().from('estimate_settings').select('margin_rate, choice_margin_rate, vat_rate').eq('id', true).maybeSingle(),
  ])
  const rows = (data ?? []) as Row[]
  const comma = (v: unknown) => String(Number(v ?? 0)).replace('.', ',')

  return (
    <>
      <PageHeader title={t.estimates.title} lede={t.estimates.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      {/* «نسبة ربح الشركة 35%، وخلّي لي زادة خانة في الإدارة نكتبها أنا» (صاحب المشروع، 20/11/2026) */}
      <section id="estimate-settings" className="mb-4">
        <Card title={t.estimates.settingsTitle} hint={t.estimates.settingsHint}>
          {canSet ? (
            <form action={saveEstimateSettingsAction} className="grid gap-3 @lg:grid-cols-[12rem_12rem_12rem_auto] sm:items-end">
              <input type="hidden" name="locale" value={locale} />
              <Field label={t.estimates.marginRate}>
                <input id="s-margin" name="margin_rate" inputMode="decimal" dir="ltr" required defaultValue={comma(settings?.margin_rate)} className={`${inputCls} num`} />
              </Field>
              <Field label={t.estimates.choiceMarginRate}>
                <input id="s-choice-margin" name="choice_margin_rate" inputMode="decimal" dir="ltr" required defaultValue={comma(settings?.choice_margin_rate)} className={`${inputCls} num`} />
              </Field>
              {/* «كلّ شيء باراميترابل من الإدارة» (30/11/2026): الأداء كان 19 مكتوبة في الكود */}
              <Field label={t.estimates.vatRateSetting} hint={t.estimates.vatSettingHint}>
                <input id="s-vat" name="vat_rate" inputMode="decimal" dir="ltr" required defaultValue={comma(settings?.vat_rate ?? 19)} className={`${inputCls} num`} />
              </Field>
              <div>
                <button type="submit" className={btnGhost}>
                  {t.common.save}
                </button>
              </div>
            </form>
          ) : (
            <p className="num text-sm font-semibold">
              {t.estimates.marginRate} {comma(settings?.margin_rate)} · {t.estimates.choiceMarginRate} {comma(settings?.choice_margin_rate)} · {t.estimates.vatRateSetting} {comma(settings?.vat_rate ?? 19)}
            </p>
          )}
        </Card>
      </section>

      <Card className="mb-4">
        <form className="grid gap-3 @lg:grid-cols-[1fr_14rem_auto]">
          <input id="f-q" name="q" defaultValue={q} placeholder={t.common.search} className="ui-input" />
          <select id="f-status" name="status" defaultValue={status} aria-label={t.common.status} className="ui-input">
            <option value="">{t.estimates.anyStatus}</option>
            {ESTIMATE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t.estimates.status[s]}
              </option>
            ))}
          </select>
          <button type="submit" className={btnGhost}>
            {t.common.filter}
          </button>
        </form>
      </Card>

      <Card>
        {rows.length === 0 ? (
          <Empty>{t.estimates.empty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="ui-th">{t.estimates.ref}</th>
                  <th className="ui-th">{t.projects.estimateTitle}</th>
                  <th className="ui-th">{t.estimates.project}</th>
                  <th className="ui-th">{t.common.status}</th>
                  <th className="ui-th">{t.estimates.grandTotal}</th>
                  <th className="ui-th">{t.common.date}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((v) => (
                  <tr key={v.id}>
                    <td className="ui-td">
                      <Link href={`${base}/devis/${v.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                        {ltr(`${v.ref} · v${v.version_no}`)}
                      </Link>
                    </td>
                    <td className="ui-td">{v.title}</td>
                    <td className="ui-td">
                      <Link href={`${base}/projets/${v.project_id}`} className="text-brand underline-offset-4 hover:underline">
                        {v.project_name}
                      </Link>
                      <span className="block text-xs text-faint">{ltr(v.project_ref)}</span>
                    </td>
                    <td className="ui-td">
                      <EstimateStatusPill status={v.status} t={t} />
                    </td>
                    <td className={`${tdCls} num`}>
                      {formatMoney(Number(v.total ?? 0), locale)}{' '}
                      <span dir="ltr" className="text-xs text-muted">
                        {v.tax_mode}
                      </span>
                      <AmountWords amount={Number(v.total ?? 0)} locale={locale} />
                    </td>
                    <td className={`${tdCls} text-xs text-muted`}>{formatDate(v.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
