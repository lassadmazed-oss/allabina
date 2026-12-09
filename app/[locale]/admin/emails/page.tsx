import MailResult from '@/components/MailResult'
import { Banner, Empty, btnPrimary } from '@/components/ui'
import { Notice, PageHead, Table, btn, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import FieldMessages from '@/components/admin/kit/FieldMessages'
import { saveEmailSettingsAction, sendTestToAction } from '@/lib/actions/emails'
import { requireStaff } from '@/lib/auth'
import { sameDomain } from '@/lib/email-core'
import { getEmailSenders, getStaffRoleEmails } from '@/lib/email-sender-queries'
import { CLIENT_TOPICS, PARTNER_TOPICS, SENDER_TOPICS, type SenderTopic } from '@/lib/email-senders'
import { emailReady, getOutbox, getOutboxLine } from '@/lib/emails'
import { formatDate, formatNumber } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { EMAIL_RULE } from '@/lib/input-rules'
import { fill } from '@/lib/lbina-text'
import { getPackSettings } from '@/lib/partner-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).mailbox.title }
}

/**
 * الإيميلات (21/11/2026): «every role fill its own email … its to the clients from us». من فوق للتحت: النتيجة
 * (بعد تجربة)، حالة الإرسال، تجربة لأيّ عنوان، كلّ دور وإيميلو وكلّ حالة من أنا دور، وآخر الإيميلات.
 */
