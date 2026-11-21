import MailResult from '@/components/MailResult'
import { Banner, Card, Empty, Flash, PageHeader, btnPrimary, inputCls, tdCls, thCls } from '@/components/ui'
import { saveEmailSettingsAction, sendTestToAction } from '@/lib/actions/emails'
import { requireStaff } from '@/lib/auth'
import { sameDomain } from '@/lib/email-core'
import { getEmailSenders, getStaffRoleEmails } from '@/lib/email-sender-queries'
import { CLIENT_TOPICS, PARTNER_TOPICS, SENDER_TOPICS, type SenderTopic } from '@/lib/email-senders'
import { emailReady, getOutbox, getOutboxLine } from '@/lib/emails'
import { formatDate } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getPackSettings } from '@/lib/partner-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).mailbox.title }
}

/**
 * الإيميلات (21/11/2026): «every role fill its own email … its to the clients from us». من فوق للتحت: النتيجة
 * (بعد تجربة)، حالة الإرسال، تجربة لأيّ عنوان، كلّ دور وإيميلو وكلّ حالة من أنا دور، وآخر الإيميلات.
 */
export default async function EmailsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string; mail?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const m = t.mailbox
  const p = t.partners
  await requireStaff(locale, 'users.manage')

  const config = emailReady()
  const [settings, roles, senders, outbox, result] = await Promise.all([getPackSettings(), getStaffRoleEmails(), getEmailSenders(), getOutbox({ limit: 40 }), sp.mail && isUuid(sp.mail) ? getOutboxLine(sp.mail) : Promise.resolve(null)])
  const state = !settings.emails_enabled ? 'off' : config ? 'ready' : 'missing'
  const main = config?.from.email ?? null
  const topicsOf = (code: string): SenderTopic[] => SENDER_TOPICS.filter((topic) => senders[topic] === code)
  const kindLabel = (kind: string) => (p.emKinds as Record<string, string>)[kind] ?? kind
  const stamp = (iso: string) => {
    const d = new Date(iso)
    return `${formatDate(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(d))} ${new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Tunis', hour: '2-digit', minute: '2-digit' }).format(d)}`
  }

  return (
    <>
      <PageHeader title={m.title} lede={m.lede} />
      {result && <MailResult line={result} t={t} mainAddress={main} />}
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card title={m.stateTitle}>
        <Banner tone={state === 'ready' ? 'ok' : 'warn'}>{state === 'ready' ? p.emReady : state === 'off' ? p.emOff : p.emNotConfigured}</Banner>
        {main && (
          <p id="email-main" className="mt-2 text-sm text-ink-soft">
            {m.mainAddress}: <bdi className="font-semibold text-ink">{main}</bdi>
          </p>
        )}
      </Card>

      <div id="test" className="mt-5 scroll-mt-4">
        <Card title={m.testTitle} hint={m.testHint}>
          <form action={sendTestToAction} className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] sm:items-end">
            <input type="hidden" name="locale" value={locale} />
            <label className="grid gap-1.5 text-sm font-medium text-ink">
              {m.testTo}
              <input id="test-to" name="to" type="email" dir="ltr" required maxLength={254} placeholder="name@gmail.com" className={inputCls} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-ink">
              {m.testFrom}
              <select id="test-role" name="role" defaultValue="" className={inputCls}>
                <option value="">
                  {m.mainAddress}
                  {main ? ` — ${main}` : ''}
                </option>
                {roles
                  .filter((r) => r.email)
                  .map((r) => (
                    <option key={r.code} value={r.code}>
                      {`${locale === 'fr' ? r.name_fr : r.name_ar} — ${r.email}`}
                    </option>
                  ))}
              </select>
            </label>
            <button type="submit" className={btnPrimary}>
              {m.testSend}
            </button>
          </form>
        </Card>
      </div>

      <form id="roles" action={saveEmailSettingsAction} className="mt-5 grid scroll-mt-4 gap-5">
        <input type="hidden" name="locale" value={locale} />
        <Card title={m.rolesTitle} hint={m.rolesHint}>
          <ul id="role-emails" className="@container grid">
            {roles.map((r) => {
              const topics = topicsOf(r.code)
              const foreign = !!(r.email && main && !sameDomain(r.email, main))
              return (
                <li key={r.code} className="grid gap-2 border-b border-line py-3 last:border-b-0 @3xl:grid-cols-[minmax(9rem,13rem)_minmax(0,1fr)_minmax(0,1.2fr)] @3xl:items-center @3xl:gap-4">
                  <label htmlFor={`role-${r.code}`} className="text-sm font-semibold text-ink">
                    {locale === 'fr' ? r.name_fr : r.name_ar}
                  </label>
                  <div className="grid gap-1">
                    <input id={`role-${r.code}`} name={`role_${r.code}`} type="email" dir="ltr" maxLength={254} defaultValue={r.email ?? ''} className={inputCls} />
                    {foreign && <span className="text-xs text-warn">{m.otherDomain}</span>}
                  </div>
                  <p className="text-sm leading-6 text-ink-soft">
                    <span className="me-1 text-xs font-semibold text-muted">{m.sends}:</span>
                    {topics.length === 0 ? <span className="text-muted">{m.nothing}</span> : topics.map((topic) => m.topics[topic]).join(' · ')}
                  </p>
                </li>
              )
            })}
          </ul>
        </Card>

        <Card title={m.casesTitle} hint={m.casesHint}>
          {[
            { label: m.toClients, topics: CLIENT_TOPICS },
            { label: m.toPartners, topics: PARTNER_TOPICS },
          ].map((group) => (
            <fieldset key={group.label} className="mb-4 last:mb-0">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{group.label}</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {group.topics.map((topic) => (
                  <label key={topic} className="grid gap-1.5 text-sm font-medium text-ink">
                    {m.topics[topic]}
                    <select id={`topic-${topic}`} name={`topic_${topic}`} defaultValue={senders[topic] ?? ''} className={inputCls}>
                      <option value="">
                        {m.mainAddress}
                        {main ? ` — ${main}` : ''}
                      </option>
                      {roles.map((r) => (
                        <option key={r.code} value={r.code}>
                          {`${locale === 'fr' ? r.name_fr : r.name_ar}${r.email ? ` — ${r.email}` : ''}`}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="mt-4">
            <button type="submit" className={btnPrimary}>
              {m.save}
            </button>
          </div>
        </Card>
      </form>

      <div className="mt-5">
        <Card title={m.outboxTitle} hint={m.outboxHint}>
          {outbox.length === 0 ? (
            <Empty>{p.emEmpty}</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table id="emails-outbox" className="w-full min-w-[44rem] border-collapse">
                <thead>
                  <tr>
                    <th className={thCls}>{m.colDate}</th>
                    <th className={thCls}>{m.colFrom}</th>
                    <th className={thCls}>{m.colTo}</th>
                    <th className={thCls}>{m.colSubject}</th>
                    <th className={thCls}>{m.colStatus}</th>
                  </tr>
                </thead>
                <tbody>
                  {outbox.map((e) => (
                    <tr key={e.id}>
                      <td className={`${tdCls} whitespace-nowrap`}>{stamp(e.created_at)}</td>
                      <td className={`${tdCls} break-all`}>
                        <bdi>{e.from_email ?? main ?? '—'}</bdi>
                      </td>
                      <td className={tdCls}>
                        {e.to_name && <span className="block font-semibold text-ink">{e.to_name}</span>}
                        <bdi className="break-all text-xs text-ink-soft">{e.to_email}</bdi>
                      </td>
                      <td className={tdCls}>
                        <span className="block">{e.subject}</span>
                        <span className="text-xs text-muted">{kindLabel(e.kind)}</span>
                      </td>
                      <td className={tdCls}>
                        <span className={e.status === 'sent' ? 'font-semibold text-ok' : 'text-ink-soft'}>{(p.emStatus as Record<string, string>)[e.status] ?? e.status}</span>
                        {e.error && <span className="block text-xs text-muted">{(p.emReasons as Record<string, string>)[e.error] ?? e.error}</span>}
                      </td>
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
