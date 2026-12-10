import Link from 'next/link'
import BackArrow from '@/components/BackArrow'
import { BRAND_AR, DsSprite, Ic3d, pick } from '@/components/ds/parts'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import type { Dict, Locale } from '@/lib/i18n'
import '@/styles/ds/style.css'
import '@/styles/ds/auth.css'
import '@/styles/ds/picker.css'
import '@/styles/ds-b4.css'
import '@/styles/v4/auth-center.css'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * الإطار متاع الدخول والتسجيل. 08/12/2026 (صاحب المشروع: «the login should be simpler, no need for the side animation
 * thing, simple center look and compact clean look»): كارت واحد في الوسط — العلامة و«رجوع للموقع» فوق، المراحل،
 * المسرح (الفورمولار)؛ تحت الكارت «تحتاج معاونة؟» و«فضاء المحترفين»، و`after` (أزرار حسابات التجربة على جهاز التطوير).
 * الرسمة اللي كانت على جنب (والحركة متاعها في AuthRuntime) تنحّات. الشكل في styles/v4/auth-center.css (auth.css منقول
 * من التصميم، ما يتبدّلش).
 *
 * «رجوع للموقع» هو فلاش الرجوع متاع الموقع (components/BackArrow.tsx): يرجّع للصفحة اللي قبلها بمنطق التطبيق، وإلّا
 * للأولى — والفلاش الطاير متاع صفحات الدخول يتخبّى هنا (ds-b4.css)، باش ما يقعدوش زوز «رجوع».
 */
export default function AuthShell({
  locale,
  flow,
  steps,
  toast,
  after,
  pro = true,
  children,
}: {
  locale: Locale
  flow: 'login' | 'signup'
  /** «عندك شركة؟ فضاء المحترفين» تحت الكارت — يتخبّى للي يسجّل في شركتو توّا (`forCompany`) */
  pro?: boolean
  /** مراحل التسجيل (inscription.html) */
  steps?: React.ReactNode
  /** رسالة «تمّ» تطلع في التوست كي تتحلّ الصفحة */
  toast?: string
  /** تحت الكارت، صغير: أزرار حسابات التجربة (جهاز التطوير وحدو) */
  after?: React.ReactNode
  children: React.ReactNode
}) {
  const L = pick(locale)
  return (
    <div className="ds ds-c-auth ds-c-picker">
      <div className="ax-page" data-auth={flow}>
        <DsSprite />
        <a className="skip-link" href="#ax-main">
          {L('انزل للفورمولار', 'Aller au formulaire')}
        </a>
        <div className="ax ax--one">
          <main className="ax-main" id="ax-main">
            <header className="ax-top">
              <Link className="brand" href={`/${locale}`} aria-label={L(`${BRAND_AR} — الصفحة الرئيسية`, 'AL LABINA — Accueil')}>
                <svg className="brand-mark" aria-hidden="true">
                  <use href={iconHref('logo')} />
                </svg>
                <span className="brand-text">
                  <span className="brand-ar">{BRAND_AR}</span>
                  <span className="brand-en">AL LABINA</span>
                </span>
              </Link>
              <BackArrow label={L('رجوع للموقع', 'Retour au site')} text className="ax-back">
                <svg className="i" aria-hidden="true">
                  <use href={iconHref('arrow')} />
                </svg>
                <span>{L('رجوع للموقع', 'Retour au site')}</span>
              </BackArrow>
            </header>
            {steps}
            <div className="ax-stage" data-stage>
              {children}
            </div>
          </main>
          <footer className="ax-foot">
            <span className="ax-help">
              <span className="ax-tile ax-tile--s" aria-hidden="true">
                <Ic3d name="headset" size={33} eager />
              </span>
              {L('تحتاج معاونة؟', 'Besoin d’aide ?')}{' '}
              <a href={companyPhoneHref()} dir="ltr">
                {companyPhoneLabel()}
              </a>
            </span>
            {pro && (
            <Link className="ax-pro" href={`/${locale}/pro`}>
              <span className="ax-tile ax-tile--s" aria-hidden="true">
                <Ic3d name="shop" size={33} eager />
              </span>
              {L('عندك شركة؟', 'Vous avez une entreprise ?')} <b>{L('فضاء المحترفين', 'Espace pros')}</b>
            </Link>
            )}
          </footer>
          {after && <div className="ax-after">{after}</div>}
        </div>

        <div className="ax-toast" role="status" aria-live="polite" data-toast={toast || undefined}>
          <b aria-hidden="true">
            <svg className="i" aria-hidden="true">
              <use href={iconHref('check')} />
            </svg>
          </b>
          <span></span>
        </div>
      </div>
    </div>
  )
}

