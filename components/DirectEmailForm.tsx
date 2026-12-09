'use client'

import { useMemo, useState } from 'react'
import { btnPrimary, inputCls } from '@/components/ui'
import { directData, type DirectTarget } from '@/lib/direct-email-data'
import { senderFromRole, type RoleSender } from '@/lib/email-senders'
import { renderEmail } from '@/lib/email-templates'

type Words = { fromRole: string; mainAddress: string; subject: string; message: string; messageHint: string; preview: string; send: string; language: string; colTo: string }

/**
 * «ابعث إيميل» للحريف ولا للشريك: من أنا دور، الموضوع والرسالة؛ وعلى الجنب الإيميل كيف باش يوصلو بالضبط
 * (نفس القالب اللي يخرج، بلغتو، بالإمضاء متاع الدور والملخّص متاع ملفّو).
 */
export default function DirectEmailForm({
  action,
  locale,
  target,
  roles,
  defaultRole,
  mainAddress,
  site,
  w,
}: {
  action: (form: FormData) => Promise<void>
  locale: string
  target: DirectTarget
  roles: RoleSender[]
  defaultRole: string | null
  mainAddress: string | null
  site: string
  w: Words
}) {
  const [role, setRole] = useState(defaultRole ?? '')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const sender = senderFromRole(
    roles.find((r) => r.code === role),
    target.locale
  )

  const html = useMemo(() => {
    const data = directData(target, subject || '…', message || '…', sender?.signature)
    return renderEmail(target.audience === 'client' ? 'direct.client' : 'direct.partner', target.locale, data, site).html
  }, [target, subject, message, sender?.signature, site])

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form action={action} className="grid content-start gap-3">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="audience" value={target.audience} />
        <input type="hidden" name="id" value={target.id} />
        <p className="text-sm text-ink-soft">
          {w.colTo}: <bdi className="font-semibold text-ink">{target.email}</bdi> · {w.language}: <span className="font-semibold text-ink">{target.locale === 'fr' ? 'Français' : 'العربية'}</span>
        </p>
        <label className="grid gap-1.5 text-sm font-medium text-ink">
          {w.fromRole}
          <select id="mail-role" name="role" value={role} onChange={(e) => setRole(e.target.value)} className="ui-input">
            <option value="">
              {w.mainAddress}
              {mainAddress ? ` — ${mainAddress}` : ''}
            </option>
            {roles
              .filter((r) => r.email)
              .map((r) => (
                <option key={r.code} value={r.code}>
                  {(locale === 'fr' ? r.name_fr : r.name_ar) + ' — ' + r.email}
                </option>
              ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-ink">
          {w.subject}
          <input id="mail-subject" name="subject" required minLength={3} maxLength={180} value={subject} onChange={(e) => setSubject(e.target.value)} className="ui-input" dir="auto" />
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-ink">
          {w.message}
          <textarea id="mail-message" name="message" required minLength={2} maxLength={6000} rows={5} value={message} onChange={(e) => setMessage(e.target.value)} className={`${inputCls} min-h-36 py-2 leading-7`} dir="auto" />
          <span className="text-xs font-normal text-muted">{w.messageHint}</span>
        </label>
        <div>
          <button type="submit" className={btnPrimary}>
            {w.send}
          </button>
        </div>
      </form>
      {/* admin compact (manager 09/12/2026): on a phone the preview folds under its title, under the form; from 1024px it
          stands beside the form, always open, as tall as the screen allows */}
      <details
        id="mail-preview-fold"
        aria-label={w.preview}
        className="rounded-xl border border-line px-3 py-2 lg:border-0 lg:p-0 lg:[&::details-content]:block lg:[&::details-content]:[content-visibility:visible]"
      >
        <summary className="min-h-9 cursor-pointer content-center text-sm font-semibold text-ink lg:pointer-events-none lg:list-none lg:[&::-webkit-details-marker]:hidden">{w.preview}</summary>
        <div className="mt-2 grid content-start gap-2">
          <p className="text-xs text-muted">
            {w.fromRole}: <bdi>{sender ? `${sender.name} <${sender.email}>` : mainAddress ?? '—'}</bdi>
          </p>
          {/* بلا سكريبت (sandbox بلا allow-scripts): النصّ مهرَّب في القالب، والمعاينة تُقرأ وتُصوَّر */}
          <iframe id="mail-preview" title={w.preview} srcDoc={html} sandbox="allow-same-origin" className="h-[30rem] w-full rounded-xl border border-line bg-white lg:h-[calc(100dvh-17rem)] lg:min-h-[20rem]" />
        </div>
      </details>
    </div>
  )
}
