import { notFound } from 'next/navigation'
import DirectEmailForm from '@/components/DirectEmailForm'
import { Card, Notice, PageHead } from '@/components/admin/kit'
import { Banner } from '@/components/ui'
import { sendDirectEmailAction } from '@/lib/actions/emails'
import { requireStaff } from '@/lib/auth'
import { clientTarget, partnerTarget } from '@/lib/direct-email'
import { getEmailSenders, getStaffRoleEmails } from '@/lib/email-sender-queries'
import { emailReady, siteUrl } from '@/lib/emails'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'

/**
 * «ابعث إيميل» للحريف ولا للشريك (21/11/2026): شاشة وحدها، والنتيجة ترجع فوق ورقتو.
 */

export default async function DirectEmailPage({
  params,
  searchParams,
  audience,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
  audience: 'client' | 'partner'
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const m = t.mailbox
  await requireStaff(locale, audience === 'client' ? 'citizens.email' : 'suppliers.email')
  if (!isUuid(id)) notFound()

  const [target, roles, senders] = await Promise.all([audience === 'client' ? clientTarget(id) : partnerTarget(id), getStaffRoleEmails(), getEmailSenders()])
  if (!target) notFound()
  const defaultRole = audience === 'client' ? senders['client.request'] : senders['partner.account']
  const fileHref = audience === 'client' ? `/${locale}/admin/citoyens/${id}` : `/${locale}/admin/fournisseurs/${id}`

  return (
    <>
      {/* admin compact (manager 09/12/2026): the kit head, no lede; the person/company is the way back to its file */}
      <PageHead title={m.composeButton} back={{ href: fileHref, label: target.name }} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <Card>
        {!target.email ? (
          <Banner tone="warn">{m.noAddress}</Banner>
        ) : (
          <DirectEmailForm
            action={sendDirectEmailAction}
            locale={locale}
            target={target}
            roles={roles}
            defaultRole={defaultRole}
            mainAddress={emailReady()?.from.email ?? null}
            site={siteUrl()}
            w={{ fromRole: m.fromRole, mainAddress: m.mainAddress, subject: m.subject, message: m.message, messageHint: m.messageHint, preview: m.preview, send: m.send, language: m.language, colTo: m.colTo }}
          />
        )}
      </Card>
    </>
  )
}
