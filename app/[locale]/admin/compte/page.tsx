import { Banner, Card, Field, Flash, PageHeader, btnPrimary, inputCls } from '@/components/ui'
import { changeStaffPasswordAction } from '@/lib/actions/account'
import { STAFF_PASSWORD_MIN, requireStaff } from '@/lib/auth'
import { ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).account.title }
}

/**
 * «حسابي» — من أنا في المنصّة، وتبديل كلمة سرّي بيدي.
 * من دخل بكلمة مؤقّتة يُحوَّل إلى هنا من كلّ صفحة حتّى يختار كلمته (lib/auth.ts).
 */
export default async function AccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const a = t.account
  const session = await requireStaff(locale, undefined, { allowTemporary: true })

  return (
    <>
      <PageHeader title={a.title} lede={a.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {session.mustChangePassword && (
        <div id="temp-password" className="mb-5">
          <Banner tone="warn">{a.tempBanner}</Banner>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2 lg:items-start">
        <Card title={session.fullName}>
          <dl className="grid gap-2 text-sm">
            <div className="flex items-baseline justify-between gap-4 border-b border-line pb-2">
              <dt className="text-muted">{a.email}</dt>
              <dd className="font-semibold break-all text-ink">{session.email ? ltr(session.email) : '—'}</dd>
            </div>
          </dl>
        </Card>

        <Card title={a.changeTitle} hint={a.rule}>
          <form action={changeStaffPasswordAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <Field label={session.mustChangePassword ? a.currentTemp : a.current}>
              <input id="acc-current" name="current" type="password" required autoComplete="current-password" dir="ltr" className={inputCls} />
            </Field>
            <Field label={a.next}>
              <input id="acc-password" name="password" type="password" required minLength={STAFF_PASSWORD_MIN} autoComplete="new-password" dir="ltr" className={inputCls} />
            </Field>
            <Field label={a.again}>
              <input id="acc-password2" name="password2" type="password" required minLength={STAFF_PASSWORD_MIN} autoComplete="new-password" dir="ltr" className={inputCls} />
            </Field>
            <div>
              <button type="submit" className={`${btnPrimary} min-h-12 px-6 text-base`}>
                {a.submit}
              </button>
            </div>
          </form>
        </Card>
      </div>
    </>
  )
}
