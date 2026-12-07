import CompanyWizard from '@/components/CompanyWizard'
import AuthRuntime from '@/components/ds/auth/AuthRuntime'
import AuthShell from '@/components/ds/auth/AuthShell'
import { BRAND_AR, Ic3d, pick } from '@/components/ds/parts'
import type { Locale } from '@/lib/i18n'
import '@/styles/v4/pro-signup.css'

type WizardProps = Parameters<typeof CompanyWizard>[0]

/**
 * «افتح شركتك» للّي داخل بحسابو، في إطار connexion.html (AuthShell): الرأس، الرسمة على جنب، «تحتاج معاونة؟» —
 * كيما التسجيل متاع الزائر في نفس الصفحة. قبل (حتّى 07/12/2026) كانت صفحة بيضاء بالـTailwind موش متاع التصميم.
 * الصفحة (fournisseur/inscription) تحضّر المعطيات وتعطيهم هنا؛ نفس العرض يخدم في المعاينة بلا قاعدة.
 */
export default function CompanySignupView({ locale, title, invitedFor, wizard }: { locale: Locale; title: string; invitedFor?: React.ReactNode; wizard: WizardProps }) {
  return (
    <AuthShell locale={locale} flow="signup" art={<CompanyArt locale={locale} />}>
      <section className="ax-view cw-view" data-view="company" data-root aria-labelledby="cw-title">
        <span className="ax-badge-ic" aria-hidden="true">
          <Ic3d name="shop" size={64} eager />
        </span>
        <h1 className="ax-h" id="cw-title" tabIndex={-1}>
          {title}
        </h1>
        {invitedFor && (
          <p id="su-invited" className="ax-alert ax-alert--ok">
            {invitedFor}
          </p>
        )}
        <CompanyWizard {...wizard} />
      </section>
      <AuthRuntime fr={locale === 'fr'} />
    </AuthShell>
  )
}

/**
 * الرسمة على جنب «افتح شركتك»: نفس حضيرة connexion.html (الحلقة، المفتاح، الكروت الثلاثة)، بكلام الشركاء. قبل كانت
 * رسمة الدخول نفسها («اكتب نمرتك، وحضيرتك تشعل») — موش في بلاصتها هنا. `data-art="company"`: AuthRuntime ما يحرّكهاش؛
 * الويزارد يشعلها خطوة بخطوة (--p، الكروت، «خطوة 1 من 3»).
 */
function CompanyArt({ locale }: { locale: Locale }) {
  const L = pick(locale)
  const chips: [string, string, string, string][] = [
    ['a', 'shop', L('صفحة باسمك', 'Votre page'), L('قطعك وأعمالك', 'pièces et réalisations')],
    ['b', 'handshake', L('حرفاء يلقاوك', 'Des clients'), L(`في ${BRAND_AR}`, 'vous trouvent')],
    ['c', 'phone', L('طلبات توصلك', 'Des demandes'), L('في فضاءك', 'dans votre espace')],
  ]
  const img = (name: string, w: number, h: number, sizes: string, className?: string) => (
    // eslint-disable-next-line @next/next/no-img-element -- رسمة التصميم بنسخها
    <img
      className={className}
      src={`/ds/icons/ai/${name}.webp`}
      alt=""
      width={w}
      height={h}
      decoding="async"
      loading="eager"
      srcSet={`/ds/icons/ai/${name}-64.webp 64w, /ds/icons/ai/${name}-128.webp 128w, /ds/icons/ai/${name}-192.webp 192w, /ds/icons/ai/${name}.webp ${w}w`}
      sizes={sizes}
    />
  )
  return (
    <aside className="ax-art st cw-art has-p" data-art="company" aria-hidden="true" style={{ '--p': '0.34' } as React.CSSProperties}>
      <span className="st-sky"></span>
      <div className="st-copy">
        <p className="ax-pill">
          <i></i>
          {L(`${BRAND_AR} للشركاء`, 'AL LABINA Partenaires')}
        </p>
        <h2>
          {L('شركتك عندها', 'Votre entreprise a')}
          <br />
          <em>{L('فترينة.', 'sa vitrine.')}</em>
        </h2>
      </div>
      <div className="st-plot">
        <svg className="st-ring" viewBox="0 0 120 120">
          <circle className="st-track" cx="60" cy="60" r="56" pathLength={100} />
          <circle className="st-fill" cx="60" cy="60" r="56" pathLength={100} />
        </svg>
        <span className="st-disc"></span>
        {img('site-mini', 484, 444, '237px', 'st-site')}
      </div>
      <span className="st-key">{img('key-gold', 256, 256, '105px')}</span>
      {chips.map(([k, icon, b, small], i) => (
        <span key={k} className={`st-chip st-chip--${k}${i === 0 ? ' is-on' : ''}`}>
          <span className="ax-tile">
            <Ic3d name={icon} size={33} eager />
          </span>
          <span>
            <b>{b}</b>
            <small>{small}</small>
          </span>
        </span>
      ))}
      <p className="st-state">
        <span className="st-dot"></span>
        <span data-cw-state>{L('خطوة 1 من 3', 'Étape 1 sur 3')}</span>
      </p>
    </aside>
  )
}