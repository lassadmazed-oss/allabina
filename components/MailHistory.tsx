import Link from 'next/link'
import MailResult from '@/components/MailResult'
import { Card, Empty, btnGhost, btnPrimary } from '@/components/ui'
import { emailReady, getOutbox, getOutboxLine } from '@/lib/emails'
import { formatDate } from '@/lib/format'
import { isUuid } from '@/lib/form'
import type { Dict } from '@/lib/i18n'

const stamp = (iso: string): string => {
  const d = new Date(iso)
  return `${formatDate(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(d))} ${new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Tunis', hour: '2-digit', minute: '2-digit' }).format(d)}`
}

/** أزرار رأس الورقة: «ابعث إيميل» (لمن عندو الصلاحية) و«رجوع» */
export function SheetActions({ composeHref, backHref, canWrite, t }: { composeHref: string; backHref: string; canWrite: boolean; t: Dict }) {
  return (
    <div className="flex flex-wrap gap-2">
      {canWrite && (
        <Link id="compose-email" href={composeHref} className={btnPrimary}>
          {t.mailbox.composeButton}
        </Link>
      )}
      <Link href={backHref} className={btnGhost}>
        {t.common.back}
      </Link>
    </div>
  )
}

/** بعد البعث: النتيجة فوق الورقة، بالتفاصيل */
export async function SheetMailResult({ mail, t }: { mail: string | undefined; t: Dict }) {
  if (!mail || !isUuid(mail)) return null
  const line = await getOutboxLine(mail)
  return line ? <MailResult line={line} t={t} mainAddress={emailReady()?.from.email ?? null} /> : null
}

/** الإيميلات اللي خرجتلو: من أنا عنوان، الموضوع، الحالة */
export async function MailHistory({ citizenId, supplierId, t }: { citizenId?: string; supplierId?: string; t: Dict }) {
  const lines = await getOutbox({ citizenId, supplierId, limit: 20 })
  const m = t.mailbox
  const p = t.partners
  const main = emailReady()?.from.email ?? null
  return (
    <Card title={m.history} className="mt-5">
      {lines.length === 0 ? (
        <Empty>{m.noHistory}</Empty>
      ) : (
        <ul id="mail-history" className="grid">
          {lines.map((e) => (
            <li key={e.id} className="grid gap-1 border-b border-line py-2.5 text-sm last:border-b-0 sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:items-start sm:gap-3">
              <span className="whitespace-nowrap text-xs text-muted">{stamp(e.created_at)}</span>
              <span className="min-w-0">
                <span className="block break-words text-ink">{e.subject}</span>
                <span className="block break-all text-xs text-ink-soft">
                  {m.colFrom}: <bdi>{e.from_email ?? main ?? '—'}</bdi>
                </span>
              </span>
              <span className={e.status === 'sent' ? 'font-semibold text-ok' : 'text-ink-soft'}>{(p.emStatus as Record<string, string>)[e.status] ?? e.status}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
