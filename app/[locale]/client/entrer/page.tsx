import Link from 'next/link'
import { redirect } from 'next/navigation'
import PendingPicks from '@/components/PendingPicks'
import AuthRuntime from '@/components/ds/auth/AuthRuntime'
import AuthShell, { AxFlash, SignupSteps } from '@/components/ds/auth/AuthShell'
import SignupFormDs from '@/components/ds/auth/SignupFormDs'
import { pick } from '@/components/ds/parts'
import { getSession } from '@/lib/auth'
import { citizenNext } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getGovernorates } from '@/lib/queries'
import { companyDoorText, forCompany } from '@/lib/i18n/v4/company-door'
import { codeFlow } from '@/lib/phone-codes'
import { clientDoor } from '@/lib/sms'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).sms.title }
}

/**
 * «أنشئ حسابك» = inscription.html متاع التصميم كيما هو (07/12/2026): المراحل الثلاثة، الفورمولار، والبطاقة اللي
 * تتطبع على جنب (في التليفون: البطاقة الصغيرة بحيطها فوق الفورمولار). باب الحريف بكود SMS (23/11/2026): الاسم
 * والرقم والولاية وكلمة السرّ والموافقة، يجيه كود (entrer/code)، يدخلو، وعندو حساب من أوّل لحظة.
 * الكود مسكّر (الإدارة، أو المفتاح ناقص)؟ الباب القديم: التسجيل بكلمة السرّ، بنفس الوجهة.
 *
 * ما فماش في التصميم وتزاد بشكلو: غلطة الخادم فوق الفورمولار، و«اللي اخترتو» (القطع اللي اختارها زائراً).
 */
export default async function EnterPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string; ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const L = pick(locale)
  const asked = typeof sp.next === 'string' ? sp.next : ''
  // وجهة حريف من الموقع وحدها؛ غيرها يُرمى
  const next = asked !== '' && citizenNext(asked, locale) === asked ? asked : ''

  // السرعة 18 (21/12/2026): الجلسة، «الكود مفتوح؟» والولايات مع بعضهم (كانو ثلاث رحلات وحدة ورا وحدة) — قراية برك
  const [session, flow, governorates] = await Promise.all([getSession(), codeFlow(), getGovernorates()])
  if (session?.citizenId) redirect(next || `/${locale}/client`)
  // الحساب الواحد (الدفعة الثانية، 26/11/2026): داخل بلا ملفّ حريف؟ «افتح فضاء الحريف» في نفس الحساب
  if (session) redirect(clientDoor(locale, next, false))
  if (!flow) redirect(clientDoor(locale, next, false))

  const govs = governorates.map((g) => ({ code: g.code, name: nameOf(locale, g) }))
  // جاء من «سجّل شركتك» (10/12/2026): الكلام على الشركة، موش على البني
  const company = forCompany(next, locale)
  return (
    <AuthShell locale={locale} flow="signup" steps={<SignupSteps locale={locale} at={1} />} pro={!company}>
      {/* 1 · معلوماتك */}
      <section className="ax-view" data-view="info" data-root aria-labelledby="v-info-h">
        <h1 className="ax-h" id="v-info-h" tabIndex={-1}>
          {L('أنشئ حسابك', 'Créez votre compte')}
        </h1>
        <p className="ax-sub">{company ? companyDoorText(locale).lede : L('ستّة حاجات صغار، وحسابك جاهز.', 'Six petites choses, et votre compte est prêt.')}</p>
        <AxFlash ok={sp.ok} err={sp.err} t={t} />
        <PendingPicks locale={locale} t={t} />
        <SignupFormDs locale={locale} next={next} governorates={govs} company={company} />
        <p className="ax-swap">
          {L('عندك حساب؟', 'Vous avez un compte ?')}{' '}
          <Link id="door-password" href={`/${locale}/connexion${next ? `?next=${encodeURIComponent(next)}` : ''}`}>
            {L('ادخل', 'Entrer')}
          </Link>
        </p>
      </section>
      <AuthRuntime key={`${sp.err ?? ''}|${sp.ok ?? ''}`} fr={locale === 'fr'} />
    </AuthShell>
  )
}
