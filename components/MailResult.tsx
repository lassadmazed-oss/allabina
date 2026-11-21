import { Banner } from '@/components/ui'
import type { OutboxLine } from '@/lib/emails'
import { formatDate } from '@/lib/format'
import type { Dict } from '@/lib/i18n'

/**
 * «شنوّة صار» فوق الصفحة بعد كلّ بعث (قاعدتو: كلّ زرّ يورّي النتيجة فوق): خرج ولّا لا، من أنا عنوان،
 * لمن، الموضوع، الوقت، والسبب إذا ما خرجش.
 */
export default function MailResult({ line, t, mainAddress }: { line: OutboxLine; t: Dict; mainAddress: string | null }) {
  const m = t.mailbox
  const p = t.partners
  const sent = line.status === 'sent'
  // بتوقيت تونس، أرقام لاتينية
  const when = new Date(line.sent_at ?? line.created_at)
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Tunis', hour: '2-digit', minute: '2-digit' }).format(when)
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(when)
  const reason = line.error ? ((p.emReasons as Record<string, string>)[line.error] ?? line.error) : null
  const rows: [string, string][] = [
    [m.colFrom, line.from_email ?? mainAddress ?? '—'],
    [m.colTo, line.to_name ? `${line.to_name} · ${line.to_email}` : line.to_email],
    [m.colSubject, line.subject],
    [m.colDate, `${formatDate(day)} ${clock}`],
    ...(reason ? ([[m.resultReason, reason]] as [string, string][]) : []),
  ]
  return (
    <section id="mail-result" className="mb-5 scroll-mt-4" aria-live="polite">
      <Banner tone={sent ? 'ok' : 'warn'}>
        <span className="font-semibold">{sent ? m.resultSent : m.resultNotSent}</span>
      </Banner>
      <dl className="mt-2 grid gap-x-4 gap-y-1.5 rounded-xl border border-line bg-surface px-4 py-3 text-sm sm:grid-cols-[max-content_minmax(0,1fr)]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-xs font-semibold text-muted sm:pt-0.5">{label}</dt>
            <dd className="min-w-0 break-words text-ink">
              <bdi>{value}</bdi>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
