import { Banner, Card, Empty, Field, Flash, PageHeader, btnPrimary, inputCls, tdCls, thCls } from '@/components/ui'
import { saveSmsSettingsAction } from '@/lib/actions/phone-code'
import { requireStaff } from '@/lib/auth'
import { displayPhone } from '@/lib/citizens'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { codeFlow, getSmsSettings } from '@/lib/phone-codes'
import { smsEnvAllows } from '@/lib/sms'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).sms.adminTitle }
}

type LogRow = { id: number; phone: string; status: string; segments: number; sender: string | null; error: string | null; created_at: string }

/**
 * الرسائل القصيرة — «كلّ شيء بارامترابل»: الدخول بالكود مفتوح أو مسكّر، الباب قبل التقدير وقبل الاختيار، اسم المرسل
 * (اليوم «MAZED»، ومن بعد اسم اللَّبنة كي يصادق عليه المزوّد)، الحدود، والسقف اليومي. فوق: الحالة وكم
 * خرج. تحت: آخر الرسائل. كلّ رسالة بالفلوس، فالأرقام هنا هي ما يتحاسب عليه.
 */
export default async function SmsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const s = t.sms
  await requireStaff(locale, 'users.manage')

  const dayAgo = new Date(Date.now() - 24 * 3600_000).toISOString()
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()
  const [settings, flow, { count: day }, { count: month }, { count: failed }, { data: logData }] = await Promise.all([
    getSmsSettings(),
    codeFlow(),
    sb().from('sms_log').select('id', { count: 'exact', head: true }).eq('status', 'sent').gte('created_at', dayAgo),
    sb().from('sms_log').select('id', { count: 'exact', head: true }).eq('status', 'sent').gte('created_at', monthStart),
    sb().from('sms_log').select('id', { count: 'exact', head: true }).eq('status', 'failed').gte('created_at', monthStart),
    sb().from('sms_log').select('id, phone, status, segments, sender, error, created_at').order('created_at', { ascending: false }).limit(40),
  ])
  const log = (logData ?? []) as LogRow[]
  // المفتاح والإذن من البيئة: يُقال هل هما موجودان، ولا يُعرض منهما شيء
  const envReady = smsEnvAllows(process.env)
  const numberField = (name: 'code_ttl_minutes' | 'per_phone_hour' | 'per_phone_day' | 'per_ip_hour' | 'daily_cap', label: string, hint: string, min: number, max: number) => (
    <Field label={label} hint={hint}>
      <input id={`sms-${name}`} name={name} type="number" dir="ltr" required min={min} max={max} step={1} defaultValue={settings[name]} className={`${inputCls} num`} />
    </Field>
  )

  return (
    <>
      <PageHeader title={s.adminTitle} lede={s.adminLede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div id="sms-state" className="mb-4">
        <Banner tone={flow === 'live' ? 'ok' : flow === 'dev' ? 'warn' : 'info'}>{flow === 'live' ? s.stateLive : flow === 'dev' ? s.stateDev : settings.enabled ? s.stateNoKey : s.stateOff}</Banner>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        <Card title={s.settingsTitle}>
          <form action={saveSmsSettingsAction} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <label className="flex items-start gap-3 rounded-xl border border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft sm:col-span-2">
              <input id="sms-enabled" type="checkbox" name="enabled" defaultChecked={settings.enabled} className="mt-1 accent-brand" />
              <span>
                <span className="block text-sm font-bold text-ink">{s.enabled}</span>
                <span className="mt-0.5 block text-xs leading-6 text-muted">{s.enabledHint}</span>
              </span>
            </label>
            <label className="flex items-start gap-3 rounded-xl border border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft sm:col-span-2">
              <input id="sms-gate" type="checkbox" name="gate_estimate" defaultChecked={settings.gate_estimate} className="mt-1 accent-brand" />
              <span>
                <span className="block text-sm font-bold text-ink">{s.gate}</span>
                <span className="mt-0.5 block text-xs leading-6 text-muted">{s.gateHint}</span>
              </span>
            </label>
            <label className="flex items-start gap-3 rounded-xl border border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft sm:col-span-2">
              <input id="sms-gate-choices" type="checkbox" name="gate_choices" defaultChecked={settings.gate_choices} className="mt-1 accent-brand" />
              <span>
                <span className="block text-sm font-bold text-ink">{s.gateChoices}</span>
                <span className="mt-0.5 block text-xs leading-6 text-muted">{s.gateChoicesHint}</span>
              </span>
            </label>
            <Field label={s.sender} hint={s.senderHint}>
              <input id="sms-sender" name="sender" dir="ltr" required minLength={3} maxLength={11} pattern="[A-Za-z0-9 ]{3,11}" defaultValue={settings.sender} className={inputCls} />
            </Field>
            {numberField('code_ttl_minutes', s.ttl, s.ttlHint, 2, 60)}
            {numberField('per_phone_hour', s.perPhoneHour, s.perPhoneHint, 1, 20)}
            {numberField('per_phone_day', s.perPhoneDay, s.perPhoneHint, 1, 50)}
            {numberField('per_ip_hour', s.perIpHour, s.perIpHint, 1, 200)}
            {numberField('daily_cap', s.dailyCap, s.dailyCapHint, 0, 100000)}
            <div className="sm:col-span-2">
              <button id="sms-save" type="submit" className={btnPrimary}>
                {t.common.save}
              </button>
            </div>
          </form>
        </Card>

        <div className="grid gap-4">
          <Card title={s.countsTitle}>
            <dl id="sms-counts" className="grid gap-2 text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-ink-soft">{s.sentDay}</dt>
                <dd className="num display text-lg font-extrabold text-brand">
                  {formatNumber(day ?? 0)} <span className="text-xs font-normal text-muted">/ {formatNumber(settings.daily_cap)}</span>
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-ink-soft">{s.sentMonth}</dt>
                <dd className="num font-bold text-ink">{formatNumber(month ?? 0)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-ink-soft">{s.failedMonth}</dt>
                <dd className="num font-bold text-ink">{formatNumber(failed ?? 0)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs leading-6 text-muted">{s.countsHint}</p>
          </Card>
          <Card title={s.envTitle}>
            <p className="text-sm leading-7 text-ink-soft">{envReady ? s.envReady : s.envMissing}</p>
          </Card>
        </div>
      </div>

      <div className="mt-4">
        <Card title={s.logTitle}>
          {log.length === 0 ? (
            <Empty>{s.logEmpty}</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table id="sms-log" className="w-full text-sm">
                <thead>
                  <tr>
                    <th className={thCls}>{s.logWhen}</th>
                    <th className={thCls}>{s.phone}</th>
                    <th className={thCls}>{s.logStatus}</th>
                    <th className={thCls}>{s.sender}</th>
                    <th className={thCls}>{s.logNote}</th>
                  </tr>
                </thead>
                <tbody>
                  {log.map((row) => (
                    <tr key={row.id}>
                      <td className={`${tdCls} text-muted`}>{formatDate(row.created_at)}</td>
                      <td className={`${tdCls} num`}>{ltr(displayPhone(row.phone))}</td>
                      <td className={tdCls}>{(s.statuses as Record<string, string>)[row.status] ?? row.status}</td>
                      <td className={`${tdCls} text-muted`}>{row.sender ?? ''}</td>
                      <td className={`${tdCls} text-xs text-muted`}>{row.status === 'failed' ? (row.error ?? '') : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
