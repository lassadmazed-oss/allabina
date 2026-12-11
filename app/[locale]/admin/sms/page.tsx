import { Banner, Empty, Field, btnPrimary, inputCls } from '@/components/ui'
import { Btn, Notice, PageHead, Sheet, Table, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import FieldMessages from '@/components/admin/kit/FieldMessages'
import { saveSmsSettingsAction } from '@/lib/actions/phone-code'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'
import { codeFlow, getSmsSettings } from '@/lib/phone-codes'
import { CODE_MAX_ATTEMPTS, maskPhone, smsEnvAllows } from '@/lib/sms'
import { LOG_LAG_MS, codeOfLog, fateOf, type CodeFate, type LoggedCode } from '@/lib/sms-log'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).sms.adminTitle }
}

type LogRow = {
  id: number
  phone: string
  template: string | null
  status: string
  segments: number
  sender: string | null
  error: string | null
  provider_ref: string | null
  created_at: string
}

/** «آخر الرسائل» (manager 10/12/2026): the WinSMS reference and what became of each code, in the page's own words */
const LOG_WORDS = {
  ar: {
    ref: 'مرجع WinSMS',
    code: 'الكود',
    fates: { in: 'دخل بيه', waiting: 'يستنّى', unused: 'ما تكتبش', locked: 'تسكّر (5 غلطات)', replaced: 'عوّضو كود آخر' },
    kinds: { payment_client: 'خلاص حريف', payment_pack: 'خلاص باك', payment_partner: 'خلاص شريك' },
  },
  fr: {
    ref: 'Réf. WinSMS',
    code: 'Le code',
    fates: { in: 'Connecté', waiting: 'En attente', unused: 'Jamais saisi', locked: 'Bloqué (5 erreurs)', replaced: 'Remplacé' },
    kinds: { payment_client: 'Paiement client', payment_pack: 'Paiement pack', payment_partner: 'Paiement partenaire' },
  },
} satisfies Record<'ar' | 'fr', { ref: string; code: string; fates: Record<CodeFate, string>; kinds: Record<'payment_client' | 'payment_pack' | 'payment_partner', string> }>

/** the hour in Tunis, under the date: a delivery problem is read in minutes */
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Tunis', hour: '2-digit', minute: '2-digit', hour12: false })

/**
 * الرسائل القصيرة — «كلّ شيء بارامترابل»: الدخول بالكود مفتوح أو مسكّر، الباب قبل التقدير وقبل الاختيار، اسم المرسل
 * (اليوم «MAZED»، ومن بعد اسم اللَّبنة كي يصادق عليه المزوّد)، الحدود، والسقف اليومي. فوق: الحالة وكم
 * خرج. تحت: آخر الرسائل. كلّ رسالة بالفلوس، فالأرقام هنا هي ما يتحاسب عليه.
 */
