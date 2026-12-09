import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { EstimateStatusPill } from '@/components/status'
import { Field, btnPrimary, inputCls } from '@/components/ui'
import { Btn, Chips, Empty, Notice, PageHead, Search, Sheet, Table, withParam, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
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

  const path = `${base}/devis`
  const SETTINGS_SHEET = 'estimate-settings-sheet'
  const rates = `${t.estimates.marginRate} ${comma(settings?.margin_rate)} · ${t.estimates.choiceMarginRate} ${comma(settings?.choice_margin_rate)} · ${t.estimates.vatRateSetting} ${comma(settings?.vat_rate ?? 19)}`
  const cols: Col[] = [
    { key: 'ref', label: t.estimates.ref, num: true, phone: 'title' },
    { key: 'title', label: t.projects.estimateTitle, phone: 'sub' },
    { key: 'project', label: t.estimates.project, phone: 'hide' },
    { key: 'status', label: t.common.status, phone: 'meta' },
    { key: 'total', label: t.estimates.grandTotal, num: true, align: 'end', phone: 'meta' },
    { key: 'date', label: t.common.date, num: true, phone: 'hide' },
  ]

  return (
    <>
      {/* compact (owner 08/12/2026): no lede; the rates in one line under the title, their form in a sheet; search + statuses on one row; the list scrolls in its own box */}
      <PageHead
        title={t.estimates.title}
        action={
          canSet ? (
            <Btn sheet={SETTINGS_SHEET} kind="line" size="sm">
              {t.estimates.params}
            </Btn>
          ) : undefined
        }
      >
        <p id="estimate-settings" className="num text-xs leading-5 text-muted">
          {rates}
        </p>
        <div className="ak-filterbar">
          <Search action={path} q={q} placeholder={t.common.search} label={t.common.search} keep={{ status }} />
          <Chips
            label={t.common.status}
            items={[
              { href: withParam(path, sp, 'status', ''), label: t.estimates.anyStatus, on: !status },
              ...ESTIMATE_STATUSES.map((s) => ({ href: withParam(path, sp, 'status', s), label: t.estimates.status[s], on: status === s })),
            ]}
          />
        </div>
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {rows.length === 0 ? (
        <Empty ai="calculator" title={t.estimates.empty} />
      ) : (
        <Fit className="ak-fit--card ak-fit--duo" label={t.estimates.title}>
          <Table
            dense
            caption={t.estimates.title}
            cols={cols}
            rows={rows.map((v) => ({
              key: v.id,
              href: `${base}/devis/${v.id}`,
              cells: {
                ref: ltr(`${v.ref} · v${v.version_no}`),
                title: v.title,
                project: (
                  <>
                    <Link href={`${base}/projets/${v.project_id}`} className="text-brand underline-offset-4 hover:underline">
                      {v.project_name}
                    </Link>
                    <span className="block text-xs text-faint">{ltr(v.project_ref)}</span>
                  </>
                ),
                status: <EstimateStatusPill status={v.status} t={t} />,
                total: (
                  <>
                    {formatMoney(Number(v.total ?? 0), locale)}{' '}
                    <span dir="ltr" className="text-xs text-muted">
                      {v.tax_mode}
                    </span>
                    <AmountWords amount={Number(v.total ?? 0)} locale={locale} />
                  </>
                ),
                date: <span className="text-xs">{formatDate(v.created_at)}</span>,
              },
            }))}
          />
        </Fit>
      )}

      {/* «نسبة ربح الشركة 35%، وخلّي لي زادة خانة في الإدارة نكتبها أنا» (صاحب المشروع، 20/11/2026) */}
      {canSet && (
        <Sheet id={SETTINGS_SHEET} title={t.estimates.settingsTitle} kicker={t.estimates.title} defaultOpen={sp.err === 'rate_invalid'} closeLabel={t.v4admin.close} notice={sp.err === 'rate_invalid' ? <Notice err={sp.err} t={t} /> : null}>
          <p className="mb-3 text-xs leading-5 text-muted">{t.estimates.settingsHint}</p>
          <form action={saveEstimateSettingsAction} className="grid gap-3">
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
              <button type="submit" className={btnPrimary}>
                {t.common.save}
              </button>
            </div>
          </form>
        </Sheet>
      )}
    </>
  )
}