/** مراحل التسجيل (inscription.html): معلوماتك · الكود · جاهز — `at` المرحلة اللي فيها */
export function SignupSteps({ locale, at }: { locale: Locale; at: 1 | 2 | 3 }) {
  const L = pick(locale)
  const names = [L('معلوماتك', 'Vos infos'), L('الكود', 'Le code'), L('جاهز', 'Prêt')]
  return (
    <ol className="ax-steps" data-steps aria-label={L('مراحل التسجيل', 'Étapes de l’inscription')}>
      {names.map((name, i) => (
        <li key={name} className={i + 1 < at ? 'is-done' : i + 1 === at ? 'is-on' : undefined} aria-current={i + 1 === at ? 'step' : undefined}>
          <b>
            <span>{i + 1}</span>
            <svg className="i" aria-hidden="true">
              <use href={iconHref('check')} />
            </svg>
          </b>
          <span>{name}</span>
        </li>
      ))}
    </ol>
  )
}

/** رسالة من الخادم (غلطة ولّا «تمّ») بلغة التصميم: فوق الفورمولار، بلون الغلطة متاع الخانات */
export function AxAlert({ tone = 'bad', id, children }: { tone?: 'bad' | 'warn' | 'ok'; id?: string; children: React.ReactNode }) {
  return (
    <p id={id} className={`ax-alert ax-alert--${tone}`} role={tone === 'bad' ? 'alert' : 'status'}>
      {children}
    </p>
  )
}

/** نتيجة الخادم في العنوان (`?err=` / `?ok=`، withFlash) بنفس كلام Flash — في شكل AxAlert */
export function AxFlash({ ok, err, t }: { ok?: string; err?: string; t: Dict }) {
  if (err) return <AxAlert tone="bad">{(t.err as Record<string, string>)[err] ?? t.err.generic}</AxAlert>
  const text = ok ? (t.msg as Record<string, string>)[ok] : undefined
  return text ? <AxAlert tone="ok">{text}</AxAlert> : null
}

/** «تمّ» من الخادم للتوست (كيما «بعثنالك كود جديد.» في التصميم) */
export const flashOk = (t: Dict, ok?: string): string | undefined => (ok ? (t.msg as Record<string, string>)[ok] : undefined)

/** بالفرنساوي: «:» و«?» و«!» ما يطيحوش وحدهم في أوّل السطر (فراغ رقيق ما يتقسمش قبلهم، U+202F) */
export const nbsp = (fr: boolean, text: string): string => (fr ? text.replace(/ ([:;!?»])/g, '\u202F$1').replace(/« /g, '«\u202F') : text)

/**
 * كلام الغلطات اللي ينجم يرجّعهم فعل واحد برك (موش t.err الكلّ، عشرات الكيلوات) للفورمولار اللي في المتصفّح.
 * «generic» ديما معاهم.
 */
export const errsOf = (t: Dict, keys: readonly string[]): Record<string, string> => {
  const all = t.err as Record<string, string>
  return Object.fromEntries([...keys, 'generic'].filter((k) => all[k]).map((k) => [k, all[k]]))
}
