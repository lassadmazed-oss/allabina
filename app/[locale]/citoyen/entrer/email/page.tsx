import Link from 'next/link'
import { BrandLogo } from '@/components/Brand'
import { Field, Flash, btnGhost, btnGold } from '@/components/ui'
import { saveDoorEmailAction } from '@/lib/actions/phone-code'
import { requireCitizen } from '@/lib/auth'
import { citizenNext } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { emailStep } from '@/lib/sms'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).sms.emailTitle, robots: { index: false, follow: false } }
}

/**
 * الإيميل بعد الكود (صاحب المشروع، 28/11/2026: «اللي يحلّ الكونت على الأوّل يجيه SMS … من بعد المعاملة
 * معاه الكلّ نورمالمون برميل، لذا نذكّروه انّه يحطّ الميل … نبعثولو الديفي برميل»).
 *
 * خانة وحدة، و«من بعد» يكمّل لوين كان ماشي. بعد الحفظ: شاشة فيها الإيميل اللي تسجّل فوق (من القاعدة، موش
 * من العنوان)، باش يثبّت إنّو صحيح قبل ما يكمّل.
 */
export default async function DoorEmailPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string; etape?: string; ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const s = t.sms
  const session = await requireCitizen(locale)

  // الوجهة: فضاء الحريف، المحاكي ولّا الكاتالوج — وموش الشاشة هذي بيدها
  const asked = typeof sp.next === 'string' ? sp.next : ''
  const safe = citizenNext(asked, locale)
  const next = asked !== '' && safe === asked && !asked.startsWith(`/${locale}/citoyen/entrer`) ? asked : ''
  const target = next || `/${locale}/citoyen`

  const { data: me } = await sb().from('citizens').select('email').eq('id', session.citizenId).maybeSingle()
  const email = (me?.email as string | null) ?? null
  const saved = sp.etape === 'ok' && email !== null

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md">
        <Link href={`/${locale}`} className="mx-auto block w-fit">
          <BrandLogo alt={t.brand} className="h-16 w-auto sm:h-20" />
        </Link>
        <div className="mt-6 rounded-2xl border border-line bg-surface p-6">
          {saved ? (
            <>
              <h1 className="display text-xl font-bold text-brand">{s.emailSavedTitle}</h1>
              <p className="mt-1 text-sm leading-7 text-muted">{s.emailSavedLede}</p>
              <p id="email-saved" dir="ltr" className="mt-3 mb-5 break-all rounded-xl bg-gold-soft px-4 py-3 text-center font-semibold text-brand-deep">
                {email}
              </p>
              <Link id="email-continue" href={target} className={`${btnGold} min-h-12 w-full text-base`}>
                {s.emailContinue}
              </Link>
              <p className="mt-4 text-center text-sm">
                <Link id="email-change" href={emailStep(locale, next)} className="font-semibold text-brand underline underline-offset-4">
                  {s.emailChange}
                </Link>
              </p>
            </>
          ) : (
            <>
              {/* النتيجة فوق: «مرحباً بك. حسابك جاهز.» بعد الكود، ولّا غلطة الإيميل */}
              <Flash ok={sp.ok} err={sp.err} t={t} />
              <h1 className="display text-xl font-bold text-brand">{s.emailTitle}</h1>
              <p className="mt-1 mb-5 text-sm leading-7 text-muted">{s.emailLede}</p>
              <form id="email-form" action={saveDoorEmailAction} className="grid gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="next" value={next} />
                <Field label={s.email}>
                  <input id="email-input" name="email" type="email" dir="ltr" required maxLength={254} autoComplete="email" defaultValue={email ?? ''} className="ui-input" />
                </Field>
                <button id="email-submit" type="submit" className={`${btnGold} min-h-12 w-full text-base`}>
                  {s.emailSave}
                </button>
              </form>
              <div className="mt-4 border-t border-line pt-4">
                <p className="mb-2 text-xs leading-6 text-muted">{s.emailLaterHint}</p>
                <Link id="email-later" href={target} className={`${btnGhost} w-full`}>
                  {s.emailLater}
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
