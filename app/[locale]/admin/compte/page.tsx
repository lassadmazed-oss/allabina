import { Banner, Field, btnPrimary } from '@/components/ui'
import { Card, Notice, PageHead } from '@/components/admin/kit'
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

  // compact (manager 09/12/2026, «admin compact»): no lede; who you are and the new password in ONE card, the two new
  // fields side by side (a phone: the page fits one screen)
  return (
    <>
      <PageHead title={a.title} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      {session.mustChangePassword && (
        <div id="temp-password" className="mb-4">
          <Banner tone="warn">{a.tempBanner}</Banner>
        </div>
      )}

      <div className="max-w-2xl">
        <Card title={session.fullName}>
          <p id="account-email" className="text-sm text-muted">
            {a.email}: <bdi className="font-semibold break-all text-ink">{session.email ? ltr(session.email) : '—'}</bdi>
          </p>
          <form action={changeStaffPasswordAction} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <div className="sm:col-span-2">
              <h2 className="font-display text-base font-semibold text-ink">{a.changeTitle}</h2>
              <p className="mt-1 text-xs leading-6 text-muted">{a.rule}</p>
            </div>
            <div className="sm:col-span-2">
              <Field label={session.mustChangePassword ? a.currentTemp : a.current}>
                <input
                  id="acc-current"
                  name="current"
                  type="password"
                  required
                  autoComplete="current-password"
                  dir="ltr"
                  className="ui-input"
                />
              </Field>
            </div>
            <Field label={a.next}>
              <input
                id="acc-password"
                name="password"
                type="password"
                required
                minLength={STAFF_PASSWORD_MIN}
                autoComplete="new-password"
                dir="ltr"
                className="ui-input"
              />
            </Field>
            <Field label={a.again}>
              <input
                id="acc-password2"
                name="password2"
                type="password"
                required
                minLength={STAFF_PASSWORD_MIN}
                autoComplete="new-password"
                dir="ltr"
                className="ui-input"
              />
            </Field>
            <div className="sm:col-span-2">
              <button type="submit" className={btnPrimary}>
                {a.submit}
              </button>
            </div>
          </form>
        </Card>
      </div>
    </>
  )
}