export default async function SmsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const s = t.sms
  const dayAgo = new Date(Date.now() - 24 * 3600_000).toISOString()
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()
  // speed (11/12/2026): the page's reads need no session: they start with the session check (a refused session drops
  // them); each SMS's codes as soon as the log is there
  const reads = started(
    Promise.all([
      getSmsSettings(),
      codeFlow(),
      sb().from('sms_log').select('id', { count: 'exact', head: true }).eq('status', 'sent').eq('template', 'code').gte('created_at', dayAgo),
      sb().from('sms_log').select('id', { count: 'exact', head: true }).eq('status', 'sent').gte('created_at', monthStart),
      sb().from('sms_log').select('id', { count: 'exact', head: true }).eq('status', 'failed').gte('created_at', monthStart),
    ]),
  )
  const logRead = started(
    Promise.resolve(
      sb()
        .from('sms_log')
        .select('id, phone, template, status, segments, sender, error, provider_ref, created_at')
        .order('created_at', { ascending: false })
        .limit(20),
    ).then(async ({ data: logData }) => {
      const log = (logData ?? []) as LogRow[]
      // each SMS's code (lib/sms-log.ts): the codes of these phones from just before the oldest line on (newer ones too)
      const phones = [...new Set(log.map((r) => r.phone))]
      const since = log.length ? new Date(Date.parse(log[log.length - 1].created_at) - LOG_LAG_MS).toISOString() : null
      const { data: codeData } =
        phones.length && since
          ? await sb().from('phone_codes').select('phone, created_at, used_at, expires_at, attempts').in('phone', phones).gte('created_at', since)
          : { data: [] }
      return { log, codes: (codeData ?? []) as LoggedCode[] }
    }),
  )
  await requireStaff(locale, 'users.manage')
  const [[settings, flow, { count: day }, { count: month }, { count: failed }], { log, codes }] = await Promise.all([reads, logRead])
  const now = Date.now()
  const w = LOG_WORDS[locale]
  // المفتاح والإذن من البيئة: يُقال هل هما موجودان، ولا يُعرض منهما شيء
  const envReady = smsEnvAllows(process.env)
  const numberField = (
    name: 'code_ttl_minutes' | 'per_phone_hour' | 'per_phone_day' | 'per_ip_hour' | 'daily_cap',
    label: string,
    hint: string,
    min: number,
    max: number,
  ) => (
    <Field key={name} label={label} hint={hint}>
      <input
        id={`sms-${name}`}
        name={name}
        type="number"
        dir="ltr"
        required
        min={min}
        max={max}
        step={1}
        defaultValue={settings[name]}
        className={`${inputCls} num`}
      />
    </Field>
  )

  // compact (manager 09/12/2026, «admin compact»): no lede; the state in one line, what went out and the key in one strip,
  // the last messages in a box that scrolls; the settings in a sheet («الإعدادات», the page's one action), opened again
  // on an error
  const SETTINGS_SHEET = 'sms-settings'
  // the server's bounds (saveSmsSettingsAction); a box out of them says its own range under it (manager 09/12, settings C)
  const numbers = [
    ['code_ttl_minutes', s.ttl, s.ttlHint, 2, 60],
    ['per_phone_hour', s.perPhoneHour, s.perPhoneHint, 1, 20],
    ['per_phone_day', s.perPhoneDay, s.perPhoneHint, 1, 50],
    ['per_ip_hour', s.perIpHour, s.perIpHint, 1, 200],
    ['daily_cap', s.dailyCap, s.dailyCapHint, 0, 100000],
  ] as const
  const TICK = 'mt-1 accent-brand'
  const logCols: Col[] = [
    { key: 'when', label: s.logWhen, phone: 'meta', width: '8rem' },
    { key: 'phone', label: s.phone, phone: 'title', width: '10rem' },
    { key: 'status', label: s.logStatus, phone: 'meta', width: '9rem' },
    { key: 'code', label: w.code, phone: 'meta', width: '9rem' },
    { key: 'ref', label: w.ref, phone: 'sub', width: '9rem' },
    { key: 'note', label: s.logNote, phone: 'sub' },
  ]
  const logRows = log.map((row) => {
    const isCode = row.template === 'code'
    const code = isCode && row.status !== 'failed' ? codeOfLog(row, codes) : null
    const fate = code ? fateOf(code, codes, now, CODE_MAX_ATTEMPTS) : null
    // a payment SMS (template payment_*) is not a code: show what it is, never a code's fate
    const kind = isCode ? null : (w.kinds[row.template as keyof typeof w.kinds] ?? row.template)
    return {
      key: String(row.id),
      tone: row.status === 'failed' || fate === 'unused' || fate === 'locked' ? ('warn' as const) : undefined,
      cells: {
        when: (
          <span className="text-muted">
            {formatDate(row.created_at)} <span className="num">{ltr(clock.format(new Date(row.created_at)))}</span>
          </span>
        ),
        // the number masked (first two, last three digits), as on the code screen
        phone: <span className="num">{ltr(maskPhone(row.phone))}</span>,
        status: (s.statuses as Record<string, string>)[row.status] ?? row.status,
        code: kind ? (
          <span data-kind={row.template}>{kind}</span>
        ) : fate ? (
          <span id={`sms-fate-${row.id}`} data-fate={fate}>{w.fates[fate]}</span>
        ) : (
          <span className="text-muted">—</span>
        ),
        // WinSMS's reference, for a message that went out only: on a development machine this field holds the code itself
        ref: <span className="num text-xs text-muted">{row.status === 'sent' && row.provider_ref ? ltr(row.provider_ref) : ''}</span>,
        note: <span className="text-xs text-muted">{row.status === 'failed' ? (row.error ?? '') : ''}</span>,
      },
    }
  })

  return (
    <>
      <PageHead
        title={s.adminTitle}
        action={
          <Btn sheet={SETTINGS_SHEET} kind="gold" size="sm">
            {s.settingsTitle}
          </Btn>
        }
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />

      <div id="sms-state" className="mb-3">
        <Banner tone={flow === 'live' ? 'ok' : flow === 'dev' ? 'warn' : 'info'}>
          {flow === 'live' ? s.stateLive : flow === 'dev' ? s.stateDev : settings.enabled ? s.stateNoKey : s.stateOff}
        </Banner>
      </div>

      <dl id="sms-counts" className="aa-strip aa-strip--sums aa-strip--wrap">
        <div>
          <dt>{s.sentDay}</dt>
          <dd className="num">
            {formatNumber(day ?? 0)} <span className="text-xs font-normal text-muted">/ {formatNumber(settings.daily_cap)}</span>
          </dd>
        </div>
        <div>
          <dt>{s.sentMonth}</dt>
          <dd className="num">{formatNumber(month ?? 0)}</dd>
        </div>
        <div data-tone={failed ? 'warn' : undefined}>
          <dt>{s.failedMonth}</dt>
          <dd className="num">{formatNumber(failed ?? 0)}</dd>
          <dd className="aa-strip-say">{s.countsHint}</dd>
        </div>
        <div id="sms-env" data-tone={envReady ? undefined : 'warn'}>
          <dt>{s.envTitle}</dt>
          <dd className="aa-strip-say">{envReady ? s.envReady : s.envMissing}</dd>
        </div>
      </dl>

      <Fit className="ak-fit--card aa-panes" label={s.logTitle}>
        <section id="sms-log" aria-label={s.logTitle}>
          <h2 className="aa-pane-h">{s.logTitle}</h2>
          {log.length === 0 ? <Empty>{s.logEmpty}</Empty> : <Table cols={logCols} rows={logRows} caption={s.logTitle} />}
        </section>
      </Fit>

      <Sheet
        id={SETTINGS_SHEET}
        title={s.settingsTitle}
        kicker={s.adminTitle}
        defaultOpen={!!sp.err}
        closeHref={sp.err ? `/${locale}/admin/sms` : undefined}
        closeLabel={t.v4admin.close}
        notice={<Notice err={sp.err} t={t} />}
      >
        <form id="sms-settings-form" action={saveSmsSettingsAction} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="locale" value={locale} />
          <FieldMessages
            messages={{
              sender: t.err.sms_sender,
              ...Object.fromEntries(
                numbers.map(([name, , , min, max]) => [
                  name,
                  fill(t.err.whole_number_between, { min: formatNumber(min), max: formatNumber(max) }),
                ]),
              ),
            }}
            fallback={t.err.generic}
          />
          <label className="flex items-start gap-3 rounded-xl border border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft sm:col-span-2">
            <input id="sms-enabled" type="checkbox" name="enabled" defaultChecked={settings.enabled} className={TICK} />
            <span>
              <span className="block text-sm font-bold text-ink">{s.enabled}</span>
              <span className="mt-0.5 block text-xs leading-6 text-muted">{s.enabledHint}</span>
            </span>
          </label>
          <label className="flex items-start gap-3 rounded-xl border border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft sm:col-span-2">
            <input id="sms-gate" type="checkbox" name="gate_estimate" defaultChecked={settings.gate_estimate} className={TICK} />
            <span>
              <span className="block text-sm font-bold text-ink">{s.gate}</span>
              <span className="mt-0.5 block text-xs leading-6 text-muted">{s.gateHint}</span>
            </span>
          </label>
          <Field label={s.sender} hint={s.senderHint}>
            <input
              id="sms-sender"
              name="sender"
              dir="ltr"
              required
              minLength={3}
              maxLength={11}
              pattern="[A-Za-z0-9 ]{3,11}"
              defaultValue={settings.sender}
              className="ui-input"
            />
          </Field>
          {numbers.map(([name, label, hint, min, max]) => numberField(name, label, hint, min, max))}
          <div className="sm:col-span-2">
            <button id="sms-save" type="submit" className={btnPrimary}>
              {t.common.save}
            </button>
          </div>
        </form>
      </Sheet>
    </>
  )
}
