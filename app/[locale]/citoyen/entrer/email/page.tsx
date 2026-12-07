import Link from 'next/link'
import AuthRuntime from '@/components/ds/auth/AuthRuntime'
import AuthShell, { AxFlash, SignupSteps, nbsp } from '@/components/ds/auth/AuthShell'
import { BadgeArt } from '@/components/ds/auth/AuthArt'
import AxSubmit from '@/components/ds/auth/AxSubmit'
import { ArrowSwap } from '@/components/ds/bits'
import { Ic3d, pick, v } from '@/components/ds/parts'
import { saveDoorEmailAction } from '@/lib/actions/phone-code'
import { requireCitizen } from '@/lib/auth'
import { citizenNext } from '@/lib/form'
import { displayPhone } from '@/lib/citizens'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getGovernorates } from '@/lib/queries'
import { emailStep } from '@/lib/sms'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).sms.emailTitle, robots: { index: false, follow: false } }
}

/** شظايا الحجرات حول العلامة الصفراء (ax-mark في التصميم) */
const BURST: [number, number, number][] = [
  [0, 70, 160],
  [40, 84, -120],
  [80, 64, 200],
  [120, 88, -160],
  [160, 72, 120],
  [200, 80, -200],
  [240, 66, 150],
  [280, 90, -140],
  [320, 76, 180],
]

/**
 * الإيميل بعد الكود (صاحب المشروع، 28/11/2026: «اللي يحلّ الكونت على الأوّل يجيه SMS … من بعد المعاملة
 * معاه الكلّ نورمالمون برميل، لذا نذكّروه انّه يحطّ الميل … نبعثولو الديفي برميل»).
 *
 * في إطار inscription.html (07/12/2026): المرحلة الثالثة «جاهز»، والبطاقة على جنب مطبوعة بطابع «مفعّل». خانة وحدة،
 * و«من بعد» يكمّل لوين كان ماشي. بعد الحفظ: شاشة «جاهز» متاع التصميم (العلامة الصفراء) فيها الإيميل اللي تسجّل
 * (من القاعدة، موش من العنوان)، باش يثبّت إنّو صحيح قبل ما يكمّل.
 */
export default async function DoorEmailPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string; etape?: string; ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const s = t.sms
  const L = pick(locale)
  const session = await requireCitizen(locale)

  // الوجهة: فضاء الحريف، المحاكي ولّا الكاتالوج — وموش الشاشة هذي بيدها
  const asked = typeof sp.next === 'string' ? sp.next : ''
  const safe = citizenNext(asked, locale)
  const next = asked !== '' && safe === asked && !asked.startsWith(`/${locale}/citoyen/entrer`) ? asked : ''
  const target = next || `/${locale}/citoyen`

  const { data: me } = await sb().from('citizens').select('email').eq('id', session.citizenId).maybeSingle()
  const email = (me?.email as string | null) ?? null
  const saved = sp.etape === 'ok' && email !== null
  // البطاقة على جنب (زينة): رقمو وولايتو كيما تسجّلو — صفحتو هو، وراء الجلسة
  const { data: card } = await sb().from('citizens').select('phone, governorate_code').eq('id', session.citizenId).maybeSingle()
  const gov = card?.governorate_code ? (await getGovernorates()).find((g) => g.code === card.governorate_code) : undefined

  return (
    <AuthShell locale={locale} flow="signup" steps={<SignupSteps locale={locale} at={3} />} art={<BadgeArt locale={locale} state="on" done={6} name={session.fullName} wil={gov ? nameOf(locale, gov) : undefined} tel={card?.phone ? `+216 ${displayPhone(card.phone as string)}` : undefined} />}>
      {saved ? (
        <section className="ax-view ax-done" data-view="done" data-root aria-labelledby="v-done-h">
          <div className="ax-mark" aria-hidden="true">
            <span className="ax-mark-r"></span>
            {BURST.map(([a, d, r]) => (
              <i key={a} style={v({ '--a': `${a}deg`, '--d': `${d}px`, '--r': `${r}deg` })}></i>
            ))}
            <span className="ax-mark-c">
              <svg className="i" aria-hidden="true">
                <use href="#i-check" />
              </svg>
            </span>
          </div>
          <h1 className="ax-h" id="v-done-h" tabIndex={-1}>
            {nbsp(locale === 'fr', s.emailSavedTitle)}
          </h1>
          <p className="ax-sub">{s.emailSavedLede}</p>
          <p id="email-saved" className="ax-shown" dir="ltr">
            {email}
          </p>
          <div className="ax-acts">
            <Link id="email-continue" className="ax-btn" href={target}>
              <span className="ax-btn-t">{s.emailContinue}</span>
              <ArrowSwap />
            </Link>
            <Link id="email-change" className="ax-ghost" href={emailStep(locale, next)}>
              {s.emailChange}
            </Link>
          </div>
        </section>
      ) : (
        <section className="ax-view" data-view="email" data-root aria-labelledby="v-email-h">
          <span className="ax-badge-ic" aria-hidden="true">
            <Ic3d name="mail" size={64} eager />
          </span>
          {/* النتيجة فوق: «مرحباً بك. حسابك جاهز.» بعد الكود، ولّا غلطة الإيميل */}
          <AxFlash ok={sp.ok} err={sp.err} t={t} />
          <h1 className="ax-h" id="v-email-h" tabIndex={-1}>
            {nbsp(locale === 'fr', s.emailTitle)}
          </h1>
          <p className="ax-sub">{s.emailLede}</p>
          <form id="email-form" className="ax-form" data-form="email" action={saveDoorEmailAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="next" value={next} />
            <div className="ax-f">
              <label className="ax-l" htmlFor="email-input">
                {L('الإيميل', 'E-mail')}
              </label>
              <div className="ax-box" dir="ltr">
                <span className="ax-ic">
                  <Ic3d name="mail" size={24} eager />
                </span>
                <input className="ax-in" id="email-input" name="email" type="email" inputMode="email" dir="ltr" required maxLength={254} autoComplete="email" placeholder="nom@exemple.com" defaultValue={email ?? ''} data-mail data-autofocus aria-describedby="email-input-err" />
                <span className="ax-ok" aria-hidden="true">
                  <svg className="i" aria-hidden="true">
                    <use href="#i-check" />
                  </svg>
                </span>
              </div>
              <p className="ax-err" id="email-input-err">
                <span></span>
              </p>
            </div>
            <AxSubmit id="email-submit" label={s.emailSave} kind="email" />
          </form>
          <div className="ax-later">
            <p>{s.emailLaterHint}</p>
            <Link id="email-later" className="ax-ghost" href={target}>
              {s.emailLater}
            </Link>
          </div>
        </section>
      )}
      <AuthRuntime key={`${sp.err ?? ''}|${sp.ok ?? ''}|${saved}`} fr={locale === 'fr'} />
    </AuthShell>
  )
}