export default async function EmailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; mail?: string; role?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const m = t.mailbox
  const p = t.partners
  await requireStaff(locale, 'users.manage')

  const config = emailReady()
  const [settings, roles, senders, outbox, result] = await Promise.all([
    getPackSettings(),
    getStaffRoleEmails(),
    getEmailSenders(),
    getOutbox({ limit: 40 }),
    sp.mail && isUuid(sp.mail) ? getOutboxLine(sp.mail) : Promise.resolve(null),
  ])
  const state = !settings.emails_enabled ? 'off' : config ? 'ready' : 'missing'
  const main = config?.from.email ?? null
  const topicsOf = (code: string): SenderTopic[] => SENDER_TOPICS.filter((topic) => senders[topic] === code)
  const kindLabel = (kind: string) => (p.emKinds as Record<string, string>)[kind] ?? kind
  const stamp = (iso: string) => {
    const d = new Date(iso)
    return `${formatDate(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(d))} ${new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Tunis', hour: '2-digit', minute: '2-digit' }).format(d)}`
  }

  // compact (manager 09/12/2026, «admin compact»): no lede; the state in one line; the test, the roles' addresses, who sends
  // what and the last emails in ONE box that scrolls, a link to each under the title. The settings' fields join their form
  // by its id (form=), so the test keeps its own form in the same box; «save» is the page's one action, always in sight.
  // The actions come back to #roles and #test: the box scrolls to them
  const SETTINGS_FORM = 'roles-form'
  // a wrong address names its role, on the page and in the server's refusal (`?role=`) (manager 09/12, settings sweep C)
  const roleName = (r: { name_ar: string; name_fr: string }) => (locale === 'fr' ? r.name_fr : r.name_ar)
  const badAddress = (r: { name_ar: string; name_fr: string }) => fill(t.err.role_email_named, { role: roleName(r) })
  const refused = sp.err === 'role_email_invalid' ? roles.find((r) => r.code === sp.role) : undefined
  const outCols: Col[] = [
    { key: 'when', label: m.colDate, phone: 'meta', width: '9rem' },
    { key: 'from', label: m.colFrom, phone: 'meta', width: '13rem' },
    { key: 'to', label: m.colTo, phone: 'title', width: '14rem' },
    { key: 'subject', label: m.colSubject, phone: 'sub' },
    { key: 'status', label: m.colStatus, phone: 'meta', width: '9rem' },
  ]
  const outRows = outbox.map((e) => ({
    key: e.id,
    tone: e.status === 'sent' ? undefined : ('warn' as const),
    cells: {
      when: <span className="whitespace-nowrap text-muted">{stamp(e.created_at)}</span>,
      from: <bdi className="break-all text-xs">{e.from_email ?? main ?? '—'}</bdi>,
      to: (
        <>
          {e.to_name && <span className="block font-semibold text-ink">{e.to_name}</span>}
          <bdi className="break-all text-xs font-normal text-ink-soft">{e.to_email}</bdi>
        </>
      ),
      subject: (
        <>
          <span className="block">{e.subject}</span>
          <span className="text-xs text-muted">{kindLabel(e.kind)}</span>
        </>
      ),
      status: (
        <>
          <span className={e.status === 'sent' ? 'font-semibold text-ok' : 'text-ink-soft'}>
            {(p.emStatus as Record<string, string>)[e.status] ?? e.status}
          </span>
          {e.error && <span className="block text-xs text-muted">{(p.emReasons as Record<string, string>)[e.error] ?? e.error}</span>}
        </>
      ),
    },
  }))
  const jumps = [
    { href: '#test', label: m.testTitle },
    { href: '#roles', label: m.rolesTitle, count: roles.length },
    { href: '#cases', label: m.casesTitle, count: CLIENT_TOPICS.length + PARTNER_TOPICS.length },
    { href: '#outbox', label: m.outboxTitle, count: outbox.length },
  ]

  return (
    <>
      <PageHead
        title={m.title}
        action={
          <button id="emails-save" type="submit" form={SETTINGS_FORM} className={btn('gold', 'sm')}>
            {m.save}
          </button>
        }
      >
        <nav className="ak-chips" aria-label={m.title}>
          <ul>
            {jumps.map((j) => (
              <li key={j.href}>
                <a href={j.href} className="ak-chip">
                  {j.label}
                  {j.count !== undefined && <span className="num"> ({formatNumber(j.count)})</span>}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </PageHead>
      {result && <MailResult line={result} t={t} mainAddress={main} />}
      {refused ? (
        <p className="ak-notice ak-notice--bad" role="alert">
          {badAddress(refused)}
        </p>
      ) : (
        <Notice ok={sp.ok} err={sp.err} t={t} />
      )}

      <div id="email-state" className="mb-3">
        <Banner tone={state === 'ready' ? 'ok' : 'warn'}>
          {state === 'ready' ? p.emReady : state === 'off' ? p.emOff : p.emNotConfigured}
          {main && (
            <span id="email-main" className="ms-1">
              · {m.mainAddress}: <bdi className="font-semibold">{main}</bdi>
            </span>
          )}
        </Banner>
      </div>

      {/* the settings' form: its fields are in the box below and join it by its id */}
      <form id={SETTINGS_FORM} action={saveEmailSettingsAction} hidden>
        <input type="hidden" name="locale" value={locale} />
        <FieldMessages messages={Object.fromEntries(roles.map((r) => [`role_${r.code}`, badAddress(r)]))} fallback={t.err.generic} />
      </form>

      <Fit className="ak-fit--card aa-panes" label={m.title}>
        <section id="test" aria-label={m.testTitle}>
          <h2 className="aa-pane-h">{m.testTitle}</h2>
          <p className="aa-pane-hint aa-pane-hint--first">{m.testHint}</p>
          <form
            id="test-form"
            action={sendTestToAction}
            className="grid gap-3 px-3.5 pb-3.5 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] sm:items-end"
          >
            <input type="hidden" name="locale" value={locale} />
            {/* the server's address rule on the page, our words under the box (manager 09/12, settings sweep C) */}
            <FieldMessages messages={{ to: t.err.email_to_invalid }} fallback={t.err.generic} />
            <label className="grid gap-1.5 text-sm font-medium text-ink">
              {m.testTo}
              <input
                id="test-to"
                name="to"
                type="email"
                dir="ltr"
                required
                maxLength={254}
                pattern={EMAIL_RULE}
                placeholder="name@gmail.com"
                className="ui-input"
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-ink">
              {m.testFrom}
              <select id="test-role" name="role" defaultValue="" className="ui-input">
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
        </section>

        <section id="roles" aria-label={m.rolesTitle}>
          <h2 className="aa-pane-h">{m.rolesTitle}</h2>
          <p className="aa-pane-hint">{m.rolesHint}</p>
          <ul id="role-emails" className="@container grid">
            {roles.map((r) => {
              const topics = topicsOf(r.code)
              const foreign = !!(r.email && main && !sameDomain(r.email, main))
              return (
                <li
                  key={r.code}
                  className="grid gap-2 border-b border-line py-3 last:border-b-0 @3xl:grid-cols-[minmax(9rem,13rem)_minmax(0,1fr)_minmax(0,1.2fr)] @3xl:items-center @3xl:gap-4"
                >
                  <label htmlFor={`role-${r.code}`} className="text-sm font-semibold text-ink">
                    {roleName(r)}
                  </label>
                  <div className="grid gap-1">
                    <input
                      id={`role-${r.code}`}
                      form={SETTINGS_FORM}
                      name={`role_${r.code}`}
                      type="email"
                      dir="ltr"
                      maxLength={254}
                      pattern={EMAIL_RULE}
                      defaultValue={r.email ?? ''}
                      className="ui-input"
                    />
                    {foreign && <span className="text-xs text-warn">{m.otherDomain}</span>}
                  </div>
                  <p className="text-sm leading-6 text-ink-soft">
                    <span className="me-1 text-xs font-semibold text-muted">{m.sends}:</span>
                    {topics.length === 0 ? (
                      <span className="text-muted">{m.nothing}</span>
                    ) : (
                      topics.map((topic) => m.topics[topic]).join(' · ')
                    )}
                  </p>
                </li>
              )
            })}
          </ul>
        </section>

        <section id="cases" aria-label={m.casesTitle}>
          <h2 className="aa-pane-h">{m.casesTitle}</h2>
          <p className="aa-pane-hint">{m.casesHint}</p>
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
                    <select
                      id={`topic-${topic}`}
                      form={SETTINGS_FORM}
                      name={`topic_${topic}`}
                      defaultValue={senders[topic] ?? ''}
                      className="ui-input"
                    >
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
        </section>

        <section id="outbox" aria-label={m.outboxTitle}>
          <h2 className="aa-pane-h">{m.outboxTitle}</h2>
          <p className="aa-pane-hint">{m.outboxHint}</p>
          {outbox.length === 0 ? (
            <Empty>{p.emEmpty}</Empty>
          ) : (
            <div id="emails-outbox">
              <Table cols={outCols} rows={outRows} caption={m.outboxTitle} />
            </div>
          )}
        </section>
      </Fit>
    </>
  )
}
