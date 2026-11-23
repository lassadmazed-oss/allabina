import { Card, Field, Flash, PageHeader, btnPrimary, inputCls } from '@/components/ui'
import { changeMyPasswordAction, saveMyProfileAction } from '@/lib/actions/citizen-portal'
import { requireCitizen } from '@/lib/auth'
import { PASSWORD_MIN, displayPhone } from '@/lib/citizens'
import { ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).nav.myProfile }
}

/**
 * معطياتي (§9 «Données du citoyen»): المختصر المفيد — الهويّة وكلمة السرّ.
 * الوضعية العائلية والمالية ليست هنا: يطلبها الفريق لمطلبٍ صار جدّياً،
 * فتُعمَّر في نموذجه التكميلي. رقم الهاتف لا يتبدّل من هنا: هو مفتاح
 * الدخول. وملاحظات الإدارة على ملفّه لا تُقرأ هنا أصلاً.
 */
export default async function MyProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireCitizen(locale)

  const [{ data: citizen }, governorates] = await Promise.all([
    sb().from('citizens').select('ref, full_name, phone, email, governorate_code, address').eq('id', session.citizenId).maybeSingle(),
    getGovernorates(),
  ])

  return (
    <>
      <PageHeader title={t.nav.myProfile} lede={`${t.space.profileLede} ${citizen ? ltr(citizen.ref) : ''}`} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card title={t.citizens.identity}>
        <form action={saveMyProfileAction} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="locale" value={locale} />
          <Field label={t.citizens.fullName}>
            <input id="me-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={citizen?.full_name ?? ''} className={inputCls} />
          </Field>
          <Field label={t.citizens.phone} hint={t.space.phoneLocked}>
            <input id="me-phone" dir="ltr" readOnly disabled value={displayPhone(citizen?.phone ?? '')} className={`${inputCls} bg-surface-2 text-muted`} />
          </Field>
          <Field label={t.citizens.governorate}>
            <select id="me-gov" name="governorate_code" required defaultValue={citizen?.governorate_code ?? ''} className={inputCls}>
              <option value="" disabled>
                —
              </option>
              {governorates.map((g) => (
                <option key={g.code} value={g.code}>
                  {nameOf(locale, g)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.citizens.email} optional={t.common.optional}>
            <input id="me-email" name="email" type="email" dir="ltr" autoComplete="email" defaultValue={citizen?.email ?? ''} className={inputCls} />
          </Field>
          <div className="sm:col-span-2">
            <Field label={t.citizens.address} optional={t.common.optional}>
              <input id="me-address" name="address" maxLength={200} autoComplete="street-address" defaultValue={citizen?.address ?? ''} className={inputCls} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <button type="submit" className={btnPrimary}>
              {t.common.save}
            </button>
          </div>
        </form>
      </Card>

      <Card title={t.space.passwordTitle} hint={t.err.password_short} className="mt-5">
        <form id="password" action={changeMyPasswordAction} className="grid scroll-mt-4 gap-3 sm:grid-cols-2">
          <input type="hidden" name="locale" value={locale} />
          <div className="sm:col-span-2 sm:max-w-sm">
            <Field label={t.space.currentPassword}>
              <input id="mp-current" name="current" type="password" dir="ltr" required autoComplete="current-password" className={inputCls} />
            </Field>
          </div>
          <Field label={t.space.newPassword}>
            <input id="mp-password" name="password" type="password" dir="ltr" required minLength={PASSWORD_MIN} autoComplete="new-password" className={inputCls} />
          </Field>
          <Field label={t.space.password2}>
            <input id="mp-password2" name="password2" type="password" dir="ltr" required minLength={PASSWORD_MIN} autoComplete="new-password" className={inputCls} />
          </Field>
          <div className="sm:col-span-2">
            <button type="submit" className={btnPrimary}>
              {t.space.changePassword}
            </button>
          </div>
        </form>
      </Card>
    </>
  )
}
